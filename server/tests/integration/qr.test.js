import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { Booking } from '../../src/models/Booking.js';
import { Resource } from '../../src/models/Resource.js';
import { User } from '../../src/models/User.js';

async function setupQrContext() {
  const hash = await bcrypt.hash('Password123', 4);
  const [admin, owner, otherStudent] = await User.create([
    { name: 'Admin', email: 'admin.qr@campus.edu', passwordHash: hash, role: 'admin', canApproveBookings: true },
    { name: 'Owner', email: 'owner.qr@campus.edu', passwordHash: hash, role: 'student' },
    { name: 'Other', email: 'other.qr@campus.edu', passwordHash: hash, role: 'student' },
  ]);

  const login = async (email) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
    return res.body.data.accessToken;
  };

  const [adminToken, ownerToken, otherToken] = await Promise.all([
    login('admin.qr@campus.edu'),
    login('owner.qr@campus.edu'),
    login('other.qr@campus.edu'),
  ]);

  const resource = await Resource.create({
    name: 'IoT Lab',
    code: 'IOT-01',
    category: 'laboratory',
    location: { building: 'Engineering', floor: '1st', roomNumber: '105' },
    capacity: 20,
    createdBy: admin._id,
  });

  return { admin, owner, otherStudent, adminToken, ownerToken, otherToken, resource };
}

describe('Phase 3: QR Check-In & Check-Out API (/api/v1/qr)', () => {
  it('generates QR only for approved bookings, stores only SHA-256 hash, verifies once, and supports checkout', async () => {
    const { owner, adminToken, ownerToken, otherToken, resource } = await setupQrContext();

    // Active window: started 5 mins ago, ends in 55 mins (within check-in window)
    const now = Date.now();
    const pendingBooking = await Booking.create({
      resource: resource._id,
      user: owner._id,
      purpose: 'Pending lab session',
      startTime: new Date(now - 5 * 60 * 1000),
      endTime: new Date(now + 55 * 60 * 1000),
      status: 'pending',
    });

    // Pending booking cannot generate QR
    const pendingQr = await request(app)
      .get(`/api/v1/qr/bookings/${pendingBooking._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(pendingQr.status).toBe(409);
    expect(pendingQr.body.error.code).toBe('INVALID_BOOKING_STATUS');

    // Approve booking
    await request(app)
      .patch(`/api/v1/bookings/${pendingBooking._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Other student cannot generate QR
    const unauthGen = await request(app)
      .get(`/api/v1/qr/bookings/${pendingBooking._id}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(unauthGen.status).toBe(403);

    // Owner generates QR
    const qrRes = await request(app)
      .get(`/api/v1/qr/bookings/${pendingBooking._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const { token } = qrRes.body.data.qrPayload;
    expect(token).toHaveLength(64);

    // DB stores hash, not raw token
    const dbBooking = await Booking.findById(pendingBooking._id).select('+qrTokenHash');
    expect(dbBooking.qrTokenHash).toBeTruthy();
    expect(dbBooking.qrTokenHash).not.toBe(token);

    // Tampered token fails
    const badTokenRes = await request(app)
      .post('/api/v1/qr/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bookingId: pendingBooking._id.toString(), token: 'a'.repeat(64) });
    expect(badTokenRes.status).toBe(401);
    expect(badTokenRes.body.error.code).toBe('INVALID_QR_TOKEN');

    // Other student cannot verify
    const unauthVerify = await request(app)
      .post('/api/v1/qr/verify')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ bookingId: pendingBooking._id.toString(), token });
    expect(unauthVerify.status).toBe(403);

    // Valid check-in succeeds
    const verifyRes = await request(app)
      .post('/api/v1/qr/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bookingId: pendingBooking._id.toString(), token });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.booking.status).toBe('checked_in');
    expect(verifyRes.body.data.booking.checkedInAt).toBeTruthy();

    // Replay attempt fails
    const replayRes = await request(app)
      .post('/api/v1/qr/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bookingId: pendingBooking._id.toString(), token });
    expect(replayRes.status).toBe(409);
    expect(replayRes.body.error.code).toBe('QR_ALREADY_USED');

    // Checkout succeeds
    const checkoutRes = await request(app)
      .post(`/api/v1/qr/checkout/${pendingBooking._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(checkoutRes.status).toBe(200);
    expect(checkoutRes.body.data.booking.status).toBe('completed');
    expect(checkoutRes.body.data.booking.checkedOutAt).toBeTruthy();
  });

  it('rejects check-in before window opens and rejects expired QR tokens', async () => {
    const { owner, ownerToken, resource } = await setupQrContext();

    // Future booking (starts in 3 hours -> check-in window not open)
    const futureBooking = await Booking.create({
      resource: resource._id,
      user: owner._id,
      purpose: 'Future lab',
      startTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
      status: 'approved',
    });

    const qrRes = await request(app)
      .get(`/api/v1/qr/bookings/${futureBooking._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const { token } = qrRes.body.data.qrPayload;

    const earlyVerify = await request(app)
      .post('/api/v1/qr/verify')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ bookingId: futureBooking._id.toString(), token });
    expect(earlyVerify.status).toBe(409);
    expect(earlyVerify.body.error.code).toBe('CHECKIN_WINDOW_NOT_OPEN');

    // Force expiry in DB
    await Booking.findByIdAndUpdate(futureBooking._id, {
      qrExpiresAt: new Date(Date.now() - 1000),
    });

    const expiredVerify = await request(app)
      .post('/api/v1/qr/verify')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ bookingId: futureBooking._id.toString(), token });
    expect(expiredVerify.status).toBe(410);
    expect(expiredVerify.body.error.code).toBe('QR_EXPIRED');
  });
});
