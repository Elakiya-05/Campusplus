import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { listUsersSchema, updateUserRoleSchema } from '../validators/user.validator.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/', validate(listUsersSchema), userController.listUsers);
router.patch('/:id/role', validate(updateUserRoleSchema), userController.updateUserRole);

export default router;
