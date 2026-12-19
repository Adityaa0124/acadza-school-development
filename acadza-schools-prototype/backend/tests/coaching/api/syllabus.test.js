const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { SyllabusEntry } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const get = (user, qs) => request(app).get(`/api/v1/syllabus${qs}`).set(authHeader(user));
const put = (user, body) => request(app).put('/api/v1/syllabus').set(authHeader(user)).send(body);

describe('PUT /syllabus', () => {
  test('teacher saves a week; weekEnd and updatedBy filled; no private data', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), weekStart: '2026-12-14', topics: 'Quadratic equations; sequences and series' });
    expect(r.status).toBe(200);
    expect(r.body.data.entry.weekEnd).toBe('2026-12-20');
    expect(r.body.data.entry.remarks).toBe('');
    expect(r.body.data.entry.updatedBy.name).toBe('A. Mehta');
    expectNoPrivateData(r.body);
  });

  test('saving again updates the same week (one document)', async () => {
    const w = await f.makeTeachingSetup();
    const batchId = String(w.JEE1._id);
    await put(w.tA, { batchId, weekStart: '2026-12-14', topics: 'Old topics' });
    const r = await put(w.tA, { batchId, weekStart: '2026-12-14', topics: 'New topics', remarks: 'Revise at home' });
    expect(r.status).toBe(200);
    expect(await SyllabusEntry.countDocuments({ batchId: w.JEE1._id })).toBe(1);
    const g = await get(w.tA, `?batchId=${batchId}`);
    expect(g.body.data.entries[0].topics).toBe('New topics');
    expect(g.body.data.entries[0].remarks).toBe('Revise at home');
  });

  test('week rules: not a Monday, future, and too old for teacher and staff', async () => {
    const w = await f.makeTeachingSetup();
    const batchId = String(w.JEE1._id);
    const topics = 'Algebra';
    expect((await put(w.tA, { batchId, weekStart: '2026-12-15', topics })).body.code).toBe('NOT_A_MONDAY');
    expect((await put(w.tA, { batchId, weekStart: '2026-12-21', topics })).body.code).toBe('DATE_IN_FUTURE');
    expect((await put(w.tA, { batchId, weekStart: '2026-12-07', topics })).status).toBe(200);
    expect((await put(w.tA, { batchId, weekStart: '2026-11-30', topics })).body.code).toBe('DATE_TOO_OLD');
    expect((await put(w.sA, { batchId, weekStart: '2026-11-30', topics })).body.code).toBe('DATE_TOO_OLD');
    expect((await put(w.owner, { batchId, weekStart: '2026-11-30', topics })).status).toBe(200);
  });

  test('topics and body validation', async () => {
    const w = await f.makeTeachingSetup();
    const batchId = String(w.JEE1._id);
    expect((await put(w.tA, { batchId, weekStart: '2026-12-14', topics: '   ' })).status).toBe(400);
    expect((await put(w.tA, { batchId, weekStart: '2026-12-14', topics: 'x'.repeat(1001) })).status).toBe(400);
    expect((await put(w.tA, { batchId, weekStart: '2026-12-14', topics: 'Algebra', centreId: String(w.A._id) })).status).toBe(400);
  });

  test('scope: other teacher and other centre get 404; own centre staff OK', async () => {
    const w = await f.makeTeachingSetup();
    const body = { batchId: String(w.JEE1._id), weekStart: '2026-12-14', topics: 'Algebra' };
    expect((await put(w.tB, body)).status).toBe(404);
    expect((await put(w.sB, body)).status).toBe(404);
    expect((await put(w.sA, body)).status).toBe(200);
    expect((await get(w.tB, `?batchId=${w.JEE1._id}`)).status).toBe(404);
  });
});

describe('GET /syllabus', () => {
  test('newest first with canEdit per week; from/to turned into Mondays', async () => {
    const w = await f.makeTeachingSetup();
    const batchId = String(w.JEE1._id);
    const base = { batchId: w.JEE1._id, centreId: w.A._id, academicYear: '2026-27', topics: 'T', updatedBy: w.tA._id };
    await SyllabusEntry.create([
      { ...base, weekStart: '2026-11-30' },
      { ...base, weekStart: '2026-12-07' },
      { ...base, weekStart: '2026-12-14' },
    ]);
    const r = await get(w.tA, `?batchId=${batchId}`);
    expect(r.status).toBe(200);
    expect(r.body.data.batch.name).toBe('JEE Batch 1');
    expect(r.body.data.thisWeek).toBe('2026-12-14');
    expect(r.body.data.entries.map((e) => e.weekStart)).toEqual(['2026-12-14', '2026-12-07', '2026-11-30']);
    expect(r.body.data.entries.map((e) => e.canEdit)).toEqual([true, true, false]);
    const owner = await get(w.owner, `?batchId=${batchId}`);
    expect(owner.body.data.entries.every((e) => e.canEdit)).toBe(true);
    const narrow = await get(w.tA, `?batchId=${batchId}&from=2026-12-09`);
    expect(narrow.body.data.entries.map((e) => e.weekStart)).toEqual(['2026-12-14', '2026-12-07']);
    expectNoPrivateData(r.body);
  });

  test('range over 92 days is 400', async () => {
    const w = await f.makeTeachingSetup();
    const r = await get(w.tA, `?batchId=${w.JEE1._id}&from=2026-01-01&to=2026-12-17`);
    expect(r.status).toBe(400);
  });
});

test('list accepts 92 inclusive dates and rejects 93', async () => {
 const w = await f.makeTeachingSetup();
 const base = `?batchId=${w.JEE1._id}&to=2026-12-17`;
 expect((await get(w.tA, `${base}&from=2026-09-17`)).status).toBe(200);
 const r = await get(w.tA, `${base}&from=2026-09-16`);
 expect(r.status).toBe(400); expect(r.body.code).toBe('VALIDATION_ERROR');
});
