import { Router } from 'express';
import * as maintenanceController from '../controllers/maintenance.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { uploadMaintenanceImage } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createMaintenanceSchema,
  listMaintenanceSchema,
  updateMaintenanceSchema,
} from '../validators/maintenance.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listMaintenanceSchema), maintenanceController.listMaintenance);
router.post(
  '/',
  uploadMaintenanceImage,
  validate(createMaintenanceSchema),
  maintenanceController.createMaintenance
);
router.patch(
  '/:id',
  requireRole('admin'),
  validate(updateMaintenanceSchema),
  maintenanceController.updateMaintenance
);

export default router;
