const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const clock = require('../../../coaching/utils/clock');
const f = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { User, Batch } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const NO_SECRETS = /password|tokenVersion|\$2[aby]\$/;
const login = (username, password) => request(app).post('/api/v1/auth/login').send({ username, password });
const me = (headers) => request(app).get('/api/v1/auth/me').set(headers);

describe('users API (owner only)', () => {
  test('only the owner can manage users', async () => {
    const centre = await f.makeCentre();
    const staff = await f.makeStaff(centre);
    const teacher = await f.makeTeacher();
    expect((await request(app).get('/api/v1/users')).status).toBe(401);
    const s = await request(app).get('/api/v1/users').set(authHeader(staff));
    expect(s.status).toBe(403);
    expect(s.body.code).toBe('FORBIDDEN');
    expect((await request(app).get('/api/v1/users').set(authHeader(teacher))).status).toBe(403);
  });

  test('owner creates a staff login that can sign in', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const res = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'Priya', username: 'Priya.A', password: 'Welcome@123', role: 'staff', centreId: String(centre._id) });
    expect(res.status).toBe(201);
    expect(res.body.data.user.username).toBe('priya.a');
    expect(JSON.stringify(res.body)).not.toMatch(NO_SECRETS);
    expect((await login('priya.a', 'Welcome@123')).status).toBe(200);
  });

  test('cannot create an owner or reserved role', async () => {
    const owner = await f.makeOwner();
    const base = { name: 'X', username: 'xyz', password: 'Welcome@123' };
    const sup = await request(app).post('/api/v1/users').set(authHeader(owner)).send({ ...base, role: 'superadmin' });
    expect(sup.status).toBe(400);
    const parent = await request(app).post('/api/v1/users').set(authHeader(owner)).send({ ...base, role: 'parent' });
    expect(parent.status).toBe(400);
  });

  test('mass assignment is blocked', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const staff = await f.makeStaff(centre, { username: 'mass.staff' });
    const created = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'X', username: 'mass2', password: 'Welcome@123', role: 'teacher', tokenVersion: 5 });
    expect(created.status).toBe(400);
    const roleChange = await request(app).patch(`/api/v1/users/${staff._id}`).set(authHeader(owner)).send({ role: 'superadmin' });
    expect(roleChange.status).toBe(400);
    const pwChange = await request(app).patch(`/api/v1/users/${staff._id}`).set(authHeader(owner)).send({ password: 'x' });
    expect(pwChange.status).toBe(400);
  });

  test('staff needs an existing centre', async () => {
    const owner = await f.makeOwner();
    const noCentre = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'X', username: 'nocentre', password: 'Welcome@123', role: 'staff' });
    expect(noCentre.status).toBe(400);
    const missing = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'X', username: 'nocentre2', password: 'Welcome@123', role: 'staff', centreId: '64b000000000000000000009' });
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('NOT_FOUND');
  });

  test('teacher may have no centre', async () => {
    const owner = await f.makeOwner();
    const res = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'A. Mehta', username: 'mehta', password: 'Welcome@123', role: 'teacher' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.centreId).toBeNull();
  });

  test('duplicate username and phone are rejected', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'A', username: 'dupe', password: 'Welcome@123', role: 'staff', centreId: String(centre._id), phone: '98765 41023' });
    const dupName = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'B', username: 'DUPE', password: 'Welcome@123', role: 'teacher' });
    expect(dupName.status).toBe(409);
    expect(dupName.body.code).toBe('USERNAME_TAKEN');
    const dupPhone = await request(app).post('/api/v1/users').set(authHeader(owner))
      .send({ name: 'C', username: 'other', password: 'Welcome@123', role: 'teacher', phone: '9876541023' });
    expect(dupPhone.status).toBe(409);
    expect(dupPhone.body.code).toBe('PHONE_TAKEN');
  });

  test('a username may not be another user\'s phone, and a phone may not be another user\'s username', async () => {
    const owner = await f.makeOwner();
    const create = (body) => request(app).post('/api/v1/users').set(authHeader(owner)).send({ name: 'X', password: 'Welcome@123', role: 'teacher', ...body });
    await create({ username: 'phoneowner', phone: '9876500011' }).expect(201);
    const asName = await create({ username: '0-9876500011' });
    expect(asName.status).toBe(409);
    expect(asName.body.code).toBe('USERNAME_TAKEN');
    await create({ username: '98765.00022' }).expect(201);
    const asPhone = await create({ username: 'someone', phone: '+91 98765 00022' });
    expect(asPhone.status).toBe(409);
    expect(asPhone.body.code).toBe('PHONE_TAKEN');
    const plain = (await create({ username: 'plain' }).expect(201)).body.data.user;
    const patched = await request(app).patch(`/api/v1/users/${plain._id}`).set(authHeader(owner)).send({ phone: '9876500022' });
    expect(patched.status).toBe(409);
    expect(patched.body.code).toBe('PHONE_TAKEN');
  });

  test('login with a string that is one user\'s username picks that user', async () => {
    await User.collection.insertOne({ name: 'Legacy', username: 'legacy', role: 'teacher', phone: '9876500033', password: 'x', isBlocked: false, tokenVersion: 0 });
    await f.makeTeacher({ username: '9876500033', password: 'Name@12345' });
    expect((await login('9876500033', 'Name@12345')).status).toBe(200);
  });

  test('blocking ends the session and login', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const staff = await f.makeStaff(centre, { username: 'blockme' });
    const headers = authHeader(staff);
    const res = await request(app).patch(`/api/v1/users/${staff._id}`).set(authHeader(owner)).send({ isBlocked: true });
    expect(res.status).toBe(200);
    expect((await me(headers)).status).toBe(401);
    const blockedLogin = await login('blockme', f.DEFAULT_PASSWORD);
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.code).toBe('ACCOUNT_BLOCKED');
  });

  test('blocking a teacher of an active batch is 409 and changes nothing', async () => {
    const owner = await f.makeOwner();
    const teacher = await f.makeTeacher();
    await f.makeBatch(await f.makeCentre(), { name: 'JEE Batch 1', coachingTeacherId: teacher._id });
    const res = await request(app).patch(`/api/v1/users/${teacher._id}`).set(authHeader(owner)).send({ isBlocked: true });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('TEACHER_HAS_BATCHES');
    expect(res.body.message).toBe('Move JEE Batch 1 to another teacher first');
    expect((await User.findById(teacher._id)).isBlocked).toBe(false);
    await Batch.updateMany({}, { isActive: false });
    expect((await request(app).patch(`/api/v1/users/${teacher._id}`).set(authHeader(owner)).send({ isBlocked: true })).status).toBe(200);
  });

  test('moving a staff member to another centre ends old sessions', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const other = await f.makeCentre();
    const staff = await f.makeStaff(centre);
    const headers = authHeader(staff);
    const res = await request(app).patch(`/api/v1/users/${staff._id}`).set(authHeader(owner)).send({ centreId: String(other._id) });
    expect(res.status).toBe(200);
    expect((await me(headers)).status).toBe(401);
  });

  test('owner cannot block or move self, or touch another owner', async () => {
    const owner = await f.makeOwner();
    const otherOwner = await f.makeOwner();
    const self = await request(app).patch(`/api/v1/users/${owner._id}`).set(authHeader(owner)).send({ isBlocked: true });
    expect(self.status).toBe(422);
    expect(self.body.code).toBe('CANNOT_CHANGE_SELF');
    const name = await request(app).patch(`/api/v1/users/${owner._id}`).set(authHeader(owner)).send({ name: 'New' });
    expect(name.status).toBe(200);
    const patchOther = await request(app).patch(`/api/v1/users/${otherOwner._id}`).set(authHeader(owner)).send({ isBlocked: true });
    expect(patchOther.status).toBe(422);
    expect(patchOther.body.code).toBe('OWNER_ACCOUNT_LOCKED');
    const resetOther = await request(app).post(`/api/v1/users/${otherOwner._id}/reset-password`).set(authHeader(owner)).send({ newPassword: 'Another@123' });
    expect(resetOther.status).toBe(422);
    expect(resetOther.body.code).toBe('OWNER_ACCOUNT_LOCKED');
    const resetSelf = await request(app).post(`/api/v1/users/${owner._id}/reset-password`).set(authHeader(owner)).send({ newPassword: 'Another@123' });
    expect(resetSelf.status).toBe(422);
    expect(resetSelf.body.code).toBe('CANNOT_CHANGE_SELF');
  });

  test('reset password ends old sessions and sets the new password', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const staff = await f.makeStaff(centre, { username: 'resetme' });
    const headers = authHeader(staff);
    const res = await request(app).post(`/api/v1/users/${staff._id}/reset-password`).set(authHeader(owner)).send({ newPassword: 'Another@123' });
    expect(res.status).toBe(200);
    expect((await me(headers)).status).toBe(401);
    expect((await login('resetme', 'Another@123')).status).toBe(200);
  });

  test('list filters by role and hides secrets', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    await f.makeStaff(centre);
    await f.makeStaff(centre);
    await f.makeTeacher();
    const teachers = await request(app).get('/api/v1/users?role=teacher').set(authHeader(owner));
    expect(teachers.status).toBe(200);
    expect(teachers.body.data.users).toHaveLength(1);
    const all = await request(app).get('/api/v1/users').set(authHeader(owner));
    expect(JSON.stringify(all.body)).not.toMatch(NO_SECRETS);
    expect(await User.countDocuments({})).toBe(4);
  });

  test('bad id is 400', async () => {
    const owner = await f.makeOwner();
    const res = await request(app).patch('/api/v1/users/not-an-id').set(authHeader(owner)).send({ name: 'X' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});
