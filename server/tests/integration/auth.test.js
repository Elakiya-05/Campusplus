import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { ActivityLog } from '../../src/models/ActivityLog.js';
import { User } from '../../src/models/User.js';

describe('Phase 1: Health, Authentication & RBAC', () => {
  describe('GET /api/v1/health & 404 handling', () => {
    it('returns 200 healthy status when DB is connected', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
    });

    it('returns standardized 404 for unknown routes', async () => {
      const res = await request(app).get('/api/v1/nonexistent');
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
    });
  });

  describe('POST /api/v1/auth/register', () => {
    it('registers a student, hashes password, sets httpOnly cookie, and hides sensitive fields', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Aarav Sharma',
        email: 'aarav@campus.edu',
        password: 'Password123',
        department: 'Computer Science',
        studentOrEmployeeId: 'CS2026001',
        // Attempt privilege escalation
        role: 'admin',
        canApproveBookings: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeTypeOf('string');
      expect(res.body.data.user.email).toBe('aarav@campus.edu');
      expect(res.body.data.user.role).toBe('student');
      expect(res.body.data.user.canApproveBookings).toBe(false);
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.body.data.user.refreshTokenHash).toBeUndefined();

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      expect(cookies[0]).toContain('cp_refresh_token=');
      expect(cookies[0]).toContain('HttpOnly');

      const dbUser = await User.findOne({ email: 'aarav@campus.edu' }).select('+passwordHash +refreshTokenHash');
      expect(dbUser).not.toBeNull();
      expect(dbUser.passwordHash).not.toBe('Password123');
      expect(await bcrypt.compare('Password123', dbUser.passwordHash)).toBe(true);
      expect(dbUser.refreshTokenHash).toBeTruthy();

      const log = await ActivityLog.findOne({ action: 'USER_REGISTERED', entityId: dbUser._id });
      expect(log).not.toBeNull();
    });

    it('rejects duplicate email with 409', async () => {
      await request(app).post('/api/v1/auth/register').send({
        name: 'Student One',
        email: 'dup@campus.edu',
        password: 'Password123',
      });

      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Student Two',
        email: 'dup@campus.edu',
        password: 'Password123',
      });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('EMAIL_EXISTS');
    });

    it('rejects invalid input with 400 validation error', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toBeDefined();
    });
  });

  describe('POST /api/v1/auth/login, /refresh, /logout', () => {
    it('logs in, rotates refresh tokens, detects token reuse, and logs out cleanly', async () => {
      await request(app).post('/api/v1/auth/register').send({
        name: 'Maya Lin',
        email: 'maya@campus.edu',
        password: 'Password123',
      });

      // Login
      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'maya@campus.edu',
        password: 'Password123',
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.accessToken).toBeTypeOf('string');
      const firstCookie = loginRes.headers['set-cookie'];

      // Wrong password
      const badLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'maya@campus.edu',
        password: 'WrongPassword1',
      });
      expect(badLogin.status).toBe(401);

      // Refresh session -> rotates token
      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', firstCookie);
      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.data.accessToken).toBeTypeOf('string');
      const rotatedCookie = refreshRes.headers['set-cookie'];
      expect(rotatedCookie[0]).not.toBe(firstCookie[0]);

      // Reuse of old refresh token -> rejected & revokes active session
      const reuseRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', firstCookie);
      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.error.code).toBe('INVALID_REFRESH_TOKEN');

      // Previously rotated token is now also revoked due to reuse detection
      const afterReuseRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', rotatedCookie);
      expect(afterReuseRes.status).toBe(401);

      // Login again & logout
      const loginRes2 = await request(app).post('/api/v1/auth/login').send({
        email: 'maya@campus.edu',
        password: 'Password123',
      });
      const activeCookie = loginRes2.headers['set-cookie'];

      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', activeCookie);
      expect(logoutRes.status).toBe(200);

      const refreshAfterLogout = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', activeCookie);
      expect(refreshAfterLogout.status).toBe(401);
    });
  });

  describe('GET & PATCH /api/v1/auth/me', () => {
    it('fetches and updates current user profile while blocking unauthenticated access', async () => {
      const unauth = await request(app).get('/api/v1/auth/me');
      expect(unauth.status).toBe(401);

      const reg = await request(app).post('/api/v1/auth/register').send({
        name: 'Rohan Patel',
        email: 'rohan@campus.edu',
        password: 'Password123',
      });
      const token = reg.body.data.accessToken;

      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe('rohan@campus.edu');
      expect(meRes.body.data.user.passwordHash).toBeUndefined();

      const updateRes = await request(app)
        .patch('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          department: 'Electrical Engineering',
          role: 'admin', // Should be stripped by Zod
        });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.user.department).toBe('Electrical Engineering');
      expect(updateRes.body.data.user.role).toBe('student');
    });

    it('changes password, invalidates refresh session, and enforces current password check', async () => {
      const reg = await request(app).post('/api/v1/auth/register').send({
        name: 'Password Tester',
        email: 'pwtest@campus.edu',
        password: 'OldPassword1',
      });
      const token = reg.body.data.accessToken;
      const cookie = reg.headers['set-cookie'];

      const wrongCurrent = await request(app)
        .patch('/api/v1/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: 'WrongPassword1',
          newPassword: 'NewPassword2',
        });
      expect(wrongCurrent.status).toBe(400);
      expect(wrongCurrent.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

      const changeRes = await request(app)
        .patch('/api/v1/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: 'OldPassword1',
          newPassword: 'NewPassword2',
        });
      expect(changeRes.status).toBe(200);

      // Old refresh cookie should no longer work
      const refreshAfterChange = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookie);
      expect(refreshAfterChange.status).toBe(401);

      // Old password fails, new password succeeds
      const oldLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'pwtest@campus.edu',
        password: 'OldPassword1',
      });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'pwtest@campus.edu',
        password: 'NewPassword2',
      });
      expect(newLogin.status).toBe(200);
    });
  });

  describe('RBAC & Admin User Management (/api/v1/users)', () => {
    it('enforces admin-only access and allows admin to manage user roles', async () => {
      // Create student via API
      const studentReg = await request(app).post('/api/v1/auth/register').send({
        name: 'Student User',
        email: 'student@campus.edu',
        password: 'Password123',
      });
      const studentToken = studentReg.body.data.accessToken;
      const studentId = studentReg.body.data.user._id;

      // Seed an admin directly in DB
      const adminPasswordHash = await bcrypt.hash('AdminPass123', 4);
      const adminUser = await User.create({
        name: 'Campus Admin',
        email: 'admin@campus.edu',
        passwordHash: adminPasswordHash,
        role: 'admin',
        canApproveBookings: true,
      });

      const adminLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'admin@campus.edu',
        password: 'AdminPass123',
      });
      const adminToken = adminLogin.body.data.accessToken;

      // Student cannot list users or change roles
      const studentListRes = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(studentListRes.status).toBe(403);

      const studentPromoteRes = await request(app)
        .patch(`/api/v1/users/${studentId}/role`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ role: 'admin' });
      expect(studentPromoteRes.status).toBe(403);

      // Admin can list users
      const adminListRes = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminListRes.status).toBe(200);
      expect(adminListRes.body.data.users.length).toBe(2);

      // Admin can promote student to faculty with approval permission
      const promoteRes = await request(app)
        .patch(`/api/v1/users/${studentId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'faculty', canApproveBookings: true });
      expect(promoteRes.status).toBe(200);
      expect(promoteRes.body.data.user.role).toBe('faculty');
      expect(promoteRes.body.data.user.canApproveBookings).toBe(true);

      // Admin cannot modify own role/status
      const selfModRes = await request(app)
        .patch(`/api/v1/users/${adminUser._id}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false });
      expect(selfModRes.status).toBe(400);
      expect(selfModRes.body.error.code).toBe('CANNOT_MODIFY_OWN_ACCESS');
    });
  });
});
