import { Booking } from '../models/Booking.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Resource } from '../models/Resource.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';
import { createNotification, notifyAdmins } from './notification.service.js';
import { uploadImage } from './storage.service.js';

export async function createMaintenanceRequest(userId, payload, file, ipAddress = '') {
  const resource = await Resource.findById(payload.resourceId);
  if (!resource) {
    throw new AppError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
  }

  const imageUrl = file ? await uploadImage(file, 'maintenance') : '';
  const blocksResource = Boolean(payload.blocksResource || payload.priority === 'critical');

  const requestDoc = await MaintenanceRequest.create({
    resource: resource._id,
    reportedBy: userId,
    title: payload.title,
    description: payload.description,
    priority: payload.priority,
    blocksResource,
    imageUrl,
  });

  if (blocksResource && resource.operationalStatus === 'available') {
    resource.operationalStatus = 'maintenance';
    await resource.save();
  }

  // Never silently cancel existing approved bookings; report count for admin awareness
  const affectedApprovedBookingsCount = await Booking.countDocuments({
    resource: resource._id,
    status: 'approved',
    endTime: { $gt: new Date() },
  });

  await requestDoc.populate([
    { path: 'resource', select: 'name code category operationalStatus' },
    { path: 'reportedBy', select: 'name email role' },
  ]);

  await logActivity({
    actor: userId,
    action: 'MAINTENANCE_REPORTED',
    entityType: 'MaintenanceRequest',
    entityId: requestDoc._id,
    metadata: {
      resourceId: resource._id,
      priority: requestDoc.priority,
      blocksResource,
      affectedApprovedBookingsCount,
    },
    ipAddress,
  });

  await notifyAdmins({
    type: 'maintenance_update',
    title: `New Maintenance Issue: ${resource.name}`,
    message: `${requestDoc.title} (${requestDoc.priority} priority)`,
    relatedEntity: { model: 'MaintenanceRequest', id: requestDoc._id },
  });

  return {
    maintenanceRequest: requestDoc.toJSON(),
    affectedApprovedBookingsCount,
  };
}

export async function listMaintenanceRequests({
  page = 1,
  limit = 20,
  status,
  priority,
  resourceId,
}) {
  const filter = {};
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (resourceId) filter.resource = resourceId;

  const skip = (page - 1) * limit;
  const [maintenanceRequests, total] = await Promise.all([
    MaintenanceRequest.find(filter)
      .populate('resource', 'name code category operationalStatus')
      .populate('reportedBy', 'name email role')
      .populate('assignedTo', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    MaintenanceRequest.countDocuments(filter),
  ]);

  return {
    maintenanceRequests: maintenanceRequests.map((m) => m.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function updateMaintenanceRequest(adminId, id, updates, ipAddress = '') {
  const reqDoc = await MaintenanceRequest.findById(id);
  if (!reqDoc) {
    throw new AppError(404, 'MAINTENANCE_NOT_FOUND', 'Maintenance request not found');
  }

  if (updates.assignedTo !== undefined) {
    if (updates.assignedTo !== null) {
      const assignee = await User.findById(updates.assignedTo);
      if (!assignee || !assignee.isActive) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Assigned user not found or inactive');
      }
    }
    reqDoc.assignedTo = updates.assignedTo;
    if (reqDoc.status === 'open' && updates.status === undefined && updates.assignedTo) {
      reqDoc.status = 'assigned';
    }
  }

  if (updates.priority !== undefined) reqDoc.priority = updates.priority;
  if (updates.resolutionNotes !== undefined) reqDoc.resolutionNotes = updates.resolutionNotes;
  if (updates.blocksResource !== undefined) reqDoc.blocksResource = updates.blocksResource;
  if (updates.status !== undefined) reqDoc.status = updates.status;

  if (reqDoc.status === 'resolved') {
    reqDoc.resolvedAt = reqDoc.resolvedAt || new Date();
    reqDoc.blocksResource = false;
  }

  await reqDoc.save();

  // Sync resource operationalStatus safely across multiple maintenance reports
  const resource = await Resource.findById(reqDoc.resource);
  if (resource && resource.operationalStatus !== 'deactivated') {
    const otherBlockingCount = await MaintenanceRequest.countDocuments({
      _id: { $ne: reqDoc._id },
      resource: resource._id,
      status: { $ne: 'resolved' },
      blocksResource: true,
    });

    const isStillBlocking = reqDoc.status !== 'resolved' && reqDoc.blocksResource;
    if (isStillBlocking || otherBlockingCount > 0) {
      if (resource.operationalStatus !== 'maintenance') {
        resource.operationalStatus = 'maintenance';
        await resource.save();
      }
    } else if (resource.operationalStatus === 'maintenance') {
      // Restore availability ONLY when no blocking maintenance remains
      resource.operationalStatus = 'available';
      await resource.save();
    }
  }

  await reqDoc.populate([
    { path: 'resource', select: 'name code category operationalStatus' },
    { path: 'reportedBy', select: 'name email role' },
    { path: 'assignedTo', select: 'name email role' },
  ]);

  await logActivity({
    actor: adminId,
    action: 'MAINTENANCE_UPDATED',
    entityType: 'MaintenanceRequest',
    entityId: reqDoc._id,
    metadata: { status: reqDoc.status, blocksResource: reqDoc.blocksResource },
    ipAddress,
  });

  await createNotification({
    recipient: reqDoc.reportedBy._id,
    type: 'maintenance_update',
    title: `Maintenance Update: ${reqDoc.title}`,
    message: `Status changed to '${reqDoc.status}'.`,
    relatedEntity: { model: 'MaintenanceRequest', id: reqDoc._id },
  });

  return reqDoc.toJSON();
}
