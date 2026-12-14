import { emitToUser } from '../config/socket.js';
import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

/**
 * Persist notification in MongoDB BEFORE emitting over Socket.IO.
 */
export async function createNotification({
  recipient,
  type,
  title,
  message,
  relatedEntity = { model: '', id: null },
}) {
  const notification = await Notification.create({
    recipient,
    type,
    title,
    message,
    relatedEntity,
  });

  const payload = notification.toJSON();
  emitToUser(recipient, 'notification:new', payload);
  return payload;
}

export async function notifyAdmins({ type, title, message, relatedEntity }) {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  return Promise.all(
    admins.map((admin) =>
      createNotification({
        recipient: admin._id,
        type,
        title,
        message,
        relatedEntity,
      })
    )
  );
}

export async function listNotifications(userId, { page = 1, limit = 20, unreadOnly = false }) {
  const filter = { recipient: userId };
  if (unreadOnly) {
    filter.isRead = false;
  }

  const skip = (page - 1) * limit;
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: userId, isRead: false }),
  ]);

  return {
    notifications: notifications.map((n) => n.toJSON()),
    unreadCount,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function markNotificationRead(userId, notificationId) {
  const notification = await Notification.findById(notificationId);
  if (!notification) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
  }

  if (notification.recipient.toString() !== userId.toString()) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot modify another user\'s notification');
  }

  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }

  return notification.toJSON();
}

export async function markAllNotificationsRead(userId) {
  const result = await Notification.updateMany(
    { recipient: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  return { modifiedCount: result.modifiedCount };
}

/**
 * Duplicate-safe booking reminder sweep for approved bookings starting within windowMinutes.
 */
export async function sendUpcomingBookingReminders(windowMinutes = 60) {
  const now = new Date();
  const horizon = new Date(now.getTime() + windowMinutes * 60 * 1000);

  const candidates = await Booking.find({
    status: 'approved',
    reminderSent: false,
    startTime: { $gt: now, $lte: horizon },
  })
    .populate('resource', 'name code')
    .select('_id user resource startTime');

  const sent = [];

  for (const candidate of candidates) {
    // Atomic claim prevents duplicate reminders across concurrent sweeps
    const claimed = await Booking.findOneAndUpdate(
      { _id: candidate._id, reminderSent: false, status: 'approved' },
      { $set: { reminderSent: true } },
      { returnDocument: 'after' }
    );

    if (!claimed) {
      continue;
    }

    const resourceName = candidate.resource?.name || 'your reserved resource';
    const notif = await createNotification({
      recipient: candidate.user,
      type: 'booking_reminder',
      title: 'Upcoming Booking Reminder',
      message: `Your booking for ${resourceName} starts at ${candidate.startTime.toISOString()}.`,
      relatedEntity: { model: 'Booking', id: candidate._id },
    });

    sent.push(notif);
  }

  return { sentCount: sent.length, notifications: sent };
}
