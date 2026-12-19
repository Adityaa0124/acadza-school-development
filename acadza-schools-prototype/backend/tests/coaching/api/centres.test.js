const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const clock = require('../../../coaching/utils/clock');
const f = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

describe('centres API', () => {
  test('owner creates a centre; the same name in another case is refused', async () => {
    const owner = await f.makeOwner();
    const first = await request(app).post('/api/v1/centres').set(authHeader(owner)).send({ name: 'Centre A' });
    expect(first.status).toBe(201);
    expect(first.body.data.centre.name).toBe('Centre A');
    const dup = await request(app).post('/api/v1/centres').set(authHeader(owner)).send({ name: 'centre a' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('CENTRE_EXISTS');
  });

  test('staff see only their own centre; staff cannot create; teacher is refused; no-centre staff get NO_CENTRE', async () => {
    const centreA = await f.makeCentre({ name: 'Centre A' });
    await f.makeCentre({ name: 'Centre B' });
    const staff = await f.makeStaff(centreA);
    const list = await request(app).get('/api/v1/centres').set(authHeader(staff));
    expect(list.status).toBe(200);
    expect(list.body.data.centres.map((c) => c._id)).toEqual([String(centreA._id)]);
    const create = await request(app).post('/api/v1/centres').set(authHeader(staff)).send({ name: 'Centre C' });
    expect(create.status).toBe(403);
    const teacher = await f.makeTeacher();
    expect((await request(app).get('/api/v1/centres').set(authHeader(teacher))).status).toBe(403);
    const orphan = await f.makeStaff(null);
    const none = await request(app).get('/api/v1/centres').set(authHeader(orphan));
    expect(none.status).toBe(403);
    expect(none.body.code).toBe('NO_CENTRE');
  });

  test('owner edits a centre; unknown id is 404; unknown key is 400', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre({ name: 'Centre A' });
    const ok = await request(app).patch(`/api/v1/centres/${centre._id}`).set(authHeader(owner)).send({ address: 'New road' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.centre.address).toBe('New road');
    const missing = await request(app).patch('/api/v1/centres/64b000000000000000000000').set(authHeader(owner)).send({ address: 'x' });
    expect(missing.status).toBe(404);
    const bad = await request(app).patch(`/api/v1/centres/${centre._id}`).set(authHeader(owner)).send({ foo: 1 });
    expect(bad.status).toBe(400);
  });
});
