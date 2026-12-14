import { Booking, ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import { Resource } from '../models/Resource.js';
import { AppError } from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';

export async function listResources({
  page = 1,
  limit = 20,
  category,
  operationalStatus,
  minCapacity,
  search,
}) {
  const filter = {};
  if (category) filter.category = category;
  if (operationalStatus) filter.operationalStatus = operationalStatus;
  if (minCapacity !== undefined) filter.capacity = { $gte: minCapacity };

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [
      { name: regex },
      { code: regex },
      { description: regex },
      { 'location.building': regex },
      { features: regex },
    ];
  }

  const skip = (page - 1) * limit;
  const [resources, total] = await Promise.all([
    Resource.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Resource.countDocuments(filter),
  ]);

  return {
    resources: resources.map((r) => r.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getResourceById(resourceId) {
  const resource = await Resource.findById(resourceId).populate('createdBy', 'name email role');
  if (!resource) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
  }
  return resource.toJSON();
}

export async function createResource(adminId, payload, ipAddress = '') {
  const existing = await Resource.findOne({ code: payload.code });
  if (existing) {
    throw new AppError(409, 'RESOURCE_CODE_EXISTS', `Resource code ${payload.code} already exists`);
  }

  const resource = await Resource.create({
    ...payload,
    createdBy: adminId,
  });

  await logActivity({
    actor: adminId,
    action: 'RESOURCE_CREATED',
    entityType: 'Resource',
    entityId: resource._id,
    metadata: { code: resource.code, category: resource.category },
    ipAddress,
  });

  return resource.toJSON();
}

export async function updateResource(adminId, resourceId, updates, ipAddress = '') {
  const resource = await Resource.findById(resourceId);
  if (!resource) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
  }

  if (updates.code && updates.code !== resource.code) {
    const duplicate = await Resource.findOne({ code: updates.code, _id: { $ne: resourceId } });
    if (duplicate) {
      throw new AppError(409, 'RESOURCE_CODE_EXISTS', `Resource code ${updates.code} already exists`);
    }
  }

  const scalarFields = [
    'name',
    'code',
    'category',
    'description',
    'capacity',
    'features',
    'imageUrl',
    'operationalStatus',
    'requiresApproval',
  ];

  for (const field of scalarFields) {
    if (updates[field] !== undefined) {
      resource[field] = updates[field];
    }
  }

  if (updates.location) {
    resource.location = {
      ...resource.location.toObject(),
      ...updates.location,
    };
  }

  await resource.save();

  await logActivity({
    actor: adminId,
    action: 'RESOURCE_UPDATED',
    entityType: 'Resource',
    entityId: resource._id,
    metadata: { operationalStatus: resource.operationalStatus },
    ipAddress,
  });

  return resource.toJSON();
}

export async function deactivateResource(adminId, resourceId, ipAddress = '') {
  const resource = await Resource.findById(resourceId);
  if (!resource) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
  }

  resource.operationalStatus = 'deactivated';
  await resource.save();

  await logActivity({
    actor: adminId,
    action: 'RESOURCE_DEACTIVATED',
    entityType: 'Resource',
    entityId: resource._id,
    metadata: { code: resource.code },
    ipAddress,
  });

  return resource.toJSON();
}

export async function getResourceAvailability(resourceId, { date, startTime, endTime }) {
  const resource = await Resource.findById(resourceId);
  if (!resource) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
  }

  let windowStart;
  let windowEnd;

  if (startTime && endTime) {
    windowStart = new Date(startTime);
    windowEnd = new Date(endTime);
    if (windowEnd <= windowStart) {
      throw new AppError(400, 'INVALID_TIME_RANGE', 'endTime must be after startTime');
    }
  } else {
    const targetDate = date ? new Date(`${date}T00:00:00.000Z`) : new Date();
    const yyyy = targetDate.getUTCFullYear();
    const mm = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(targetDate.getUTCDate()).padStart(2, '0');
    windowStart = new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
    windowEnd = new Date(`${yyyy}-${mm}-${dd}T23:59:59.999Z`);
  }

  const occupiedSlots = await Booking.find({
    resource: resource._id,
    status: { $in: ACTIVE_BOOKING_STATUSES },
    startTime: { $lt: windowEnd },
    endTime: { $gt: windowStart },
  })
    .select('startTime endTime status purpose user')
    .sort({ startTime: 1 });

  const isResourceOperational = resource.operationalStatus === 'available';
  const hasConflict = occupiedSlots.length > 0;

  return {
    resourceId: resource._id,
    operationalStatus: resource.operationalStatus,
    windowStart: windowStart.toISOString(),
    windowEnd: windowEnd.toISOString(),
    isAvailableForWindow: isResourceOperational && !hasConflict,
    occupiedSlots: occupiedSlots.map((slot) => ({
      bookingId: slot._id,
      startTime: slot.startTime,
      endTime: slot.endTime,
      status: slot.status,
    })),
  };
}
