import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  listNotificationsSchema,
  notificationIdParamSchema,
} from '../validators/notification.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listNotificationsSchema), notificationController.listNotifications);
router.patch('/read-all', notificationController.markAllAsRead);
router.patch('/:id/read', validate(notificationIdParamSchema), notificationController.markAsRead);

export default router;
