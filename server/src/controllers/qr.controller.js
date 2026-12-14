import * as qrService from '../services/qr.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const generateQR = asyncHandler(async (req, res) => {
  const data = await qrService.generateQRForBooking(req.user, req.params.bookingId, req.ip);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'QR code generated successfully',
    data,
  });
});

export const verifyQR = asyncHandler(async (req, res) => {
  const booking = await qrService.verifyAndCheckIn(req.user, req.body, req.ip);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Check-in verified successfully',
    data: { booking },
  });
});

export const checkOut = asyncHandler(async (req, res) => {
  const booking = await qrService.checkOutBooking(req.user, req.params.bookingId, req.ip);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Checked out successfully',
    data: { booking },
  });
});
