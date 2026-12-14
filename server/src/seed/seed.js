import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Booking } from '../models/Booking.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Notification } from '../models/Notification.js';
import { Resource } from '../models/Resource.js';
import { User } from '../models/User.js';

export async function runSeed({ reset = false } = {}) {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seeder in production environment.');
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@campuspulse.edu';
  const facultyEmail = process.env.SEED_FACULTY_EMAIL || 'faculty@campuspulse.edu';
  const student1Email = process.env.SEED_STUDENT1_EMAIL || 'aarav@campuspulse.edu';
  const student2Email = process.env.SEED_STUDENT2_EMAIL || 'maya@campuspulse.edu';

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || process.env.SEED_DEFAULT_PASSWORD;
  const facultyPassword = process.env.SEED_FACULTY_PASSWORD || process.env.SEED_DEFAULT_PASSWORD;
  const studentPassword = process.env.SEED_STUDENT_PASSWORD || process.env.SEED_DEFAULT_PASSWORD;

  if (!adminPassword || !facultyPassword || !studentPassword) {
    throw new Error(
      'Missing seed passwords. Set SEED_DEFAULT_PASSWORD (or SEED_ADMIN_PASSWORD, SEED_FACULTY_PASSWORD, SEED_STUDENT_PASSWORD) in server/.env.'
    );
  }

  if (reset) {
    await Promise.all([
      Notification.deleteMany({}),
      MaintenanceRequest.deleteMany({}),
      Booking.deleteMany({}),
      Resource.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  const upsertUser = async ({ name, email, password, role, department, studentOrEmployeeId, canApproveBookings }) => {
    let user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
      user = await User.create({
        name,
        email: email.toLowerCase(),
        passwordHash,
        role,
        department,
        studentOrEmployeeId,
        canApproveBookings,
      });
    }
    return user;
  };

  const admin = await upsertUser({
    name: 'Dr. Kavya Nair',
    email: adminEmail,
    password: adminPassword,
    role: 'admin',
    department: 'Campus Operations',
    studentOrEmployeeId: 'ADM-001',
    canApproveBookings: true,
  });

  const faculty = await upsertUser({
    name: 'Prof. Vikram Rao',
    email: facultyEmail,
    password: facultyPassword,
    role: 'faculty',
    department: 'Computer Science',
    studentOrEmployeeId: 'FAC-104',
    canApproveBookings: true,
  });

  const student1 = await upsertUser({
    name: 'Aarav Sharma',
    email: student1Email,
    password: studentPassword,
    role: 'student',
    department: 'Computer Science',
    studentOrEmployeeId: 'CS2026-011',
    canApproveBookings: false,
  });

  const student2 = await upsertUser({
    name: 'Maya Lin',
    email: student2Email,
    password: studentPassword,
    role: 'student',
    department: 'Electrical Engineering',
    studentOrEmployeeId: 'EE2026-042',
    canApproveBookings: false,
  });

  const resourceSpecs = [
    {
      name: 'AI & Robotics Laboratory',
      code: 'LAB-AI-101',
      category: 'laboratory',
      description: 'Equipped with 30 GPU workstations, robotics kits, and 4K projection.',
      location: { building: 'Tech Block', floor: '1st', roomNumber: '101' },
      capacity: 30,
      features: ['RTX Workstations', 'Projector', 'High-Speed LAN'],
      operationalStatus: 'available',
      requiresApproval: true,
    },
    {
      name: 'Turing Seminar Hall',
      code: 'SEM-TUR-01',
      category: 'seminar_hall',
      description: 'Tiered auditorium for tech talks, hackathons, and guest lectures.',
      location: { building: 'Central Block', floor: 'Ground', roomNumber: 'G01' },
      capacity: 180,
      features: ['Dolby Audio', 'Dual Projectors', 'Livestream Rig'],
      operationalStatus: 'available',
      requiresApproval: true,
    },
    {
      name: 'Smart Classroom 204',
      code: 'CLS-204',
      category: 'classroom',
      description: 'Interactive whiteboard classroom for workshops and group study.',
      location: { building: 'Academic Wing', floor: '2nd', roomNumber: '204' },
      capacity: 45,
      features: ['Smart Board', 'AC', 'USB-C Dock'],
      operationalStatus: 'available',
      requiresApproval: false,
    },
    {
      name: 'High-Performance Compute Node',
      code: 'CMP-HPC-02',
      category: 'computer',
      description: 'Dedicated ML training workstation cluster.',
      location: { building: 'CS Block', floor: '3rd', roomNumber: '312' },
      capacity: 4,
      features: ['Dual A100', '128GB RAM'],
      operationalStatus: 'available',
      requiresApproval: true,
    },
    {
      name: 'Oscilloscope & Signal Kit',
      code: 'EQP-OSC-05',
      category: 'equipment',
      description: 'Portable digital storage oscilloscope for electronics prototyping.',
      location: { building: 'EE Block', floor: '1st', roomNumber: '108' },
      capacity: 2,
      features: ['4-Channel', '1GHz Bandwidth'],
      operationalStatus: 'maintenance',
      requiresApproval: true,
    },
  ];

  const resources = [];
  for (const spec of resourceSpecs) {
    let resDoc = await Resource.findOne({ code: spec.code });
    if (!resDoc) {
      resDoc = await Resource.create({ ...spec, createdBy: admin._id });
    }
    resources.push(resDoc);
  }

  const existingBookings = await Booking.countDocuments();
  if (existingBookings === 0) {
    const now = Date.now();
    const hour = 60 * 60 * 1000;

    await Booking.create([
      {
        resource: resources[0]._id,
        user: student1._id,
        purpose: 'Autonomous drone navigation sprint',
        startTime: new Date(now + 24 * hour),
        endTime: new Date(now + 26 * hour),
        status: 'approved',
        reviewedBy: faculty._id,
        reviewedAt: new Date(),
      },
      {
        resource: resources[1]._id,
        user: student2._id,
        purpose: 'IEEE Chapter Annual Symposium',
        startTime: new Date(now + 48 * hour),
        endTime: new Date(now + 51 * hour),
        status: 'pending',
      },
      {
        resource: resources[2]._id,
        user: student1._id,
        purpose: 'Algorithms peer study session',
        startTime: new Date(now + 72 * hour),
        endTime: new Date(now + 74 * hour),
        status: 'cancelled',
        cancellationReason: 'Rescheduled to next week',
      },
      {
        resource: resources[3]._id,
        user: student2._id,
        purpose: 'Vision model fine-tuning',
        startTime: new Date(now + 96 * hour),
        endTime: new Date(now + 98 * hour),
        status: 'rejected',
        reviewedBy: admin._id,
        reviewedAt: new Date(),
        rejectionReason: 'Reserved for scheduled cluster maintenance',
      },
    ]);
  }

  const existingMaintenance = await MaintenanceRequest.countDocuments();
  if (existingMaintenance === 0) {
    await MaintenanceRequest.create([
      {
        resource: resources[4]._id,
        reportedBy: student2._id,
        title: 'Channel 2 probe calibration drift',
        description: 'Voltage reading shows +15% offset on Channel 2 during lab test.',
        priority: 'high',
        status: 'in_progress',
        assignedTo: faculty._id,
        blocksResource: true,
      },
      {
        resource: resources[0]._id,
        reportedBy: student1._id,
        title: 'Whiteboard markers depleted',
        description: 'Need fresh dry-erase markers in Tech Block 101.',
        priority: 'low',
        status: 'open',
        blocksResource: false,
      },
    ]);
  }

  const existingNotifications = await Notification.countDocuments();
  if (existingNotifications === 0) {
    await Notification.create([
      {
        recipient: student1._id,
        type: 'booking_approved',
        title: 'Booking Approved',
        message: 'Your booking for AI & Robotics Laboratory has been approved.',
        isRead: false,
      },
      {
        recipient: student2._id,
        type: 'booking_rejected',
        title: 'Booking Rejected',
        message: 'Your booking for High-Performance Compute Node was rejected.',
        isRead: false,
      },
    ]);
  }

  return {
    users: 4,
    resources: resources.length,
  };
}

// Run when invoked directly from CLI
const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectRun) {
  const reset = process.argv.includes('--reset');
  connectDatabase()
    .then(() => runSeed({ reset }))
    .then((summary) => {
      console.log('✅ Development seed complete:', summary);
      return disconnectDatabase();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Seed failed:', err.message);
      process.exit(1);
    });
}
