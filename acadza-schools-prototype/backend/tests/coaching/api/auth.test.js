const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const express = require('express');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const clock = require('../../../coaching/utils/clock');
const f = require('../helpers/factories');
const { authHeader, tokenFor } = require('../helpers/auth');
const { User, LoginTrack } = require('../../../coaching/models');
const { requireAuth, requireRole } = require('../../../coaching/middlewares/auth');
const { errorHandler } = require('../../../coaching/middlewares/errorHandler');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const login = (body) => request(app).post('/api/v1/auth/login').send(body);

describe('POST /auth/login', () => {
  test('login by username (any case) returns a token and no password', async () => {
    const owner = await f.makeOwner({ username: 'owner' });
    const res = await login({ username: 'OWNER', password: 'Password@123' });
    expect(res.status).toBe(200);
    expect(typeof res.body.data.token).toBe('string');
    expect(jwt.decode(res.body.data.token).orgType).toBe('coaching');
    expect(res.body.data.user.role).toBe('superadmin');
    expect(JSON.stringify(res.body)).not.toMatch(/password|tokenVersion|\$2[aby]\$/);
    expect(await LoginTrack.countDocuments({ user: owner._id })).toBe(1);
    expect((await User.findById(owner._id)).lastActive).toBeInstanceOf(Date);
  });

  test('login by phone', async () => {
    const centre = await f.makeCentre();
    await f.makeStaff(centre, { phone: '9876541023' });
    const res = await login({ username: '+91 98765 41023', password: 'Password@123' });
    expect(res.status).toBe(200);
  });

  test('wrong password and unknown user look the same', async () => {
    await f.makeOwner({ username: 'owner' });
    const wrong = await login({ username: 'owner', password: 'Wrong@12345' });
    const unknown = await login({ username: 'nobody', password: 'Password@123' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  test('blocked account', async () => {
    const centre = await f.makeCentre();
    await f.makeStaff(centre, { username: 'blockedone', isBlocked: true });
    const good = await login({ username: 'blockedone', password: 'Password@123' });
    expect(good.status).toBe(403);
    expect(good.body.code).toBe('ACCOUNT_BLOCKED');
    const bad = await login({ username: 'blockedone', password: 'Wrong@12345' });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('INVALID_CREDENTIALS');
  });

  test('operator injection is rejected', async () => {
    await f.makeOwner({ username: 'owner' });
    const res = await login({ username: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('unknown fields are rejected', async () => {
    const res = await login({ username: 'x', password: 'Password@123', role: 'superadmin' });
    expect(res.status).toBe(400);
  });

  test('password over 72 bytes is rejected', async () => {
    const res = await login({ username: 'x', password: 'é'.repeat(37) });
    expect(res.status).toBe(400);
  });

  test('no self-registration route exists', async () => {
    const a = await request(app).post('/api/v1/auth/register').send({});
    const b = await request(app).post('/api/v1/users/register').send({});
    expect([404, 401]).toContain(a.status);
    expect([404, 401]).toContain(b.status);
  });
});

describe('GET /auth/me', () => {
  test('needs a valid token', async () => {
    const owner = await f.makeOwner();
    const none = await request(app).get('/api/v1/auth/me');
    expect(none.status).toBe(401);
    expect(none.body.code).toBe('UNAUTHENTICATED');

    const garbage = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer garbage');
    expect(garbage.status).toBe(401);

    const other = jwt.sign({ sub: String(owner._id), tv: 0, orgType: 'coaching' }, 'another-secret-that-is-long-enough-999999');
    const wrongSecret = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${other}`);
    expect(wrongSecret.status).toBe(401);

    const none_alg = jwt.sign({ sub: String(owner._id), tv: 0, orgType: 'coaching' }, null, { algorithm: 'none' });
    const noneRes = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${none_alg}`);
    expect(noneRes.status).toBe(401);

    const expired = jwt.sign({ sub: String(owner._id), tv: 0, orgType: 'coaching', exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET);
    const expRes = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(expRes.status).toBe(401);

    // Same secret, but not a coaching token: no orgType, a school orgType, or a school-shaped token.
    for (const payload of [{ sub: String(owner._id), tv: 0 }, { sub: String(owner._id), tv: 0, orgType: 'school' }, { id: String(owner._id), role: 'superadmin', orgType: 'school' }]) {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${jwt.sign(payload, process.env.JWT_SECRET)}`);
      expect(res.status).toBe(401);
    }
  });

  test('returns the user without secrets', async () => {
    const owner = await f.makeOwner();
    const res = await request(app).get('/api/v1/auth/me').set(authHeader(owner));
    expect(res.status).toBe(200);
    expect(res.body.data.user._id).toBe(String(owner._id));
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.user).not.toHaveProperty('tokenVersion');
  });

  test('token dies when the user is blocked, deleted, or tokenVersion changes', async () => {
    const blocked = await f.makeOwner({ username: 'blk' });
    const bumped = await f.makeOwner({ username: 'bmp' });
    const deleted = await f.makeOwner({ username: 'del' });
    await User.updateOne({ _id: blocked._id }, { isBlocked: true });
    await User.updateOne({ _id: bumped._id }, { $inc: { tokenVersion: 1 } });
    await User.deleteOne({ _id: deleted._id });
    for (const u of [blocked, bumped, deleted]) {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${tokenFor(u)}`);
      expect(res.status).toBe(401);
    }
  });

  test('role comes from the database, not the token', async () => {
    const centre = await f.makeCentre();
    const staff = await f.makeStaff(centre);
    const owner = await f.makeOwner();
    const mini = express();
    mini.get('/x', requireAuth, requireRole('superadmin'), (req, res) => res.json({ ok: true }));
    mini.use(errorHandler);

    const forged = jwt.sign({ sub: String(staff._id), tv: 0, orgType: 'coaching', role: 'superadmin' }, process.env.JWT_SECRET);
    const denied = await request(mini).get('/x').set('Authorization', `Bearer ${forged}`);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('FORBIDDEN');

    const allowed = await request(mini).get('/x').set(authHeader(owner));
    expect(allowed.status).toBe(200);
  });
});

describe('POST /auth/change-password', () => {
  test('wrong current password is rejected, correct one rotates the token', async () => {
    const owner = await f.makeOwner({ username: 'owner' });
    const oldToken = tokenFor(owner);
    const oldAuth = { Authorization: `Bearer ${oldToken}` };

    const wrong = await request(app).post('/api/v1/auth/change-password').set(oldAuth)
      .send({ currentPassword: 'Wrong@12345', newPassword: 'NewPass@1234' });
    expect(wrong.status).toBe(422);
    expect(wrong.body.code).toBe('WRONG_PASSWORD');

    const ok = await request(app).post('/api/v1/auth/change-password').set(oldAuth)
      .send({ currentPassword: 'Password@123', newPassword: 'NewPass@1234' });
    expect(ok.status).toBe(200);
    const newToken = ok.body.data.token;
    expect(typeof newToken).toBe('string');

    const oldMe = await request(app).get('/api/v1/auth/me').set(oldAuth);
    expect(oldMe.status).toBe(401);
    const newMe = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${newToken}`);
    expect(newMe.status).toBe(200);

    expect((await login({ username: 'owner', password: 'NewPass@1234' })).status).toBe(200);
    expect((await login({ username: 'owner', password: 'Password@123' })).status).toBe(401);
  });
});

describe('change-password hardening', () => {
  const changePw = (appToUse, auth, currentPassword) => request(appToUse).post('/api/v1/auth/change-password').set(auth)
    .send({ currentPassword, newPassword: 'NewPass@1234' });

  test('a change that lost a race to another change is rejected and leaves the password alone', async () => {
    const owner = await f.makeOwner({ username: 'racer' });
    const realHash = bcrypt.hash.bind(bcrypt);
    jest.spyOn(bcrypt, 'hash').mockImplementationOnce(async (...args) => {
      await User.updateOne({ _id: owner._id }, { $inc: { tokenVersion: 1 } }); // the other change lands first
      return realHash(...args);
    });
    const res = await changePw(app, authHeader(owner), 'Password@123');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PASSWORD_CHANGED_CONCURRENTLY');
    expect((await login({ username: 'racer', password: 'Password@123' })).status).toBe(200);
  });

  test('a current password over 72 bytes is rejected', async () => {
    const owner = await f.makeOwner();
    const res = await changePw(app, authHeader(owner), 'é'.repeat(37));
    expect(res.status).toBe(400);
  });

  test('repeated wrong current passwords are limited per account', async () => {
    const fresh = createApp();
    const owner = await f.makeOwner({ username: 'limited' });
    for (let i = 0; i < 20; i += 1) {
      expect((await changePw(fresh, authHeader(owner), 'Wrong@12345')).status).toBe(422);
    }
    const limited = await changePw(fresh, authHeader(owner), 'Wrong@12345');
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('TOO_MANY_ATTEMPTS');
  });

  test('repeated wrong current passwords are limited per IP across accounts', async () => {
    const fresh = createApp();
    for (let i = 0; i < 20; i += 1) {
      const user = await f.makeOwner({ username: `spread${i}` });
      expect((await changePw(fresh, authHeader(user), 'Wrong@12345')).status).toBe(422);
    }
    const next = await f.makeOwner({ username: 'spreadlast' });
    expect((await changePw(fresh, authHeader(next), 'Wrong@12345')).status).toBe(429);
  });
});

describe('dummy hash for unknown users', () => {
  test('is built once with the configured bcrypt cost', () => {
    const saved = process.env.BCRYPT_ROUNDS;
    process.env.BCRYPT_ROUNDS = '7';
    try {
      jest.isolateModules(() => {
        const isolatedBcrypt = require('bcryptjs');
        const spy = jest.spyOn(isolatedBcrypt, 'hashSync');
        require('../../../coaching/services/authService');
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy.mock.calls[0][1]).toBe(7);
      });
    } finally {
      process.env.BCRYPT_ROUNDS = saved;
    }
  });
});

describe('login rate limit', () => {
  test('21st failed attempt in 15 minutes is blocked', async () => {
    const fresh = createApp();
    await f.makeOwner({ username: 'owner' });
    for (let i = 0; i < 20; i += 1) {
      const res = await request(fresh).post('/api/v1/auth/login').send({ username: 'owner', password: 'Wrong@12345' });
      expect(res.status).toBe(401);
    }
    const limited = await request(fresh).post('/api/v1/auth/login').send({ username: 'owner', password: 'Wrong@12345' });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('TOO_MANY_ATTEMPTS');
  });
});
