const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeOwner, makeBatch } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Target } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const URL = '/api/v1/targets';

async function setup() {
  const a = await makeCentre({ name: 'Centre A' });
  const b = await makeCentre({ name: 'Centre B' });
  const jee1 = await makeBatch(a, { name: 'JEE Batch 1', course: 'JEE' });
  const neet1 = await makeBatch(a, { name: 'NEET Batch 1', course: 'NEET', grade: '12' });
  const jee2 = await makeBatch(b, { name: 'JEE Batch 2', course: 'JEE' });
  const owner = await makeOwner();
  const staff = await makeStaff(a, { name: 'Staff A' });
  return { a, b, jee1, neet1, jee2, owner, staff };
}

const putBody = (items, month = '2026-12') => ({ month, targets: items });

test('staff gets 403 on GET and PUT', async () => {
  const { staff, jee1 } = await setup();
  expect((await request(app).get(`${URL}?month=2026-12`).set(authHeader(staff))).status).toBe(403);
  expect((await request(app).put(URL).set(authHeader(staff)).send(putBody([{ batchId: String(jee1._id), target: 8 }]))).status).toBe(403);
});

test('owner sets targets; centre and total are sums; a batch with no target shows null', async () => {
  const { owner, jee1, neet1, jee2, a } = await setup();
  const put = await request(app).put(URL).set(authHeader(owner)).send(putBody([
    { batchId: String(jee1._id), target: 8 },
    { batchId: String(neet1._id), target: 9 },
    { batchId: String(jee2._id), target: 5 },
  ]));
  expect(put.status).toBe(200);
  expect(put.body.data.total).toBe(22);
  const centreA = put.body.data.centres.find((c) => c.centreId === String(a._id));
  expect(centreA.target).toBe(17);
  expect(centreA.name).toBe('Centre A');

  const cleared = await request(app).put(URL).set(authHeader(owner)).send(putBody([{ batchId: String(neet1._id), target: null }]));
  expect(cleared.status).toBe(200);
  expect(cleared.body.data.centres.find((c) => c.centreId === String(a._id)).target).toBe(8);
  expect(await Target.countDocuments({ month: '2026-12' })).toBe(2);

  const nextMonth = await request(app).get(`${URL}?month=2027-01`).set(authHeader(owner));
  expect(nextMonth.status).toBe(200);
  expect(nextMonth.body.data.total).toBeNull();
  const row = nextMonth.body.data.centres[0].batches[0];
  expect(row.target).toBeNull();
});

test('bad input: fractional target, bad month, missing month', async () => {
  const { owner, jee1 } = await setup();
  const id = String(jee1._id);
  expect((await request(app).put(URL).set(authHeader(owner)).send(putBody([{ batchId: id, target: 1.5 }]))).status).toBe(400);
  expect((await request(app).get(`${URL}?month=2026-13`).set(authHeader(owner))).status).toBe(400);
  expect((await request(app).get(URL).set(authHeader(owner))).status).toBe(400);
});

test('unknown batch id gives 404 and writes nothing', async () => {
  const { owner, jee1 } = await setup();
  const res = await request(app).put(URL).set(authHeader(owner)).send(putBody([
    { batchId: String(jee1._id), target: 8 },
    { batchId: '64b000000000000000000000', target: 3 },
  ]));
  expect(res.status).toBe(404);
  expect(await Target.countDocuments()).toBe(0);
});
