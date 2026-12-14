import { z } from 'zod';
import { MAINTENANCE_PRIORITIES, MAINTENANCE_STATUSES } from '../models/MaintenanceRequest.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const maintenanceIdParamSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid maintenance request ID'),
  }),
};

export const listMaintenanceSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(MAINTENANCE_STATUSES).optional(),
    priority: z.enum(MAINTENANCE_PRIORITIES).optional(),
    resourceId: z.string().regex(objectIdRegex, 'Invalid resource ID').optional(),
  }),
};

export const createMaintenanceSchema = {
  body: z.object({
    resourceId: z.string().regex(objectIdRegex, 'Invalid resource ID'),
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
    description: z.string().trim().min(5, 'Description must be at least 5 characters').max(1000),
    priority: z.enum(MAINTENANCE_PRIORITIES).optional().default('medium'),
    blocksResource: z
      .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
      .optional()
      .default(false),
  }),
};

export const updateMaintenanceSchema = {
  params: maintenanceIdParamSchema.params,
  body: z
    .object({
      status: z.enum(MAINTENANCE_STATUSES).optional(),
      priority: z.enum(MAINTENANCE_PRIORITIES).optional(),
      assignedTo: z.string().regex(objectIdRegex, 'Invalid assignee ID').nullable().optional(),
      blocksResource: z.boolean().optional(),
      resolutionNotes: z.string().trim().max(1000).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};
