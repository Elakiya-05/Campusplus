import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { Booking } from '../models/Booking.js';
import { AppError } from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';

const CHECKIN_EARLY_WINDOW_MS = 15 * 60 * 1000; // 15 minutes before startTime

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function constantTimeMatch(a, b) {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function canVerifyBooking(actor, bookingUserId) {
  const isOwner = bookingUserId.toString() === actor._id.toString();
  const isAdmin = actor.role === 'admin';
  const isDelegatedFaculty = actor.role === 'faculty' && actor.canApproveBookings === true;
  return isOwner || isAdmin || isDelegatedFaculty;
}

export async function generateQRForBooking(user, bookingId, ipAddress = '') {
  const booking = await Booking.findById(bookingId).populate('resource', 'name code location');
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  const isOwner = booking.user.toString() === user._id.toString();
  if (!isOwner && user.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to generate a QR code for this booking');
  }

  if (booking.status !== 'approved') {
    throw new AppError(
      409,
      'INVALID_BOOKING_STATUS',
      `QR codes can only be generated for approved bookings (current status: '${booking.status}')`
    );
  }

  const now = new Date();
  if (now > booking.endTime) {
    throw new AppError(409, 'QR_BOOKING_EXPIRED', 'Cannot generate QR code for an ended booking');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  booking.qrTokenHash = sha256(rawToken);
  booking.qrExpiresAt = booking.endTime;
  booking.qrUsedAt = null;
  await booking.save();

  const qrPayload = {
    bookingId: booking._id.toString(),
    token: rawToken,
  };
  const qrDataUrl = await QRCode.toDataURL(JSON.stringify(qrPayload));

  await logActivity({
    actor: user._id,
    action: 'QR_GENERATED',
    entityType: 'Booking',
    entityId: booking._id,
    ipAddress,
  });

  return {
    bookingId: booking._id,
    qrDataUrl,
    qrPayload,
    expiresAt: booking.qrExpiresAt,
  };
}

export async function verifyAndCheckIn(actor, { bookingId, token }, ipAddress = '') {
  const booking = await Booking.findById(bookingId).select('+qrTokenHash');
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (!canVerifyBooking(actor, booking.user)) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to verify check-in for this booking');
  }

  if (booking.qrUsedAt || booking.status === 'checked_in' || booking.status === 'completed') {
    throw new AppError(409, 'QR_ALREADY_USED', 'QR code has already been used for check-in');
  }

  if (booking.status !== 'approved') {
    throw new AppError(
      409,
      'INVALID_BOOKING_STATUS',
      `Booking is '${booking.status}' and cannot be checked in`
    );
  }

  const presentedHash = sha256(token);
  if (!constantTimeMatch(presentedHash, booking.qrTokenHash)) {
    throw new AppError(401, 'INVALID_QR_TOKEN', 'Invalid or tampered QR token');
  }

  const now = new Date();
  const expiresAt = booking.qrExpiresAt || booking.endTime;
  if (now > expiresAt || now > booking.endTime) {
    throw new AppError(410, 'QR_EXPIRED', 'QR code has expired');
  }

  const windowOpensAt = new Date(booking.startTime.getTime() - CHECKIN_EARLY_WINDOW_MS);
  if (now < windowOpensAt) {
    throw new AppError(
      409,
      'CHECKIN_WINDOW_NOT_OPEN',
      `Check-in opens 15 minutes before start time (${windowOpensAt.toISOString()})`
    );
  }

  // Atomic one-time check-in update prevents race-condition replay
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      status: 'approved',
      qrUsedAt: null,
    },
    {
      $set: {
        status: 'checked_in',
        qrUsedAt: now,
        checkedInAt: now,
      },
    },
    { returnDocument: 'after' }
  )
    .populate('resource', 'name code category location')
    .populate('user', 'name email role');

  if (!updated) {
    throw new AppError(409, 'QR_ALREADY_USED', 'QR code has already been used for check-in');
  }

  await logActivity({
    actor: actor._id,
    action: 'BOOKING_CHECKED_IN',
    entityType: 'Booking',
    entityId: updated._id,
    ipAddress,
  });

  return updated.toJSON();
}

export async function checkOutBooking(actor, bookingId, ipAddress = '') {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (!canVerifyBooking(actor, booking.user)) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to check out this booking');
  }

  if (booking.status !== 'checked_in') {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot check out a booking with status '${booking.status}'`
    );
  }

  booking.status = 'completed';
  booking.checkedOutAt = new Date();
  await booking.save();

  await booking.populate([
    { path: 'resource', select: 'name code category location' },
    { path: 'user', select: 'name email role' },
  ]);

  await logActivity({
    actor: actor._id,
    action: 'BOOKING_CHECKED_OUT',
    entityType: 'Booking',
    entityId: booking._id,
    ipAddress,
  });

  return booking.toJSON();
}
