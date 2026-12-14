import { z } from 'zod';
import { USER_ROLES } from '../models/User.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const listUsersSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    role: z.enum(USER_ROLES).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

export const updateUserRoleSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
  body: z
    .object({
      role: z.enum(USER_ROLES).optional(),
      canApproveBookings: z.boolean().optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field (role, canApproveBookings, isActive) is required',
    }),
};
