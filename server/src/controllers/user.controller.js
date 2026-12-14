import * as userService from '../services/user.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listUsers = asyncHandler(async (req, res) => {
  const { users, meta } = await userService.listUsers(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Users fetched successfully',
    data: { users },
    meta,
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const user = await userService.updateUserAccess(
    req.user._id,
    req.params.id,
    req.body,
    req.ip
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User access updated successfully',
    data: { user },
  });
});
