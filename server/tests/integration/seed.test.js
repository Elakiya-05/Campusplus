import { describe, expect, it } from 'vitest';
import { Booking } from '../../src/models/Booking.js';
import { MaintenanceRequest } from '../../src/models/MaintenanceRequest.js';
import { Notification } from '../../src/models/Notification.js';
import { Resource } from '../../src/models/Resource.js';
import { User } from '../../src/models/User.js';
import { runSeed } from '../../src/seed/seed.js';

describe('Development Seeder', () => {
  it('seeds sample data idempotently without duplicating records', async () => {
    process.env.SEED_DEFAULT_PASSWORD = 'SeedTestPassword123';

    await runSeed({ reset: true });
    const firstCounts = {
      users: await User.countDocuments(),
      resources: await Resource.countDocuments(),
      bookings: await Booking.countDocuments(),
      maintenance: await MaintenanceRequest.countDocuments(),
      notifications: await Notification.countDocuments(),
    };

    expect(firstCounts.users).toBe(4);
    expect(firstCounts.resources).toBe(5);
    expect(firstCounts.bookings).toBe(4);
    expect(firstCounts.maintenance).toBe(2);
    expect(firstCounts.notifications).toBe(2);

    // Run again without reset -> no duplicates
    await runSeed({ reset: false });
    expect(await User.countDocuments()).toBe(firstCounts.users);
    expect(await Resource.countDocuments()).toBe(firstCounts.resources);
    expect(await Booking.countDocuments()).toBe(firstCounts.bookings);
  });
});
