import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { ActivityLog } from '../../src/models/ActivityLog.js';

const REFRESH_URL = '/api/v1/auth/refresh';
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/** Raw refresh-token value from a Set-Cookie header. */
function refreshTokenFrom(res) {
  const cookie = (res.headers['set-cookie'] || []).find((c) => c.startsWith('cp_refresh_token='));
  return cookie ? decodeURIComponent(cookie.split(';')[0].slice('cp_refresh_token='.length)) : null;
}

const refreshWith = (token) => request(app).post(REFRESH_URL).set('Cookie', `cp_refresh_token=${token}`);

async function registerStudent(email) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Race Tester', email, password: 'Password123' });
  expect(res.status).toBe(201);
  return { userId: res.body.data.user._id, token: refreshTokenFrom(res) };
}

async function storedHash(userId) {
  const user = await User.findById(userId).select('+refreshTokenHash');
  return user.refreshTokenHash;
}

/**
 * Hold every rotation write until `parties` requests have reached it. Each request
 * only reaches the write after reading and validating the stored hash, so this
 * forces the worst-case interleaving: all requests validate the same token before
 * any of them rotates it.
 */
function gateRotationWrites(parties) {
  const original = User.updateOne.bind(User);
  let arrived = 0;
  let open;
  const gate = new Promise((resolve) => (open = resolve));
  const spy = vi.spyOn(User, 'updateOne').mockImplementation((...args) => {
    arrived += 1;
    if (arrived === parties) open();
    return gate.then(() => original(...args));
  });
  return spy;
}

/**
 * Pause the next request right after it reads the user document (and therefore the
 * stored refresh-token hash), before it can write anything. Only the first
 * User.findById call is held; later calls (logout, password change, auth middleware)
 * run normally. Holding at the read rather than at the write keeps the test
 * independent of how rotation is implemented.
 */
function holdAfterNextUserRead() {
  const originalFindById = User.findById.bind(User);
  let markArrived;
  let open;
  const arrived = new Promise((resolve) => (markArrived = resolve));
  const gate = new Promise((resolve) => (open = resolve));
  let held = false;
  vi.spyOn(User, 'findById').mockImplementation((...args) => {
    const query = originalFindById(...args);
    if (held) return query;
    held = true;
    return {
      select: (...fields) => ({
        then: (resolve, reject) =>
          query
            .select(...fields)
            .exec()
            .then(async (doc) => {
              markArrived();
              await gate;
              return doc;
            })
            .then(resolve, reject),
      }),
    };
  });
  return { arrived, release: () => open() };
}

describe('Refresh racing logout and password change', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cannot resurrect a session that logout revoked while the refresh was in flight', async () => {
    const { userId, token } = await registerStudent('race.logout@campus.edu');
    const held = holdAfterNextUserRead();

    const refreshInFlight = refreshWith(token).then((res) => res);
    await held.arrived; // the refresh has validated the token and is about to rotate it

    const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', `cp_refresh_token=${token}`);
    expect(logoutRes.status).toBe(200);
    expect(await storedHash(userId)).toBeNull();

    held.release();
    const refreshRes = await refreshInFlight;
    vi.restoreAllMocks();

    expect(refreshRes.status).toBe(401);
    expect(refreshRes.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    expect(refreshTokenFrom(refreshRes)).toBeNull();
    expect(await storedHash(userId)).toBeNull(); // still logged out: nothing was written
    expect((await refreshWith(token)).status).toBe(401);
  });

  it('cannot resurrect a session that a password change revoked while the refresh was in flight', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Race Tester', email: 'race.password@campus.edu', password: 'Password123' });
    const userId = reg.body.data.user._id;
    const token = refreshTokenFrom(reg);
    const accessToken = reg.body.data.accessToken;
    const held = holdAfterNextUserRead();

    const refreshInFlight = refreshWith(token).then((res) => res);
    await held.arrived;

    const changeRes = await request(app)
      .patch('/api/v1/auth/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
    expect(changeRes.status).toBe(200);
    expect(await storedHash(userId)).toBeNull();

    held.release();
    const refreshRes = await refreshInFlight;
    vi.restoreAllMocks();

    expect(refreshRes.status).toBe(401);
    expect(refreshRes.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    expect(refreshTokenFrom(refreshRes)).toBeNull();
    expect(await storedHash(userId)).toBeNull();

    // Only the new password opens a new session
    const oldLogin = await request(app).post('/api/v1/auth/login').send({ email: 'race.password@campus.edu', password: 'Password123' });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post('/api/v1/auth/login').send({ email: 'race.password@campus.edu', password: 'NewPassword456' });
    expect(newLogin.status).toBe(200);
    expect(await storedHash(userId)).toBe(sha256(refreshTokenFrom(newLogin)));
  });

  it('leaves no usable token when logout and refresh are sent at the same time', async () => {
    for (let i = 0; i < 5; i += 1) {
      const { userId, token } = await registerStudent(`race.logout.burst${i}@campus.edu`);
      const [refreshRes, logoutRes] = await Promise.all([
        refreshWith(token),
        request(app).post('/api/v1/auth/logout').set('Cookie', `cp_refresh_token=${token}`),
      ]);
      expect(logoutRes.status).toBe(200);
      expect(await storedHash(userId)).toBeNull();
      // Whichever finished first, a token issued by the refresh (if any) is dead
      const issued = refreshTokenFrom(refreshRes);
      if (issued) expect((await refreshWith(issued)).status).toBe(401);
    }
  });
});

describe('Atomic refresh-token rotation under concurrency', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lets exactly one of two simultaneous refreshes with the same token rotate it', async () => {
    const { userId, token: original } = await registerStudent('race.two@campus.edu');
    const gateSpy = gateRotationWrites(2);

    const results = await Promise.all([refreshWith(original), refreshWith(original)]);
    expect(gateSpy).toHaveBeenCalledTimes(2); // both requests validated the token before either write ran
    vi.restoreAllMocks();

    const winners = results.filter((r) => r.status === 200);
    const losers = results.filter((r) => r.status !== 200);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);

    // The loser follows the existing API contract and receives no cookie
    expect(losers[0].status).toBe(401);
    expect(losers[0].body).toMatchObject({ success: false, error: { code: 'INVALID_REFRESH_TOKEN' } });
    expect(refreshTokenFrom(losers[0])).toBeNull();

    // The loser did not overwrite (or revoke) the winner's token: the DB holds exactly the winner's hash
    const winnerToken = refreshTokenFrom(winners[0]);
    expect(winnerToken).toBeTruthy();
    expect(winnerToken).not.toBe(original);
    expect(await storedHash(userId)).toBe(sha256(winnerToken));

    // A lost race is not treated as theft
    expect(await ActivityLog.countDocuments({ action: 'REFRESH_TOKEN_REUSE_DETECTED', entityId: userId })).toBe(0);

    // The newly issued token works...
    const next = await refreshWith(winnerToken);
    expect(next.status).toBe(200);
    expect(next.body.data.accessToken).toBeTypeOf('string');

    // ...and the original token can no longer be used (reuse detection still revokes the session)
    const reuse = await refreshWith(original);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    expect(await storedHash(userId)).toBeNull();
    expect(await ActivityLog.countDocuments({ action: 'REFRESH_TOKEN_REUSE_DETECTED', entityId: userId })).toBe(1);
  });

  it('creates a single token chain when five requests race on one token', async () => {
    const { userId, token: original } = await registerStudent('race.five@campus.edu');
    gateRotationWrites(5);

    const results = await Promise.all(Array.from({ length: 5 }, () => refreshWith(original)));
    vi.restoreAllMocks();

    const winners = results.filter((r) => r.status === 200);
    expect(winners).toHaveLength(1);
    expect(results.filter((r) => r.status === 401)).toHaveLength(4);

    const winnerToken = refreshTokenFrom(winners[0]);
    expect(await storedHash(userId)).toBe(sha256(winnerToken));
    expect((await refreshWith(winnerToken)).status).toBe(200);
  });

  it('allows only one success for an unsynchronized burst of real HTTP requests', async () => {
    const { userId, token: original } = await registerStudent('race.burst@campus.edu');

    const results = await Promise.all(Array.from({ length: 5 }, () => refreshWith(original)));
    const winners = results.filter((r) => r.status === 200);
    expect(winners).toHaveLength(1);
    expect(results.filter((r) => r.status === 401).every((r) => r.body.error.code === 'INVALID_REFRESH_TOKEN')).toBe(true);

    // Whatever the interleaving, the stored hash is the winner's (or null if a straggler
    // arrived after rotation and triggered reuse detection) — never a loser's token.
    const loserTokens = results.filter((r) => r.status !== 200).map(refreshTokenFrom);
    expect(loserTokens.every((t) => t === null)).toBe(true);
    const hash = await storedHash(userId);
    expect([sha256(refreshTokenFrom(winners[0])), null]).toContain(hash);
  });
});

describe('Refresh-token validation is unchanged', () => {
  it('rejects a missing refresh token', async () => {
    const res = await request(app).post(REFRESH_URL);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_REQUIRED');
  });

  it('rejects a malformed token and a token signed with the wrong secret', async () => {
    const { userId } = await registerStudent('invalid.token@campus.edu');

    const garbage = await refreshWith('not-a-jwt');
    expect(garbage.status).toBe(401);
    expect(garbage.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    const forged = jwt.sign({ sub: userId, type: 'refresh', jti: crypto.randomUUID() }, 'attacker_secret_32_characters_long!!', { expiresIn: '7d' });
    const forgedRes = await refreshWith(forged);
    expect(forgedRes.status).toBe(401);
    expect(forgedRes.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('rejects an access token presented as a refresh token', async () => {
    const { userId } = await registerStudent('wrong.type@campus.edu');
    const wrongType = jwt.sign({ sub: userId, type: 'access' }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
    const res = await refreshWith(wrongType);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('rejects an expired refresh token', async () => {
    const { userId } = await registerStudent('expired.token@campus.edu');
    const expired = jwt.sign(
      { sub: userId, type: 'refresh', jti: crypto.randomUUID(), exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_REFRESH_SECRET
    );
    const res = await refreshWith(expired);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_EXPIRED');
  });

  it('keeps the HttpOnly cookie on a normal rotation', async () => {
    const { token } = await registerStudent('cookie.flags@campus.edu');
    const res = await refreshWith(token);
    expect(res.status).toBe(200);
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('cp_refresh_token='));
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Path=/api/v1/auth');
  });
});
