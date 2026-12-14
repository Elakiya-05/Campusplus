import * as analyticsService from '../services/analytics.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOverview = asyncHandler(async (req, res) => {
  const overview = await analyticsService.getAnalyticsOverview(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Analytics overview fetched successfully',
    data: overview,
  });
});
