const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, closeTestDb } = require('../helpers/db');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
afterAll(async () => { await closeTestDb(); });

test('GET /api/v1/health answers ok', async () => {
  const res = await request(app).get('/api/v1/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ isSuccessful: true, data: { ok: true } });
  expect(res.headers['x-content-type-options']).toBe('nosniff'); // helmet is on
  expect(res.headers['x-powered-by']).toBeUndefined();
});

test('unknown route is a JSON 404', async () => {
  const res = await request(app).get('/api/v1/nope');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ isSuccessful: false, code: 'NOT_FOUND', message: 'Not found' });
});

test('malformed JSON is a 400, not a 500', async () => {
  const res = await request(app).post('/api/v1/health').set('Content-Type', 'application/json').send('{"a":');
  expect(res.status).toBe(400);
  expect(res.body.code).toBe('INVALID_JSON');
});

test('the test database supports transactions (replica set)', async () => {
  const col = mongoose.connection.collection('tx_probe');
  await col.insertOne({ seed: true }); // create collection outside the transaction
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => { await col.insertOne({ a: 1 }, { session }); });
  } finally { await session.endSession(); }
  expect(await col.countDocuments({ a: 1 })).toBe(1);
});

test('TRUST_PROXY=1 trusts one proxy hop, and the default trusts none', () => {
  expect(createApp().get('trust proxy')).toBe(false);
  process.env.TRUST_PROXY = '1';
  try { expect(createApp().get('trust proxy')).toBe(1); } finally { delete process.env.TRUST_PROXY; }
});
