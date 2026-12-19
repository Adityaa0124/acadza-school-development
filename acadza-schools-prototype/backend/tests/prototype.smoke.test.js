/*
 * Smoke checks for the school prototype's own endpoints.
 * They start the real entry point (`node app.js`) on a free port against a throwaway
 * in-memory MongoDB, so they prove the school app behaves the same before and after the
 * Express 5 / Mongoose 9 upgrade and the coaching merge. They never touch a real database.
 */
const path = require('node:path');
const { spawn } = require('node:child_process');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let BASE; // a free port picked at start-up (never 3000/4000/5000)
const PHONE = '9000000001';
const PASSWORD = 'Secret@123';

let mongod;
let server;
let db;
let serverLog = '';

async function waitForHealth() {
  for (let i = 0; i < 150; i += 1) {
    try {
      const res = await request(BASE).get('/health');
      if (res.status === 200) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`school app did not start:\n${serverLog}`);
}

const login = (username, password = PASSWORD) => request(BASE).post('/user/login').send({ username, password });

beforeAll(async () => {
  const PORT = await new Promise((resolve) => {
    const probe = require('node:net').createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
  BASE = `http://127.0.0.1:${PORT}`;
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri('acadza-schools-smoke');
  server = spawn(process.execPath, ['app.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(PORT),
      MONGO_DEV_URI: uri,
      TOKEN_SECRET: 'smoke-token-secret',
      OTP_DEV_CODE: '123456',
    },
  });
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });
  await waitForHealth();
  // runtimeAdapters: Jest's VM breaks the driver's dynamic import('os') (see tests/coaching/helpers/db.js).
  db = mongoose.createConnection(uri, { runtimeAdapters: { os: require('node:os') } });
  if (db.readyState !== 1) await new Promise((resolve, reject) => { db.once('open', resolve); db.once('error', reject); });
}, 120000);

afterAll(async () => {
  if (server) server.kill();
  if (db) await db.close();
  if (mongod) await mongod.stop();
});

test('GET /health answers ok, unknown routes are a JSON 404', async () => {
  expect((await request(BASE).get('/health')).body).toEqual({ ok: true });
  const res = await request(BASE).get('/nope');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ message: 'Not found' });
});

test('signup: OTP, wrong code, right code, register, duplicate', async () => {
  let res = await request(BASE).post('/user/register').send({ name: 'Asha', phone: PHONE, password: PASSWORD });
  expect(res.status).toBe(401);
  expect(res.body.message).toBe('user not verified !');

  res = await request(BASE).post('/user/register/phoneotp').send({ phone: PHONE });
  expect(res.body).toEqual({ isSuccessful: true, message: 'OTP sent successfully!!' });

  res = await request(BASE).post('/user/register/phoneotp/verify').send({ phone: PHONE, otp: '000000' });
  expect(res.status).toBe(400);

  res = await request(BASE).post('/user/register/phoneotp/verify').send({ phone: PHONE, otp: '123456' });
  expect(res.body.isSuccessful).toBe(true);

  res = await request(BASE).post('/user/register').send({ name: 'Asha', email: 'Asha@Example.com', phone: PHONE, password: PASSWORD });
  expect(res.body.isSuccessful).toBe(true);
  expect(res.body.user.password).toBeUndefined();
  expect(res.body.user.role).toBe('student');
  expect(res.body.user.username).toBe('Acadza-User-1');

  const stored = await db.collection('users').findOne({ phone: PHONE });
  expect(stored.password).toMatch(/^\$2[aby]\$/);
  expect(await db.collection('logintracks').countDocuments()).toBe(1);

  res = await request(BASE).post('/user/register').send({ name: 'Asha', email: 'Asha@Example.com', phone: PHONE, password: PASSWORD });
  expect(res.body).toEqual({ isSuccessful: false, message: 'username already exists !', user: null });
});

test('login: unknown, wrong password, by phone, by username; details with the token', async () => {
  expect((await login('nobody')).body).toEqual({ isSuccessful: false, message: 'User not found', user: null });
  expect((await login(PHONE, 'wrong')).body.message).toBe('Incorrect password');

  let res = await login('Acadza-User-1');
  expect(res.body.isSuccessful).toBe(true);
  res = await login(PHONE);
  expect(res.body.message).toBe('Login success');
  expect(res.body.user.password).toBeUndefined();
  expect(Object.keys(res.body).sort()).toEqual(['isSuccessful', 'message', 'token', 'user']);
  const { token } = res.body;

  res = await request(BASE).post('/user/details').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  expect(res.body.phone).toBe(PHONE);
  expect(res.body.password).toBeUndefined();

  expect((await request(BASE).post('/user/details')).status).toBe(401);
});

test('admin routes need an admin token', async () => {
  const studentToken = (await login(PHONE)).body.token;
  expect((await request(BASE).get('/admin/stats')).status).toBe(401);
  expect((await request(BASE).get('/admin/stats').set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);
  expect((await request(BASE).get('/admin/stats').set('Authorization', 'Bearer not-a-jwt')).status).toBe(401);
});

test('admin stats and user directory', async () => {
  await db.collection('users').updateOne({ phone: PHONE }, { $set: { role: 'superadmin' } });
  const token = (await login(PHONE)).body.token;
  const auth = { Authorization: `Bearer ${token}` };

  let res = await request(BASE).get('/admin/stats').set(auth);
  expect(res.status).toBe(200);
  expect(res.body.stats).toMatchObject({ totalUsers: 1, totalStudents: 0, totalStaff: 1, totalVerified: 1 });
  expect(res.body.stats.recentUsers[0].password).toBeUndefined();

  res = await request(BASE).post('/admin/user/create').set(auth).send({ name: 'Ravi', email: 'ravi@example.com', password: 'x1', role: 'teacher' });
  expect(res.body.isSuccessful).toBe(true);

  res = await request(BASE).get('/admin/users?search=ravi').set(auth);
  expect(res.body).toMatchObject({ isSuccessful: true, total: 1, page: 1, pages: 1 });
  expect(res.body.users[0].role).toBe('teacher');
  const raviId = String(res.body.users[0]._id);

  res = await request(BASE).post('/admin/user/update-role').set(auth).send({ userId: raviId, role: 'staff' });
  expect(res.body.user.role).toBe('staff');

  res = await request(BASE).post('/admin/user/toggle-block').set(auth).send({ userId: raviId, isBlocked: true });
  expect(res.body.user.isBlocked).toBe(true);
});

test('admissions leads: create, list, read, stats', async () => {
  const token = (await login(PHONE)).body.token;
  const auth = { Authorization: `Bearer ${token}` };

  let res = await request(BASE).post('/admin/leads/create').set(auth).send({});
  expect(res.status).toBe(400);

  res = await request(BASE).post('/admin/leads/create').set(auth)
    .send({ student: 'Kiran', parent: 'Mala', phone: '98765-43210', grade: '9', source: 'Phone' });
  expect(res.status).toBe(201);
  expect(res.body.lead).toMatchObject({ leadId: 'AC-2027-001', phone: '9876543210', stage: 'ENQUIRY' });

  res = await request(BASE).post('/admin/leads/create').set(auth)
    .send({ leadId: 'AC-2027-001', student: 'Joy', parent: 'Rita', phone: '9876500000', grade: '10', routeToTest: true });
  expect(res.body.lead).toMatchObject({ leadId: 'AC-2027-002', stage: 'READY_FOR_CBT' });

  res = await request(BASE).get('/admin/leads').set(auth);
  expect(res.body.leads.map((l) => l.leadId)).toEqual(['AC-2027-002', 'AC-2027-001']);

  res = await request(BASE).get('/admin/leads?search=kiran').set(auth);
  expect(res.body.leads).toHaveLength(1);

  res = await request(BASE).get('/admin/leads/AC-2027-001').set(auth);
  expect(res.body.lead.student).toBe('Kiran');
  expect((await request(BASE).get('/admin/leads/AC-2027-999').set(auth)).status).toBe(404);

  res = await request(BASE).get('/admin/leads/stats').set(auth);
  expect(res.body.stats).toMatchObject({ total: 2, readyForTest: 1, converted: 0 });
});

/* ------------------------------------------------------------------ *
 * One app: the coaching module inside the same server.                *
 * ------------------------------------------------------------------ */
describe('coaching module mounted in the school app', () => {
  const bcrypt = require('bcryptjs');
  const jwt = require('jsonwebtoken');
  const { verifySchoolCollections } = require('../scripts/verify-school-collections');
  const COACH = '/coaching/api/v1';

  beforeAll(async () => {
    await db.collection('coaching_users').insertOne({
      name: 'Coach Owner', username: 'coachowner', phone: '9111111111', role: 'superadmin', orgType: 'coaching',
      password: await bcrypt.hash(PASSWORD, 4), tokenVersion: 0, isBlocked: false, centreId: null,
    });
  });

  test('coaching health, 404 and error shape are the coaching ones', async () => {
    let res = await request(BASE).get(`${COACH}/health`);
    expect(res.body).toEqual({ isSuccessful: true, data: { ok: true } });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    res = await request(BASE).get(`${COACH}/nope`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ isSuccessful: false, code: 'NOT_FOUND', message: 'Not found' });
    // the school 404 and school headers are untouched
    expect((await request(BASE).get('/coaching/other')).body).toEqual({ message: 'Not found' });
    expect((await request(BASE).get('/health')).headers['x-content-type-options']).toBeUndefined();
  });

  test('coaching indexes are built on start-up for coaching collections only', async () => {
    for (let i = 0; i < 50 && !(await db.collection('coaching_users').indexes()).some((x) => x.name !== '_id_'); i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect((await db.collection('coaching_users').indexes()).length).toBeGreaterThan(1);
  });

  test('school login token says orgType school and does not open coaching routes', async () => {
    const res = await login(PHONE);
    expect(res.body.orgType).toBeUndefined(); // school response shape unchanged
    expect(jwt.decode(res.body.token)).toMatchObject({ role: 'superadmin', orgType: 'school' });
    expect((await request(BASE).get(`${COACH}/auth/me`).set('Authorization', `Bearer ${res.body.token}`)).status).toBe(401);
  });

  test('a coaching person signs in through /user/login and gets a coaching token', async () => {
    let res = await login('CoachOwner');
    expect(res.body).toMatchObject({ isSuccessful: true, message: 'Login success', orgType: 'coaching' });
    expect(res.body.user).toMatchObject({ username: 'coachowner', role: 'superadmin', orgType: 'coaching' });
    expect(JSON.stringify(res.body.user)).not.toMatch(/password|tokenVersion/);
    expect(jwt.decode(res.body.token)).toMatchObject({ orgType: 'coaching', tv: 0 });
    const auth = { Authorization: `Bearer ${res.body.token}` };

    res = await request(BASE).get(`${COACH}/auth/me`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.user.username).toBe('coachowner');

    // school routes refuse the coaching token
    expect((await request(BASE).get('/admin/stats').set(auth)).status).toBe(401);
    expect((await request(BASE).get('/admin/leads').set(auth)).status).toBe(401);
    expect((await request(BASE).post('/user/details').set(auth)).status).toBe(401);

    // by phone too; a wrong password answers like an unknown school user
    expect((await login('9111111111')).body.orgType).toBe('coaching');
    expect((await login('coachowner', 'wrong')).body).toEqual({ isSuccessful: false, message: 'User not found', user: null });
  });

  test('coaching users never land in the school users list', async () => {
    const token = (await login(PHONE)).body.token;
    const res = await request(BASE).get('/admin/users?search=coach').set('Authorization', `Bearer ${token}`);
    expect(res.body.total).toBe(0);
  });

  test('school collections: no new indexes, no foreign fields', async () => {
    const result = await verifySchoolCollections(db.db);
    expect(result.problems).toEqual([]);
    expect(result.otherCollections).toEqual([]);
    expect(result.report.users.fields).not.toContain('orgType');
  });
});

test('PRODUCT=school serves no coaching routes and no coaching login', async () => {
  const PORT = await new Promise((resolve) => {
    const probe = require('node:net').createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
  const base = `http://127.0.0.1:${PORT}`;
  const child = spawn(process.execPath, ['app.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'test', PORT: String(PORT), MONGO_DEV_URI: mongod.getUri('acadza-schools-smoke'), TOKEN_SECRET: 'smoke-token-secret', PRODUCT: 'school' },
  });
  try {
    for (let i = 0; i < 150; i += 1) {
      try { if ((await request(base).get('/health')).status === 200) break; } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    expect((await request(base).get('/coaching/api/v1/health')).body).toEqual({ message: 'Not found' });
    expect((await request(base).post('/user/login').send({ username: 'coachowner', password: PASSWORD })).body.message).toBe('User not found');
    expect((await request(base).post('/user/login').send({ username: PHONE, password: PASSWORD })).body.isSuccessful).toBe(true);
  } finally { child.kill(); }
}, 60000);

// Last on purpose: it uses up this IP's failed-sign-in allowance for the whole file.
test('the coaching sign-in fallback stops after 20 failed attempts', async () => {
  let last;
  for (let i = 0; i < 22; i += 1) last = await login(`nobody-${i}`);
  expect(last.body.message).toBe('Too many sign-in attempts. Try again in 15 minutes.');
  expect((await login(PHONE)).body.isSuccessful).toBe(true);
});
