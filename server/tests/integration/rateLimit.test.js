import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import * as authController from '../../src/controllers/auth.controller.js';
import { errorHandler } from '../../src/middleware/error.middleware.js';
import {
  createLoginRateLimiter,
  createLogoutRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
} from '../../src/middleware/rateLimit.middleware.js';
import { validate } from '../../src/middleware/validate.middleware.js';
import { loginSchema, registerSchema } from '../../src/validators/auth.validator.js';

function createRateLimitedAuthApp({
  loginMax = 2,
  registerMax = 2,
  refreshMax = 4,
  logoutMax = 2,
} = {}) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());

  const router = express.Router();
  router.post(
    '/register',
    createRegisterRateLimiter({ max: registerMax }),
    validate(registerSchema),
    authController.register
  );
  router.post(
    '/login',
    createLoginRateLimiter({ max: loginMax }),
    validate(loginSchema),
    authController.login
  );
  router.post('/refresh', createRefreshRateLimiter({ max: refreshMax }), authController.refresh);
  router.post('/logout', createLogoutRateLimiter({ max: logoutMax }), authController.logout);

  testApp.use('/api/v1/auth', router);
  testApp.use(errorHandler);
  return testApp;
}

describe('Separate Authentication Rate Limits', () => {
  it('enforces login limits per IP+email without blocking other users on the same IP or refresh/register', async () => {
    const testApp = createRateLimitedAuthApp({ loginMax: 2, registerMax: 5, refreshMax: 5 });

    const u1 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'User One',
      email: 'u1.rl@campus.edu',
      password: 'Password123',
    });
    const u1Cookie = u1.headers['set-cookie'];

    await request(testApp).post('/api/v1/auth/register').send({
      name: 'User Two',
      email: 'u2.rl@campus.edu',
      password: 'Password123',
    });

    // 2 failed logins for u1
    await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 'u1.rl@campus.edu', password: 'WrongPassword1' });
    await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 'u1.rl@campus.edu', password: 'WrongPassword1' });

    // 3rd attempt for u1 -> 429 with Retry-After
    const blocked = await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 'u1.rl@campus.edu', password: 'Password123' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    // u2 sharing the same IP can still log in
    const u2Login = await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 'u2.rl@campus.edu', password: 'Password123' });
    expect(u2Login.status).toBe(200);

    // u1's refresh still works independently
    const refreshRes = await request(testApp)
      .post('/api/v1/auth/refresh')
      .set('Cookie', u1Cookie);
    expect(refreshRes.status).toBe(200);
  });

  it('enforces registration limits independently from login', async () => {
    const testApp = createRateLimitedAuthApp({ loginMax: 5, registerMax: 2 });

    const r1 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Reg 1',
      email: 'reg1.rl@campus.edu',
      password: 'Password123',
    });
    expect(r1.status).toBe(201);

    const r2 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Reg 2',
      email: 'reg2.rl@campus.edu',
      password: 'Password123',
    });
    expect(r2.status).toBe(201);

    const r3 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Reg 3',
      email: 'reg3.rl@campus.edu',
      password: 'Password123',
    });
    expect(r3.status).toBe(429);
    expect(Number(r3.headers['retry-after'])).toBeGreaterThan(0);

    // Login still works on the same IP
    const loginRes = await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 'reg1.rl@campus.edu', password: 'Password123' });
    expect(loginRes.status).toBe(200);
  });

  it('isolates refresh rate limits by session subject, allows repeated refreshes, and preserves reuse detection under concurrency', async () => {
    const testApp = createRateLimitedAuthApp({ registerMax: 5, refreshMax: 4 });

    const u1 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Ref User 1',
      email: 'ref1.rl@campus.edu',
      password: 'Password123',
    });
    const u2 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Ref User 2',
      email: 'ref2.rl@campus.edu',
      password: 'Password123',
    });

    // Legitimate repeated sequential refreshes for u1 (4 allowed)
    let cookie1 = u1.headers['set-cookie'];
    for (let i = 0; i < 4; i += 1) {
      const res = await request(testApp).post('/api/v1/auth/refresh').set('Cookie', cookie1);
      expect(res.status).toBe(200);
      cookie1 = res.headers['set-cookie'];
    }

    // 5th refresh for u1 hits 429 with Retry-After
    const u1Limited = await request(testApp).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(u1Limited.status).toBe(429);
    expect(Number(u1Limited.headers['retry-after'])).toBeGreaterThan(0);

    // u2 on the same IP has an independent refresh bucket
    const u2Cookie = u2.headers['set-cookie'];
    const u2Refresh = await request(testApp).post('/api/v1/auth/refresh').set('Cookie', u2Cookie);
    expect(u2Refresh.status).toBe(200);

    // Concurrent refresh with same stale u2Cookie still enforces rotation / reuse detection
    const [c1, c2] = await Promise.all([
      request(testApp).post('/api/v1/auth/refresh').set('Cookie', u2Cookie),
      request(testApp).post('/api/v1/auth/refresh').set('Cookie', u2Cookie),
    ]);
    expect(c1.status).toBe(401);
    expect(c2.status).toBe(401);
    expect(c1.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('enforces logout rate limit independently with Retry-After header', async () => {
    const testApp = createRateLimitedAuthApp({ registerMax: 5, logoutMax: 2 });

    const u1 = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Logout User',
      email: 'out.rl@campus.edu',
      password: 'Password123',
    });
    const cookie = u1.headers['set-cookie'];

    const l1 = await request(testApp).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(l1.status).toBe(200);
    const l2 = await request(testApp).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(l2.status).toBe(200);

    const l3 = await request(testApp).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(l3.status).toBe(429);
    expect(Number(l3.headers['retry-after'])).toBeGreaterThan(0);
  });
});
