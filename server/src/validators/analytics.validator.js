import { z } from 'zod';

export const analyticsOverviewSchema = {
  query: z.object({
    days: z.coerce.number().int().min(1).max(365).default(30),
    granularity: z.enum(['daily', 'weekly']).default('daily'),
  }),
};
