import { Booking } from '../models/Booking.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Resource } from '../models/Resource.js';

const OPERATIONAL_HOURS_PER_DAY = 12;

export async function getAnalyticsOverview({ days = 30, granularity = 'daily' }) {
  const windowStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const totalAvailableHoursPerResource = days * OPERATIONAL_HOURS_PER_DAY;
  const trendDateFormat = granularity === 'weekly' ? '%Y-W%V' : '%Y-%m-%d';

  const [
    resourceStatusAgg,
    resourceCategoryAgg,
    maintenanceStatusAgg,
    maintenanceBlockingCount,
    bookingStatusAgg,
    topResourcesAgg,
    utilizationAgg,
    trendsAgg,
  ] = await Promise.all([
    Resource.aggregate([
      { $group: { _id: '$operationalStatus', count: { $sum: 1 } } },
    ]),
    Resource.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
    MaintenanceRequest.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    MaintenanceRequest.countDocuments({
      status: { $ne: 'resolved' },
      blocksResource: true,
    }),
    Booking.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Booking.aggregate([
      {
        $match: {
          status: { $in: ['pending', 'approved', 'checked_in', 'completed'] },
        },
      },
      {
        $group: {
          _id: '$resource',
          bookingCount: { $sum: 1 },
          totalHours: {
            $sum: {
              $divide: [{ $subtract: ['$endTime', '$startTime'] }, 1000 * 60 * 60],
            },
          },
        },
      },
      { $sort: { bookingCount: -1, totalHours: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'resources',
          localField: '_id',
          foreignField: '_id',
          as: 'resourceDoc',
        },
      },
      { $unwind: '$resourceDoc' },
      {
        $project: {
          _id: 0,
          resourceId: '$_id',
          name: '$resourceDoc.name',
          code: '$resourceDoc.code',
          category: '$resourceDoc.category',
          bookingCount: 1,
          totalHours: { $round: ['$totalHours', 2] },
        },
      },
    ]),
    Booking.aggregate([
      {
        $match: {
          status: { $in: ['approved', 'checked_in', 'completed'] },
          startTime: { $gte: windowStart },
        },
      },
      {
        $group: {
          _id: '$resource',
          bookedHours: {
            $sum: {
              $divide: [{ $subtract: ['$endTime', '$startTime'] }, 1000 * 60 * 60],
            },
          },
        },
      },
      {
        $lookup: {
          from: 'resources',
          localField: '_id',
          foreignField: '_id',
          as: 'resourceDoc',
        },
      },
      { $unwind: '$resourceDoc' },
      {
        $project: {
          _id: 0,
          resourceId: '$_id',
          name: '$resourceDoc.name',
          code: '$resourceDoc.code',
          bookedHours: { $round: ['$bookedHours', 2] },
          utilizationPercent: {
            $min: [
              100,
              {
                $round: [
                  {
                    $multiply: [
                      { $divide: ['$bookedHours', totalAvailableHoursPerResource] },
                      100,
                    ],
                  },
                  2,
                ],
              },
            ],
          },
        },
      },
      { $sort: { utilizationPercent: -1 } },
    ]),
    Booking.aggregate([
      { $match: { createdAt: { $gte: windowStart } } },
      {
        $group: {
          _id: { $dateToString: { format: trendDateFormat, date: '$createdAt' } },
          total: { $sum: 1 },
          approved: {
            $sum: {
              $cond: [{ $in: ['$status', ['approved', 'checked_in', 'completed']] }, 1, 0],
            },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
          },
          rejected: {
            $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          period: '$_id',
          total: 1,
          approved: 1,
          cancelled: 1,
          rejected: 1,
        },
      },
    ]),
  ]);

  const toMap = (arr) =>
    arr.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

  const resStatuses = toMap(resourceStatusAgg);
  const resCategories = toMap(resourceCategoryAgg);
  const maintStatuses = toMap(maintenanceStatusAgg);
  const bookStatuses = toMap(bookingStatusAgg);

  const totalResources =
    (resStatuses.available || 0) +
    (resStatuses.maintenance || 0) +
    (resStatuses.deactivated || 0);

  const totalBookings = Object.values(bookStatuses).reduce((sum, n) => sum + n, 0);
  const activeBookings =
    (bookStatuses.pending || 0) +
    (bookStatuses.approved || 0) +
    (bookStatuses.checked_in || 0);
  const pendingApprovals = bookStatuses.pending || 0;
  const cancelledCount = bookStatuses.cancelled || 0;
  const rejectedCount = bookStatuses.rejected || 0;

  const cancellationRate =
    totalBookings > 0 ? Number(((cancelledCount / totalBookings) * 100).toFixed(2)) : 0;
  const rejectionRate =
    totalBookings > 0 ? Number(((rejectedCount / totalBookings) * 100).toFixed(2)) : 0;

  const totalMaintenance = Object.values(maintStatuses).reduce((sum, n) => sum + n, 0);

  return {
    windowDays: days,
    granularity,
    resources: {
      total: totalResources,
      available: resStatuses.available || 0,
      maintenance: resStatuses.maintenance || 0,
      deactivated: resStatuses.deactivated || 0,
      byCategory: resCategories,
    },
    maintenance: {
      total: totalMaintenance,
      open: maintStatuses.open || 0,
      assigned: maintStatuses.assigned || 0,
      inProgress: maintStatuses.in_progress || 0,
      resolved: maintStatuses.resolved || 0,
      blockingCount: maintenanceBlockingCount,
    },
    bookings: {
      total: totalBookings,
      active: activeBookings,
      pendingApprovals,
      byStatus: bookStatuses,
      cancellationRate,
      rejectionRate,
    },
    topResources: topResourcesAgg,
    utilization: utilizationAgg,
    trends: trendsAgg,
  };
}
