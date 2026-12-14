import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const qrBookingIdParamSchema = {
  params: z.object({
    bookingId: z.string().regex(objectIdRegex, 'Invalid booking ID'),
  }),
};

export const verifyQrSchema = {
  body: z.object({
    bookingId: z.string().regex(objectIdRegex, 'Invalid booking ID'),
    token: z.string().trim().min(32, 'Invalid QR token').max(256),
  }),
};
