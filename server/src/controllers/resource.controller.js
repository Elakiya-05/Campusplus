import * as resourceService from '../services/resource.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listResources = asyncHandler(async (req, res) => {
  const { resources, meta } = await resourceService.listResources(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Resources fetched successfully',
    data: { resources },
    meta,
  });
});

export const getResource = asyncHandler(async (req, res) => {
  const resource = await resourceService.getResourceById(req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Resource fetched successfully',
    data: { resource },
  });
});

export const getResourceAvailability = asyncHandler(async (req, res) => {
  const availability = await resourceService.getResourceAvailability(req.params.id, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Resource availability fetched successfully',
    data: availability,
  });
});

export const createResource = asyncHandler(async (req, res) => {
  const resource = await resourceService.createResource(req.user._id, req.body, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Resource created successfully',
    data: { resource },
  });
});

export const updateResource = asyncHandler(async (req, res) => {
  const resource = await resourceService.updateResource(
    req.user._id,
    req.params.id,
    req.body,
    req.ip
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Resource updated successfully',
    data: { resource },
  });
});

export const deleteResource = asyncHandler(async (req, res) => {
  const resource = await resourceService.deactivateResource(req.user._id, req.params.id, req.ip);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Resource deactivated successfully',
    data: { resource },
  });
});
