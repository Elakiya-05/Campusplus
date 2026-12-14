import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { Booking } from '../../src/models/Booking.js';
import { Resource } from '../../src/models/Resource.js';
import { User } from '../../src/models/User.js';

async function setupMaintenanceContext() {
  const hash = await bcrypt.hash('Password123', 4);
  const [admin, student] = await User.create([
    { name: 'Admin', email: 'admin.mnt@campus.edu', passwordHash: hash, role: 'admin', canApproveBookings: true },
    { name: 'Student', email: 'stu.mnt@campus.edu', passwordHash: hash, role: 'student' },
  ]);

  const login = async (email) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
    return res.body.data.accessToken;
  };

  const [adminToken, studentToken] = await Promise.all([
    login('admin.mnt@campus.edu'),
    login('stu.mnt@campus.edu'),
  ]);

  const resource = await Resource.create({
    name: 'Chemistry Lab 2',
    code: 'CHEM-02',
    category: 'laboratory',
    location: { building: 'Science Block', floor: '3rd', roomNumber: '302' },
    capacity: 30,
    createdBy: admin._id,
  });

  return { admin, student, adminToken, studentToken, resource };
}

describe('Phase 3: Maintenance API (/api/v1/maintenance)', () => {
  it('blocks new bookings on blocking maintenance, preserves existing approved bookings, and restores availability only when all blocking reports are resolved', async () => {
    const { student, adminToken, studentToken, resource } = await setupMaintenanceContext();

    // Existing approved booking should NOT be silently cancelled
    const approvedBooking = await Booking.create({
      resource: resource._id,
      user: student._id,
      purpose: 'Approved experiment',
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 26 * 60 * 60 * 1000),
      status: 'approved',
    });

    // Report 1: blocking maintenance
    const rep1 = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        resourceId: resource._id.toString(),
        title: 'Fume hood failure',
        description: 'Exhaust fan motor is unresponsive',
        priority: 'high',
        blocksResource: true,
      });
    expect(rep1.status).toBe(201);
    expect(rep1.body.data.affectedApprovedBookingsCount).toBe(1);
    const id1 = rep1.body.data.maintenanceRequest._id;

    // Existing approved booking remains approved
    const stillApproved = await Booking.findById(approvedBooking._id);
    expect(stillApproved.status).toBe('approved');

    // New booking is blocked (409 RESOURCE_UNAVAILABLE)
    const newBookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        resourceId: resource._id.toString(),
        purpose: 'Blocked booking',
        startTime: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 50 * 60 * 60 * 1000).toISOString(),
      });
    expect(newBookingRes.status).toBe(409);
    expect(newBookingRes.body.error.code).toBe('RESOURCE_UNAVAILABLE');

    // Report 2: second blocking maintenance on same resource
    const rep2 = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        resourceId: resource._id.toString(),
        title: 'Gas valve leak',
        description: 'Main gas line valve needs replacement',
        priority: 'critical',
      });
    expect(rep2.status).toBe(201);
    const id2 = rep2.body.data.maintenanceRequest._id;

    // Student cannot update maintenance request
    const stuUpdate = await request(app)
      .patch(`/api/v1/maintenance/${id1}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ status: 'resolved' });
    expect(stuUpdate.status).toBe(403);

    // Admin resolves Report 1 -> resource MUST remain 'maintenance' because Report 2 is still blocking
    const res1 = await request(app)
      .patch(`/api/v1/maintenance/${id1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved', resolutionNotes: 'Fan replaced' });
    expect(res1.status).toBe(200);
    expect(res1.body.data.maintenanceRequest.resource.operationalStatus).toBe('maintenance');

    // Admin resolves Report 2 -> resource now restored to 'available'
    const res2 = await request(app)
      .patch(`/api/v1/maintenance/${id2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved', resolutionNotes: 'Valve replaced' });
    expect(res2.status).toBe(200);
    expect(res2.body.data.maintenanceRequest.resource.operationalStatus).toBe('available');
  });

  it('validates uploaded image MIME type and stores valid PNG image', async () => {
    const { studentToken, resource } = await setupMaintenanceContext();

    // Invalid MIME type rejected
    const badFileRes = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('resourceId', resource._id.toString())
      .field('title', 'Bad attachment')
      .field('description', 'Uploading a text file instead of image')
      .attach('image', Buffer.from('not-an-image'), {
        filename: 'test.txt',
        contentType: 'text/plain',
      });
    expect(badFileRes.status).toBe(400);
    expect(badFileRes.body.error.code).toBe('INVALID_FILE_TYPE');

    // Valid PNG upload succeeds
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const okRes = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('resourceId', resource._id.toString())
      .field('title', 'Projector bulb dim')
      .field('description', 'Attached photo of dim projector output')
      .attach('image', validPng, {
        filename: 'projector.png',
        contentType: 'image/png',
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.maintenanceRequest.imageUrl).toMatch(/^\/uploads\/maintenance\/.+\.png$/);
  });
});
