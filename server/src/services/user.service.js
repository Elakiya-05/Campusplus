import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';

export async function listUsers({ page = 1, limit = 20, role, isActive, search }) {
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }, { studentOrEmployeeId: regex }];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map((u) => u.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function updateUserAccess(adminId, targetUserId, updates, ipAddress = '') {
  if (adminId.toString() === targetUserId.toString()) {
    throw new AppError(400, 'CANNOT_MODIFY_OWN_ACCESS', 'Admins cannot modify their own role or active status');
  }

  const user = await User.findById(targetUserId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found');
  }

  if (updates.role !== undefined) {
    user.role = updates.role;
    if (updates.role === 'student') {
      user.canApproveBookings = false;
    }
  }

  if (updates.canApproveBookings !== undefined) {
    if (user.role === 'student' && updates.canApproveBookings === true) {
      throw new AppError(400, 'INVALID_PERMISSION', 'Students cannot be granted booking approval privileges');
    }
    user.canApproveBookings = updates.canApproveBookings;
  }

  if (updates.isActive !== undefined) {
    user.isActive = updates.isActive;
    if (!updates.isActive) {
      user.refreshTokenHash = null;
    }
  }

  await user.save();

  await logActivity({
    actor: adminId,
    action: 'USER_ACCESS_UPDATED',
    entityType: 'User',
    entityId: user._id,
    metadata: {
      role: user.role,
      canApproveBookings: user.canApproveBookings,
      isActive: user.isActive,
    },
    ipAddress,
  });

  return user.toJSON();
}
