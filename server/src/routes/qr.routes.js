import { Router } from 'express';
import * as qrController from '../controllers/qr.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { qrBookingIdParamSchema, verifyQrSchema } from '../validators/qr.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/bookings/:bookingId', validate(qrBookingIdParamSchema), qrController.generateQR);
router.post('/verify', validate(verifyQrSchema), qrController.verifyQR);
router.post('/checkout/:bookingId', validate(qrBookingIdParamSchema), qrController.checkOut);

export default router;
