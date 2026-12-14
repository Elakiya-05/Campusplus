import { Router } from 'express';
import * as resourceController from '../controllers/resource.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createResourceSchema,
  listResourcesSchema,
  resourceAvailabilitySchema,
  resourceIdParamSchema,
  updateResourceSchema,
} from '../validators/resource.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listResourcesSchema), resourceController.listResources);
router.get('/:id', validate(resourceIdParamSchema), resourceController.getResource);
router.get(
  '/:id/availability',
  validate(resourceAvailabilitySchema),
  resourceController.getResourceAvailability
);

router.post(
  '/',
  requireRole('admin'),
  validate(createResourceSchema),
  resourceController.createResource
);
router.patch(
  '/:id',
  requireRole('admin'),
  validate(updateResourceSchema),
  resourceController.updateResource
);
router.delete(
  '/:id',
  requireRole('admin'),
  validate(resourceIdParamSchema),
  resourceController.deleteResource
);

export default router;
