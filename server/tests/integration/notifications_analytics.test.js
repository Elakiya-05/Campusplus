import http from 'node:http';
import bcrypt from 'bcrypt';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { initSocketServer } from '../../src/config/socket.js';
import { Booking } from '../../src/models/Booking.js';
import { Resource } from '../../src/models/Resource.js';
import { User } from '../../src/models/User.js';
import { sendUpcomingBookingReminders } from '../../src/services/notification.service.js';

async function setupContext() {
  const hash = await bcrypt.hash('Password123', 4);
  const [admin, faculty, student1, student2] = await User.create([
    { name: 'Admin', email: 'admin.na@campus.edu', passwordHash: hash, role: 'admin', canApproveBookings: true },
    { name: 'Faculty', email: 'fac.na@campus.edu', passwordHash: hash, role: 'faculty' },
    { name: 'Student 1', email: 'stu1.na@campus.edu', passwordHash: hash, role: 'student' },
    { name: 'Student 2', email: 'stu2.na@campus.edu', passwordHash: hash, role: 'student' },
  ]);

  const login = async (email) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
    return res.body.data.accessToken;
  };

  const [adminToken, facultyToken, student1Token, student2Token] = await Promise.all([
    login('admin.na@campus.edu'),
    login('fac.na@campus.edu'),
    login('stu1.na@campus.edu'),
    login('stu2.na@campus.edu'),
  ]);

  const resource = await Resource.create({
    name: 'Data Science Cluster',
    code: 'DSC-01',
    category: 'computer',
    location: { building: 'CS Block', floor: '2nd', roomNumber: '210' },
    capacity: 40,
    createdBy: admin._id,
  });

  return { admin, faculty, student1, student2, adminToken, facultyToken, student1Token, student2Token, resource };
}

describe('Phase 3: Notifications, Socket.IO, Reminders & Analytics', () => {
  it('persists notifications on booking approval, enforces ownership, and deduplicates booking reminders', async () => {
    const { student1, adminToken, student1Token, student2Token, resource } = await setupContext();

    // Create booking starting in 30 minutes
    const booking = await Booking.create({
      resource: resource._id,
      user: student1._id,
      purpose: 'ML Training',
      startTime: new Date(Date.now() + 30 * 60 * 1000),
      endTime: new Date(Date.now() + 90 * 60 * 1000),
      status: 'pending',
    });

    // Approve -> creates persistent notification
    const approveRes = await request(app)
      .patch(`/api/v1/bookings/${booking._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);

    const listRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.notifications).toHaveLength(1);
    expect(listRes.body.data.unreadCount).toBe(1);
    const notifId = listRes.body.data.notifications[0]._id;

    // Student 2 cannot mark Student 1's notification read
    const unauthRead = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${student2Token}`);
    expect(unauthRead.status).toBe(403);

    // Student 1 marks read
    const readRes = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.notification.isRead).toBe(true);

    // Duplicate-safe reminder sweep
    const sweep1 = await sendUpcomingBookingReminders(60);
    expect(sweep1.sentCount).toBe(1);

    const sweep2 = await sendUpcomingBookingReminders(60);
    expect(sweep2.sentCount).toBe(0);

    // Mark all read
    const readAllRes = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.modifiedCount).toBe(1);
  });

  it('authenticates Socket.IO connections with JWT and delivers real-time notifications to user rooms', async () => {
    const { student1, adminToken, student1Token, resource } = await setupContext();

    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const url = `http://127.0.0.1:${port}`;

    try {
      // Unauthenticated connection rejected
      await expect(
        new Promise((resolve, reject) => {
          const badClient = ioClient(url, { reconnection: false });
          badClient.on('connect', () => {
            badClient.close();
            reject(new Error('Should not have connected without token'));
          });
          badClient.on('connect_error', (err) => {
            badClient.close();
            resolve(err.message);
          });
        })
      ).resolves.toBeTruthy();

      // Authenticated client receives notification:new on booking approval
      const client = ioClient(url, {
        auth: { token: student1Token },
        reconnection: false,
      });

      await new Promise((resolve, reject) => {
        client.on('connect', resolve);
        client.on('connect_error', reject);
      });

      const receivedPromise = new Promise((resolve) => {
        client.on('notification:new', (payload) => resolve(payload));
      });

      const booking = await Booking.create({
        resource: resource._id,
        user: student1._id,
        purpose: 'Socket test booking',
        startTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 4 * 60 * 60 * 1000),
        status: 'pending',
      });

      await request(app)
        .patch(`/api/v1/bookings/${booking._id}/approve`)
        .set('Authorization', `Bearer ${adminToken}`);

      const received = await receivedPromise;
      expect(received.type).toBe('booking_approved');
      expect(received.title).toBe('Booking Approved');

      client.close();
    } finally {
      io.close();
      await new Promise((resolve) => httpServer.close(resolve));
    }
  });

  it('returns accurate MongoDB aggregation analytics and enforces role access', async () => {
    const { student1, adminToken, facultyToken, student1Token, resource } = await setupContext();

    // Student blocked from analytics
    const stuRes = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(stuRes.status).toBe(403);

    // Seed bookings: 1 approved, 1 cancelled, 1 rejected
    const base = Date.now() + 24 * 60 * 60 * 1000;
    await Booking.create([
      {
        resource: resource._id,
        user: student1._id,
        purpose: 'Approved 2h',
        startTime: new Date(base),
        endTime: new Date(base + 2 * 60 * 60 * 1000),
        status: 'approved',
      },
      {
        resource: resource._id,
        user: student1._id,
        purpose: 'Cancelled',
        startTime: new Date(base + 3 * 60 * 60 * 1000),
        endTime: new Date(base + 4 * 60 * 60 * 1000),
        status: 'cancelled',
      },
      {
        resource: resource._id,
        user: student1._id,
        purpose: 'Rejected',
        startTime: new Date(base + 5 * 60 * 60 * 1000),
        endTime: new Date(base + 6 * 60 * 60 * 1000),
        status: 'rejected',
      },
    ]);

    const adminRes = await request(app)
      .get('/api/v1/analytics/overview?days=30&granularity=daily')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.resources.total).toBe(1);
    expect(adminRes.body.data.bookings.total).toBe(3);
    expect(adminRes.body.data.bookings.active).toBe(1);
    expect(adminRes.body.data.bookings.cancellationRate).toBe(33.33);
    expect(adminRes.body.data.bookings.rejectionRate).toBe(33.33);
    expect(adminRes.body.data.topResources[0].code).toBe('DSC-01');
    expect(adminRes.body.data.utilization[0].bookedHours).toBe(2);
    expect(adminRes.body.data.trends.length).toBeGreaterThanOrEqual(1);

    // Faculty can also view analytics
    const facRes = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facRes.status).toBe(200);
  });
});
