import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { Booking } from '../../src/models/Booking.js';
import { Resource } from '../../src/models/Resource.js';
import { User } from '../../src/models/User.js';

async function setupActorsAndResource() {
  const hash = await bcrypt.hash('Password123', 4);

  const [admin, approverFaculty, regularFaculty, student1, student2] = await User.create([
    { name: 'Admin', email: 'admin.bk@campus.edu', passwordHash: hash, role: 'admin', canApproveBookings: true },
    { name: 'Faculty Approver', email: 'fac.app@campus.edu', passwordHash: hash, role: 'faculty', canApproveBookings: true },
    { name: 'Faculty Regular', email: 'fac.reg@campus.edu', passwordHash: hash, role: 'faculty', canApproveBookings: false },
    { name: 'Student One', email: 'stu1.bk@campus.edu', passwordHash: hash, role: 'student' },
    { name: 'Student Two', email: 'stu2.bk@campus.edu', passwordHash: hash, role: 'student' },
  ]);

  const login = async (email) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
    return res.body.data.accessToken;
  };

  const [adminToken, approverFacultyToken, regularFacultyToken, student1Token, student2Token] =
    await Promise.all([
      login('admin.bk@campus.edu'),
      login('fac.app@campus.edu'),
      login('fac.reg@campus.edu'),
      login('stu1.bk@campus.edu'),
      login('stu2.bk@campus.edu'),
    ]);

  const resource = await Resource.create({
    name: 'Seminar Hall Alpha',
    code: 'SHA-01',
    category: 'seminar_hall',
    location: { building: 'Main Building', floor: '2nd', roomNumber: '201' },
    capacity: 120,
    operationalStatus: 'available',
    requiresApproval: true,
    createdBy: admin._id,
  });

  return {
    admin,
    student1,
    student2,
    adminToken,
    approverFacultyToken,
    regularFacultyToken,
    student1Token,
    student2Token,
    resource,
  };
}

function futureWindow(hoursFromNow, durationHours = 2) {
  const start = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

describe('Phase 2: Bookings & Conflict Prevention API (/api/v1/bookings)', () => {
  it('validates dates and blocks past or inverted booking ranges', async () => {
    const { student1Token, resource } = await setupActorsAndResource();

    // Past startTime
    const pastStart = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const pastRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Past test',
        startTime: pastStart,
        endTime: futureEnd,
      });
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('PAST_BOOKING_TIME');

    // Inverted range (endTime <= startTime)
    const start = new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const invRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Inverted range',
        startTime: start,
        endTime: end,
      });
    expect(invRes.status).toBe(400);
    expect(invRes.body.error.code).toBe('INVALID_TIME_RANGE');
  });

  it('rejects bookings for resources under maintenance or deactivated with 409', async () => {
    const { student1Token, resource } = await setupActorsAndResource();
    const { startTime, endTime } = futureWindow(24);

    resource.operationalStatus = 'maintenance';
    await resource.save();

    const maintRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Maintenance block test',
        startTime,
        endTime,
      });
    expect(maintRes.status).toBe(409);
    expect(maintRes.body.error.code).toBe('RESOURCE_UNAVAILABLE');

    resource.operationalStatus = 'deactivated';
    await resource.save();

    const deactRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Deactivated block test',
        startTime,
        endTime,
      });
    expect(deactRes.status).toBe(409);
    expect(deactRes.body.error.code).toBe('RESOURCE_UNAVAILABLE');
  });

  it('prevents overlapping bookings and enforces ownership, RBAC, approval, rejection, and cancellation', async () => {
    const {
      approverFacultyToken,
      regularFacultyToken,
      student1Token,
      student2Token,
      resource,
    } = await setupActorsAndResource();

    const { startTime, endTime } = futureWindow(48, 2);

    // Student 1 creates booking
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Robotics Workshop',
        startTime,
        endTime,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.booking.status).toBe('pending');
    const bookingId = createRes.body.data.booking._id;

    // Student 2 tries overlapping slot (partial overlap: starts 1h later, ends 2h later) -> 409
    const overlapStart = new Date(new Date(startTime).getTime() + 60 * 60 * 1000).toISOString();
    const overlapEnd = new Date(new Date(endTime).getTime() + 60 * 60 * 1000).toISOString();
    const overlapRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student2Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Overlapping event',
        startTime: overlapStart,
        endTime: overlapEnd,
      });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error.code).toBe('BOOKING_CONFLICT');

    // Back-to-back booking (starts exactly when first ends) -> allowed!
    const adjacentEnd = new Date(new Date(endTime).getTime() + 2 * 60 * 60 * 1000).toISOString();
    const adjRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student2Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Adjacent event',
        startTime: endTime,
        endTime: adjacentEnd,
      });
    expect(adjRes.status).toBe(201);
    const adjBookingId = adjRes.body.data.booking._id;

    // Student 2 cannot view or cancel Student 1's booking
    const unauthView = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${student2Token}`);
    expect(unauthView.status).toBe(403);

    const unauthCancel = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${student2Token}`)
      .send({ reason: 'Malicious cancel' });
    expect(unauthCancel.status).toBe(403);

    // Non-delegated faculty & student cannot approve/reject
    const regFacApprove = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/approve`)
      .set('Authorization', `Bearer ${regularFacultyToken}`);
    expect(regFacApprove.status).toBe(403);

    const stuApprove = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/approve`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(stuApprove.status).toBe(403);

    // Delegated faculty approves booking 1
    const approveRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/approve`)
      .set('Authorization', `Bearer ${approverFacultyToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.booking.status).toBe('approved');
    expect(approveRes.body.data.booking.reviewedAt).toBeTruthy();

    // Cannot approve an already approved booking (strict state transition)
    const reApproveRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/approve`)
      .set('Authorization', `Bearer ${approverFacultyToken}`);
    expect(reApproveRes.status).toBe(409);
    expect(reApproveRes.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Delegated faculty rejects adjacent booking
    const rejectRes = await request(app)
      .patch(`/api/v1/bookings/${adjBookingId}/reject`)
      .set('Authorization', `Bearer ${approverFacultyToken}`)
      .send({ reason: 'Maintenance scheduled after 4pm' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.booking.status).toBe('rejected');
    expect(rejectRes.body.data.booking.rejectionReason).toBe('Maintenance scheduled after 4pm');

    // Student 1 cancels their approved booking -> slot is freed!
    const cancelRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ reason: 'Speaker unavailable' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.booking.status).toBe('cancelled');

    // Student 2 can now book the freed slot
    const rebookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${student2Token}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Rebooked freed slot',
        startTime,
        endTime,
      });
    expect(rebookRes.status).toBe(201);
  });

  it('rechecks conflicts during approval and blocks conflicting pending approvals with 409', async () => {
    const { adminToken, student1, student2, resource } = await setupActorsAndResource();
    const { startTime, endTime } = futureWindow(72, 2);

    // Simulate two existing bookings in DB (e.g. one approved, one pending for the same slot)
    await Booking.create({
      resource: resource._id,
      user: student1._id,
      purpose: 'Approved event',
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      status: 'approved',
    });

    const pendingBooking = await Booking.create({
      resource: resource._id,
      user: student2._id,
      purpose: 'Conflicting pending event',
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      status: 'pending',
    });

    const approveConflictRes = await request(app)
      .patch(`/api/v1/bookings/${pendingBooking._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(approveConflictRes.status).toBe(409);
    expect(approveConflictRes.body.error.code).toBe('BOOKING_CONFLICT');
  });

  it('serializes concurrent Promise.all booking requests so only ONE succeeds and others get 409', async () => {
    const { student1Token, student2Token, resource } = await setupActorsAndResource();
    const { startTime, endTime } = futureWindow(96, 2);

    const tokens = [student1Token, student2Token, student1Token, student2Token, student1Token];
    const results = await Promise.all(
      tokens.map((token, idx) =>
        request(app)
          .post('/api/v1/bookings')
          .set('Authorization', `Bearer ${token}`)
          .send({
            resourceId: resource._id.toString(),
            purpose: `Concurrent request #${idx + 1}`,
            startTime,
            endTime,
          })
      )
    );

    const createdCount = results.filter((r) => r.status === 201).length;
    const conflictCount = results.filter((r) => r.status === 409).length;

    expect(createdCount).toBe(1);
    expect(conflictCount).toBe(4);

    const dbBookings = await Booking.find({ resource: resource._id });
    expect(dbBookings).toHaveLength(1);
  });
});
