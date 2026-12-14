import { z } from 'zod';
import { BOOKING_STATUSES } from '../models/Booking.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const bookingIdParamSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid booking ID'),
  }),
};

export const listBookingsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(BOOKING_STATUSES).optional(),
    resourceId: z.string().regex(objectIdRegex, 'Invalid resource ID').optional(),
    userId: z.string().regex(objectIdRegex, 'Invalid user ID').optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  }),
};

export const createBookingSchema = {
  body: z.object({
    resourceId: z.string().regex(objectIdRegex, 'Invalid resource ID'),
    purpose: z.string().trim().min(3, 'Purpose must be at least 3 characters').max(500),
    startTime: z.string().datetime({ offset: true, message: 'startTime must be a valid ISO-8601 datetime' }),
    endTime: z.string().datetime({ offset: true, message: 'endTime must be a valid ISO-8601 datetime' }),
  }),
};

export const rejectBookingSchema = {
  params: bookingIdParamSchema.params,
  body: z.object({
    reason: z.string().trim().min(3, 'Rejection reason is required').max(500),
  }),
};

export const cancelBookingSchema = {
  params: bookingIdParamSchema.params,
  body: z
    .object({
      reason: z.string().trim().max(500).optional().default('Cancelled by user'),
    })
    .optional()
    .default({ reason: 'Cancelled by user' }),
};
