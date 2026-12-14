import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireBookingApprover } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  bookingIdParamSchema,
  cancelBookingSchema,
  createBookingSchema,
  listBookingsSchema,
  rejectBookingSchema,
} from '../validators/booking.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listBookingsSchema), bookingController.listBookings);
router.get('/:id', validate(bookingIdParamSchema), bookingController.getBooking);
router.post('/', validate(createBookingSchema), bookingController.createBooking);

router.patch(
  '/:id/approve',
  requireBookingApprover,
  validate(bookingIdParamSchema),
  bookingController.approveBooking
);
router.patch(
  '/:id/reject',
  requireBookingApprover,
  validate(rejectBookingSchema),
  bookingController.rejectBooking
);
router.patch('/:id/cancel', validate(cancelBookingSchema), bookingController.cancelBooking);

export default router;
