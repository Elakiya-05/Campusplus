import * as bookingService from '../services/booking.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking(req.user._id, req.body, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Booking created successfully',
    data: { booking },
  });
});

export const listBookings = asyncHandler(async (req, res) => {
  const { bookings, meta } = await bookingService.listBookings(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Bookings fetched successfully',
    data: { bookings },
    meta,
  });
});

export const getBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.getBookingById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking fetched successfully',
    data: { booking },
  });
});

export const approveBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.approveBooking(req.user._id, req.params.id, req.ip);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking approved successfully',
    data: { booking },
  });
});

export const rejectBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.rejectBooking(
    req.user._id,
    req.params.id,
    req.body.reason,
    req.ip
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking rejected successfully',
    data: { booking },
  });
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking(
    req.user,
    req.params.id,
    req.body?.reason,
    req.ip
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking cancelled successfully',
    data: { booking },
  });
});
