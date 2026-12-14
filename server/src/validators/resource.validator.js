import { z } from 'zod';
import { RESOURCE_CATEGORIES, RESOURCE_STATUSES } from '../models/Resource.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const locationSchema = z.object({
  building: z.string().trim().min(1, 'Building is required').max(100),
  floor: z.string().trim().max(30).optional().default(''),
  roomNumber: z.string().trim().max(30).optional().default(''),
});

export const resourceIdParamSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid resource ID'),
  }),
};

export const listResourcesSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    category: z.enum(RESOURCE_CATEGORIES).optional(),
    operationalStatus: z.enum(RESOURCE_STATUSES).optional(),
    minCapacity: z.coerce.number().int().min(1).optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

export const createResourceSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(120),
    code: z.string().trim().min(2).max(30).toUpperCase(),
    category: z.enum(RESOURCE_CATEGORIES),
    description: z.string().trim().max(1000).optional().default(''),
    location: locationSchema,
    capacity: z.coerce.number().int().min(1).max(5000),
    features: z.array(z.string().trim().min(1).max(60)).max(30).optional().default([]),
    imageUrl: z.string().trim().url('Invalid image URL').or(z.literal('')).optional().default(''),
    operationalStatus: z.enum(RESOURCE_STATUSES).optional().default('available'),
    requiresApproval: z.boolean().optional().default(true),
  }),
};

export const updateResourceSchema = {
  params: resourceIdParamSchema.params,
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      code: z.string().trim().min(2).max(30).toUpperCase().optional(),
      category: z.enum(RESOURCE_CATEGORIES).optional(),
      description: z.string().trim().max(1000).optional(),
      location: locationSchema.partial().optional(),
      capacity: z.coerce.number().int().min(1).max(5000).optional(),
      features: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
      imageUrl: z.string().trim().url('Invalid image URL').or(z.literal('')).optional(),
      operationalStatus: z.enum(RESOURCE_STATUSES).optional(),
      requiresApproval: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const resourceAvailabilitySchema = {
  params: resourceIdParamSchema.params,
  query: z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be in YYYY-MM-DD format')
      .optional(),
    startTime: z.string().datetime({ offset: true }).optional(),
    endTime: z.string().datetime({ offset: true }).optional(),
  }),
};
