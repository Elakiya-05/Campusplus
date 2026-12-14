import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function constantTimeHashMatch(a, b) {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: 'refresh',
      jti: crypto.randomUUID(),
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );
}

export async function registerUser({ name, email, password, department, studentOrEmployeeId }, ipAddress = '') {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

  // Security: Public registration ALWAYS creates a student account without approval privileges.
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'student',
    canApproveBookings: false,
    department,
    studentOrEmployeeId,
  });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  await logActivity({
    actor: user._id,
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: user._id,
    metadata: { email: user.email, role: user.role },
    ipAddress,
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
  };
}

export async function loginUser({ email, password }, ipAddress = '') {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new AppError(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(refreshToken);
  user.lastLoginAt = new Date();
  await user.save();

  await logActivity({
    actor: user._id,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id,
    ipAddress,
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
  };
}

export async function refreshUserSession(rawRefreshToken, ipAddress = '') {
  if (!rawRefreshToken) {
    throw new AppError(401, 'REFRESH_TOKEN_REQUIRED', 'Refresh token is required');
  }

  let decoded;
  try {
    decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Session expired. Please log in again.');
    }
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }

  if (decoded.type !== 'refresh' || !decoded.sub) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token payload');
  }

  const user = await User.findById(decoded.sub).select('+refreshTokenHash');
  if (!user) {
    throw new AppError(401, 'USER_NOT_FOUND', 'User account no longer exists');
  }

  if (!user.isActive) {
    throw new AppError(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated');
  }

  const presentedHash = hashToken(rawRefreshToken);
  if (!constantTimeHashMatch(presentedHash, user.refreshTokenHash)) {
    // Possible token reuse after rotation: revoke active refresh session
    user.refreshTokenHash = null;
    await user.save();
    await logActivity({
      actor: user._id,
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      entityType: 'User',
      entityId: user._id,
      ipAddress,
    });
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh session is no longer valid');
  }

  // Rotate the refresh token with an atomic compare-and-swap: the update matches only
  // while the stored hash still equals the token validated above. If concurrent
  // requests present the same token, MongoDB applies exactly one of these updates;
  // the others match nothing, so they can neither overwrite the winner's token nor
  // start a second token chain.
  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  const { modifiedCount } = await User.updateOne(
    { _id: user._id, refreshTokenHash: presentedHash },
    { $set: { refreshTokenHash: hashToken(newRefreshToken) } }
  );

  if (modifiedCount !== 1) {
    // Lost a race: the token was valid when read, but another request rotated it
    // (or logout / password change revoked it) before this update ran. Reject with
    // the same contract as any invalid session, without issuing tokens. This is not
    // treated as reuse, so the winner's session is left intact; presenting this old
    // token again later is still caught by the reuse check above and revokes it.
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh session is no longer valid');
  }

  return {
    user: user.toJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutUser(rawRefreshToken, ipAddress = '') {
  if (!rawRefreshToken) {
    return;
  }

  try {
    const decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET);
    if (decoded?.sub) {
      const user = await User.findById(decoded.sub).select('+refreshTokenHash');
      if (user) {
        user.refreshTokenHash = null;
        await user.save();
        await logActivity({
          actor: user._id,
          action: 'USER_LOGOUT',
          entityType: 'User',
          entityId: user._id,
          ipAddress,
        });
      }
    }
  } catch {
    // Expired or invalid token on logout still succeeds cleanly after clearing cookie
  }
}

export async function updateCurrentUserProfile(userId, updates, ipAddress = '') {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.department !== undefined) user.department = updates.department;
  if (updates.studentOrEmployeeId !== undefined) {
    user.studentOrEmployeeId = updates.studentOrEmployeeId;
  }

  await user.save();

  await logActivity({
    actor: user._id,
    action: 'PROFILE_UPDATED',
    entityType: 'User',
    entityId: user._id,
    ipAddress,
  });

  return user.toJSON();
}

export async function changeCurrentUserPassword(userId, { currentPassword, newPassword }, ipAddress = '') {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);
  // Invalidate existing refresh session on password change
  user.refreshTokenHash = null;
  await user.save();

  await logActivity({
    actor: user._id,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
    ipAddress,
  });
}
