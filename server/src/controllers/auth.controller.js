import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const REFRESH_COOKIE_NAME = 'cp_refresh_token';

const refreshCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/api/v1/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const register = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.registerUser(req.body, req.ip);

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Registration successful',
    data: { user, accessToken },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginUser(req.body, req.ip);

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: { user, accessToken },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const { user, accessToken, refreshToken } = await authService.refreshUserSession(
    rawRefreshToken,
    req.ip
  );

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Session refreshed',
    data: { user, accessToken },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutUser(rawRefreshToken, req.ip);

  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api/v1/auth',
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
    data: null,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Current user fetched',
    data: { user: req.user.toJSON() },
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateCurrentUserProfile(req.user._id, req.body, req.ip);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully',
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changeCurrentUserPassword(req.user._id, req.body, req.ip);

  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api/v1/auth',
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password updated successfully. Please log in again.',
    data: null,
  });
});
