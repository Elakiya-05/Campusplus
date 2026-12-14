import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const notificationIdParamSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid notification ID'),
  }),
};

export const listNotificationsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
  }),
};
