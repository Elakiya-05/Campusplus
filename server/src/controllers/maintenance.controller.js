import * as maintenanceService from '../services/maintenance.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createMaintenance = asyncHandler(async (req, res) => {
  const result = await maintenanceService.createMaintenanceRequest(
    req.user._id,
    req.body,
    req.file,
    req.ip
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Maintenance request reported successfully',
    data: result,
  });
});

export const listMaintenance = asyncHandler(async (req, res) => {
  const { maintenanceRequests, meta } = await maintenanceService.listMaintenanceRequests(
    req.query
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Maintenance requests fetched successfully',
    data: { maintenanceRequests },
    meta,
  });
});

export const updateMaintenance = asyncHandler(async (req, res) => {
  const maintenanceRequest = await maintenanceService.updateMaintenanceRequest(
    req.user._id,
    req.params.id,
    req.body,
    req.ip
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Maintenance request updated successfully',
    data: { maintenanceRequest },
  });
});
