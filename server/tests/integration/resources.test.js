import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { Booking } from '../../src/models/Booking.js';
import { Resource } from '../../src/models/Resource.js';
import { User } from '../../src/models/User.js';

async function createUserAndLogin({ name, email, role = 'student', canApproveBookings = false }) {
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    canApproveBookings,
  });

  const res = await request(app).post('/api/v1/auth/login').send({
    email,
    password: 'Password123',
  });

  return { user, token: res.body.data.accessToken };
}

describe('Phase 2: Resources API (/api/v1/resources)', () => {
  it('allows only admins to create, update, and soft-deactivate resources', async () => {
    const { token: studentToken } = await createUserAndLogin({
      name: 'Student A',
      email: 'student.res@campus.edu',
      role: 'student',
    });
    const { token: facultyToken } = await createUserAndLogin({
      name: 'Faculty A',
      email: 'faculty.res@campus.edu',
      role: 'faculty',
      canApproveBookings: true,
    });
    const { token: adminToken } = await createUserAndLogin({
      name: 'Admin A',
      email: 'admin.res@campus.edu',
      role: 'admin',
      canApproveBookings: true,
    });

    const payload = {
      name: 'AI & Robotics Lab',
      code: 'LAB-101',
      category: 'laboratory',
      description: 'Equipped with GPU workstations and robotics kits',
      location: { building: 'Tech Block', floor: '1st', roomNumber: '101' },
      capacity: 30,
      features: ['GPU', 'Projector', 'Whiteboard'],
      requiresApproval: true,
    };

    // Student & Faculty blocked from creating
    const stuCreate = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${studentToken}`)
      .send(payload);
    expect(stuCreate.status).toBe(403);

    const facCreate = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send(payload);
    expect(facCreate.status).toBe(403);

    // Admin creates resource
    const createRes = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.resource.code).toBe('LAB-101');
    const resourceId = createRes.body.data.resource._id;

    // Duplicate code returns 409
    const dupRes = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(dupRes.status).toBe(409);

    // Student can read resource details
    const detailRes = await request(app)
      .get(`/api/v1/resources/${resourceId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.resource.name).toBe('AI & Robotics Lab');

    // Admin updates resource
    const updateRes = await request(app)
      .patch(`/api/v1/resources/${resourceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ capacity: 36, operationalStatus: 'maintenance' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.resource.capacity).toBe(36);
    expect(updateRes.body.data.resource.operationalStatus).toBe('maintenance');

    // Student blocked from deleting
    const stuDel = await request(app)
      .delete(`/api/v1/resources/${resourceId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(stuDel.status).toBe(403);

    // Admin soft-deactivates resource
    const delRes = await request(app)
      .delete(`/api/v1/resources/${resourceId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.resource.operationalStatus).toBe('deactivated');
  });

  it('supports search, category/status/capacity filters, pagination, and availability checks', async () => {
    const { user: admin, token: adminToken } = await createUserAndLogin({
      name: 'Admin Filter',
      email: 'admin.filter@campus.edu',
      role: 'admin',
    });
    const { user: student, token: studentToken } = await createUserAndLogin({
      name: 'Student Filter',
      email: 'student.filter@campus.edu',
      role: 'student',
    });

    const lab = await Resource.create({
      name: 'Quantum Computing Lab',
      code: 'QCL-01',
      category: 'laboratory',
      location: { building: 'Science Wing', floor: '2nd', roomNumber: '204' },
      capacity: 25,
      features: ['Cryo', 'High-Speed Net'],
      createdBy: admin._id,
    });

    await Resource.create([
      {
        name: 'Main Auditorium',
        code: 'SEM-01',
        category: 'seminar_hall',
        location: { building: 'Central Block', floor: 'Ground', roomNumber: 'G01' },
        capacity: 200,
        createdBy: admin._id,
      },
      {
        name: 'Broken Microscope',
        code: 'EQP-09',
        category: 'equipment',
        location: { building: 'Bio Block', floor: '1st', roomNumber: '110' },
        capacity: 1,
        operationalStatus: 'maintenance',
        createdBy: admin._id,
      },
    ]);

    // Filter by category & minCapacity
    const filterRes = await request(app)
      .get('/api/v1/resources?category=seminar_hall&minCapacity=100')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(filterRes.status).toBe(200);
    expect(filterRes.body.data.resources).toHaveLength(1);
    expect(filterRes.body.data.resources[0].code).toBe('SEM-01');

    // Search & pagination
    const searchRes = await request(app)
      .get('/api/v1/resources?search=Quantum&page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.resources).toHaveLength(1);
    expect(searchRes.body.meta.total).toBe(1);

    // Availability with an active booking
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const yyyy = tomorrow.getUTCFullYear();
    const mm = String(tomorrow.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    const slotStart = new Date(`${dateStr}T10:00:00.000Z`);
    const slotEnd = new Date(`${dateStr}T12:00:00.000Z`);

    await Booking.create({
      resource: lab._id,
      user: student._id,
      purpose: 'Quantum simulation run',
      startTime: slotStart,
      endTime: slotEnd,
      status: 'approved',
    });

    const busyAvail = await request(app)
      .get(`/api/v1/resources/${lab._id}/availability?startTime=${slotStart.toISOString()}&endTime=${slotEnd.toISOString()}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(busyAvail.status).toBe(200);
    expect(busyAvail.body.data.isAvailableForWindow).toBe(false);
    expect(busyAvail.body.data.occupiedSlots).toHaveLength(1);

    const freeStart = new Date(`${dateStr}T14:00:00.000Z`);
    const freeEnd = new Date(`${dateStr}T16:00:00.000Z`);
    const freeAvail = await request(app)
      .get(`/api/v1/resources/${lab._id}/availability?startTime=${freeStart.toISOString()}&endTime=${freeEnd.toISOString()}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(freeAvail.status).toBe(200);
    expect(freeAvail.body.data.isAvailableForWindow).toBe(true);
    expect(freeAvail.body.data.occupiedSlots).toHaveLength(0);
  });
});
