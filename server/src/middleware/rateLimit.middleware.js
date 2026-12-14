import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

function getClientIp(req) {
  const raw = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

function getRefreshCookieSubject(req) {
  const raw = req.cookies?.cp_refresh_token;
  if (!raw || typeof raw !== 'string') return null;
  try {
    // Unverified decode is used ONLY for rate-limit bucketing; auth.service.js still verifies JWT signatures.
    const decoded = jwt.decode(raw);
    return decoded?.sub ? String(decoded.sub) : null;
  } catch {
    return null;
  }
}

function createRateLimitHandler(defaultMessage) {
  return (req, res, _next, options) => {
    const resetMs = req.rateLimit?.resetTime
      ? req.rateLimit.resetTime.getTime() - Date.now()
      : options.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));

    res.setHeader('Retry-After', String(retryAfterSeconds));

    return res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: defaultMessage,
        retryAfterSeconds,
      },
    });
  };
}

function buildLimiter({ windowMs = FIFTEEN_MINUTES_MS, max, keyGenerator, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    handler: createRateLimitHandler(message),
  });
}

/**
 * Login rate limiter: keyed by IP + normalized email so one user's failed attempts
 * do not lock out other students/faculty sharing a campus NAT IP.
 */
export function createLoginRateLimiter({
  windowMs = FIFTEEN_MINUTES_MS,
  max = env.NODE_ENV === 'test' ? 1000 : 20,
} = {}) {
  return buildLimiter({
    windowMs,
    max,
    keyGenerator: (req) => {
      const ip = getClientIp(req);
      const email =
        typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return email ? `login:${ip}:${email}` : `login:${ip}`;
    },
    message: 'Too many login attempts for this account. Please try again later.',
  });
}

/**
 * Registration rate limiter: keyed by IP with a balanced limit for shared campus networks.
 */
export function createRegisterRateLimiter({
  windowMs = FIFTEEN_MINUTES_MS,
  max = env.NODE_ENV === 'test' ? 1000 : 25,
} = {}) {
  return buildLimiter({
    windowMs,
    max,
    keyGenerator: (req) => `register:${getClientIp(req)}`,
    message: 'Too many registration attempts from this network. Please try again later.',
  });
}

/**
 * Refresh rate limiter: independent, generous limit keyed by session subject + IP
 * to support multi-tab restoration and shared campus IPs without affecting login/register.
 */
export function createRefreshRateLimiter({
  windowMs = FIFTEEN_MINUTES_MS,
  max = env.NODE_ENV === 'test' ? 1000 : 120,
} = {}) {
  return buildLimiter({
    windowMs,
    max,
    keyGenerator: (req) => {
      const ip = getClientIp(req);
      const sub = getRefreshCookieSubject(req);
      return sub ? `refresh:user:${sub}:${ip}` : `refresh:ip:${ip}`;
    },
    message: 'Too many session refresh requests. Please wait a moment and try again.',
  });
}

/**
 * Logout rate limiter: keyed by session subject + IP.
 */
export function createLogoutRateLimiter({
  windowMs = FIFTEEN_MINUTES_MS,
  max = env.NODE_ENV === 'test' ? 1000 : 60,
} = {}) {
  return buildLimiter({
    windowMs,
    max,
    keyGenerator: (req) => {
      const ip = getClientIp(req);
      const sub = getRefreshCookieSubject(req);
      return sub ? `logout:user:${sub}:${ip}` : `logout:ip:${ip}`;
    },
    message: 'Too many logout requests. Please try again shortly.',
  });
}

export const loginRateLimiter = createLoginRateLimiter();
export const registerRateLimiter = createRegisterRateLimiter();
export const refreshRateLimiter = createRefreshRateLimiter();
export const logoutRateLimiter = createLogoutRateLimiter();
