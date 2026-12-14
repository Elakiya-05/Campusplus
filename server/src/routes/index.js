import { Router } from 'express';
import mongoose from 'mongoose';
import analyticsRoutes from './analytics.routes.js';
import authRoutes from './auth.routes.js';
import bookingRoutes from './booking.routes.js';
import maintenanceRoutes from './maintenance.routes.js';
import notificationRoutes from './notification.routes.js';
import qrRoutes from './qr.routes.js';
import resourceRoutes from './resource.routes.js';
import userRoutes from './user.routes.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/health', (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  return sendSuccess(res, {
    statusCode: dbReady ? 200 : 503,
    message: dbReady ? 'CampusPulse API is healthy' : 'Database unavailable',
    data: {
      status: dbReady ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/resources', resourceRoutes);
router.use('/bookings', bookingRoutes);
router.use('/qr', qrRoutes);
router.use('/maintenance', maintenanceRoutes);
router.use('/notifications', notificationRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
