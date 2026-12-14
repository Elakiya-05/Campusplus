import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { analyticsOverviewSchema } from '../validators/analytics.validator.js';

const router = Router();

router.use(requireAuth, requireRole('admin', 'faculty'));

router.get('/overview', validate(analyticsOverviewSchema), analyticsController.getOverview);

export default router;
