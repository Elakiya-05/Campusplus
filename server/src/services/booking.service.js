import mongoose from 'mongoose';
import { ACTIVE_BOOKING_STATUSES, Booking } from '../models/Booking.js';
import { Resource } from '../models/Resource.js';
import { AppError } from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';
import { createNotification } from './notification.service.js';

const ALLOWED_TRANSITIONS = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['cancelled', 'checked_in'],
  rejected: [],
  cancelled: [],
  checked_in: ['completed'],
  completed: [],
  expired: [],
};

function assertValidTransition(currentStatus, targetStatus) {
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition booking from '${currentStatus}' to '${targetStatus}'`
    );
  }
}

function isApprover(user) {
  return user.role === 'admin' || (user.role === 'faculty' && user.canApproveBookings === true);
}

export async function createBooking(userId, { resourceId, purpose, startTime, endTime }, ipAddress = '') {
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new AppError(400, 'INVALID_TIME_RANGE', 'Invalid startTime or endTime');
  }

  if (end <= start) {
    throw new AppError(400, 'INVALID_TIME_RANGE', 'endTime must be strictly after startTime');
  }

  if (start < new Date()) {
    throw new AppError(400, 'PAST_BOOKING_TIME', 'Booking startTime cannot be in the past');
  }

  const session = await mongoose.startSession();
  let createdBooking;

  try {
    await session.withTransaction(async () => {
      // Serialize concurrent transactions targeting the same resource via write lock
      const resource = await Resource.findOneAndUpdate(
        { _id: resourceId },
        { $inc: { lockVersion: 1 } },
        { session, returnDocument: 'after' }
      );

      if (!resource) {
        throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
      }

      if (resource.operationalStatus !== 'available') {
        throw new AppError(
          409,
          'RESOURCE_UNAVAILABLE',
          `Resource is currently '${resource.operationalStatus}' and cannot be booked`
        );
      }

      const conflictingBooking = await Booking.findOne({
        resource: resource._id,
        status: { $in: ACTIVE_BOOKING_STATUSES },
        startTime: { $lt: end },
        endTime: { $gt: start },
      }).session(session);

      if (conflictingBooking) {
        throw new AppError(
          409,
          'BOOKING_CONFLICT',
          'Resource is already reserved for the requested time window',
          {
            conflictingBookingId: conflictingBooking._id,
            startTime: conflictingBooking.startTime,
            endTime: conflictingBooking.endTime,
          }
        );
      }

      const initialStatus = resource.requiresApproval ? 'pending' : 'approved';
      const [booking] = await Booking.create(
        [
          {
            resource: resource._id,
            user: userId,
            purpose,
            startTime: start,
            endTime: end,
            status: initialStatus,
            reviewedBy: initialStatus === 'approved' ? userId : null,
            reviewedAt: initialStatus === 'approved' ? new Date() : null,
          },
        ],
        { session }
      );

      createdBooking = booking;
    });
  } finally {
    await session.endSession();
  }

  await createdBooking.populate([
    { path: 'resource', select: 'name code category location operationalStatus' },
    { path: 'user', select: 'name email role department' },
  ]);

  await logActivity({
    actor: userId,
    action: 'BOOKING_CREATED',
    entityType: 'Booking',
    entityId: createdBooking._id,
    metadata: {
      resourceId,
      status: createdBooking.status,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    },
    ipAddress,
  });

  return createdBooking.toJSON();
}

export async function listBookings(user, { page = 1, limit = 20, status, resourceId, userId, from, to }) {
  const filter = {};

  if (isApprover(user)) {
    if (userId) filter.user = userId;
  } else {
    filter.user = user._id;
  }

  if (status) filter.status = status;
  if (resourceId) filter.resource = resourceId;

  if (from || to) {
    filter.startTime = {};
    if (from) filter.startTime.$gte = new Date(from);
    if (to) filter.startTime.$lte = new Date(to);
  }

  const skip = (page - 1) * limit;
  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('resource', 'name code category location operationalStatus')
      .populate('user', 'name email role department')
      .populate('reviewedBy', 'name email role')
      .sort({ startTime: -1 })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  return {
    bookings: bookings.map((b) => b.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getBookingById(user, bookingId) {
  const booking = await Booking.findById(bookingId)
    .populate('resource', 'name code category location operationalStatus')
    .populate('user', 'name email role department')
    .populate('reviewedBy', 'name email role');

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  const isOwner = booking.user._id.toString() === user._id.toString();
  if (!isOwner && !isApprover(user)) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this booking');
  }

  return booking.toJSON();
}

export async function approveBooking(approverId, bookingId, ipAddress = '') {
  const session = await mongoose.startSession();
  let approvedBooking;

  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      assertValidTransition(booking.status, 'approved');

      // Serialize against concurrent bookings/approvals on the same resource
      const resource = await Resource.findOneAndUpdate(
        { _id: booking.resource },
        { $inc: { lockVersion: 1 } },
        { session, returnDocument: 'after' }
      );

      if (!resource) {
        throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
      }

      if (resource.operationalStatus !== 'available') {
        throw new AppError(
          409,
          'RESOURCE_UNAVAILABLE',
          `Resource is currently '${resource.operationalStatus}' and cannot be approved`
        );
      }

      const conflict = await Booking.findOne({
        _id: { $ne: booking._id },
        resource: booking.resource,
        status: { $in: ['approved', 'checked_in'] },
        startTime: { $lt: booking.endTime },
        endTime: { $gt: booking.startTime },
      }).session(session);

      if (conflict) {
        throw new AppError(
          409,
          'BOOKING_CONFLICT',
          'Cannot approve: another approved booking overlaps this time slot',
          { conflictingBookingId: conflict._id }
        );
      }

      booking.status = 'approved';
      booking.reviewedBy = approverId;
      booking.reviewedAt = new Date();
      await booking.save({ session });

      approvedBooking = booking;
    });
  } finally {
    await session.endSession();
  }

  await approvedBooking.populate([
    { path: 'resource', select: 'name code category location operationalStatus' },
    { path: 'user', select: 'name email role department' },
    { path: 'reviewedBy', select: 'name email role' },
  ]);

  await logActivity({
    actor: approverId,
    action: 'BOOKING_APPROVED',
    entityType: 'Booking',
    entityId: approvedBooking._id,
    metadata: { resourceId: approvedBooking.resource._id },
    ipAddress,
  });

  await createNotification({
    recipient: approvedBooking.user._id,
    type: 'booking_approved',
    title: 'Booking Approved',
    message: `Your booking for ${approvedBooking.resource.name} has been approved.`,
    relatedEntity: { model: 'Booking', id: approvedBooking._id },
  });

  return approvedBooking.toJSON();
}

export async function rejectBooking(approverId, bookingId, reason, ipAddress = '') {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  assertValidTransition(booking.status, 'rejected');

  booking.status = 'rejected';
  booking.reviewedBy = approverId;
  booking.reviewedAt = new Date();
  booking.rejectionReason = reason;
  await booking.save();

  await booking.populate([
    { path: 'resource', select: 'name code category location operationalStatus' },
    { path: 'user', select: 'name email role department' },
    { path: 'reviewedBy', select: 'name email role' },
  ]);

  await logActivity({
    actor: approverId,
    action: 'BOOKING_REJECTED',
    entityType: 'Booking',
    entityId: booking._id,
    metadata: { reason },
    ipAddress,
  });

  await createNotification({
    recipient: booking.user._id,
    type: 'booking_rejected',
    title: 'Booking Rejected',
    message: `Your booking for ${booking.resource.name} was rejected: ${reason}`,
    relatedEntity: { model: 'Booking', id: booking._id },
  });

  return booking.toJSON();
}

export async function cancelBooking(user, bookingId, reason = 'Cancelled by user', ipAddress = '') {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  const isOwner = booking.user.toString() === user._id.toString();
  if (!isOwner && user.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to cancel this booking');
  }

  assertValidTransition(booking.status, 'cancelled');

  booking.status = 'cancelled';
  booking.cancellationReason = reason;
  await booking.save();

  await booking.populate([
    { path: 'resource', select: 'name code category location operationalStatus' },
    { path: 'user', select: 'name email role department' },
  ]);

  await logActivity({
    actor: user._id,
    action: 'BOOKING_CANCELLED',
    entityType: 'Booking',
    entityId: booking._id,
    metadata: { reason },
    ipAddress,
  });

  await createNotification({
    recipient: booking.user._id,
    type: 'booking_cancelled',
    title: 'Booking Cancelled',
    message: `Booking for ${booking.resource.name} has been cancelled.`,
    relatedEntity: { model: 'Booking', id: booking._id },
  });

  return booking.toJSON();
}
