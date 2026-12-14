import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Verifies the Bearer JWT access token, loads the active user, and attaches req.user.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'AUTH_REQUIRED', 'Authentication token is required');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'AUTH_REQUIRED', 'Authentication token is required');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Access token has expired');
    }
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
  }

  if (decoded.type !== 'access' || !decoded.sub) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token payload');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError(401, 'USER_NOT_FOUND', 'User account no longer exists');
  }

  if (!user.isActive) {
    throw new AppError(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated');
  }

  req.user = user;
  next();
});
