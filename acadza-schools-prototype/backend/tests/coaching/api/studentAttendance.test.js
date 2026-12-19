const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const profile = (u, id, qs = '') => request(app).get(`/api/v1/students/${id}/attendance${qs}`).set(authHeader(u));

async function seed(w) {
  const b2 = await f.makeBatch(w.A, { name: 'JEE Batch 2' });
  await f.makeSession(w.JEE1, '2026-11-20', [[w.aarav, 'P']], w.tA);
  await f.makeSession(w.JEE1, '2026-12-14', [[w.aarav, 'P']], w.tA);
  await f.makeSession(w.JEE1, '2026-12-16', [[w.aarav, 'L']], w.tA);
  await f.makeSession(w.JEE1, '2026-12-17', [[w.aarav, 'A']], w.tA);
  await f.makeSession(b2, '2026-12-15', [[w.aarav, 'P']], w.tA); // before a batch change
}

describe('GET /students/:studentId/attendance', () => {
  test('staff sees summary and months for the current academic year, late counts as attended', async () => {
    const w = await f.makeTeachingSetup();
    await seed(w);
    const r = await profile(w.sA, w.aarav._id);
    expect(r.status).toBe(200);
    expect(r.body.data.academicYear).toBe('2026-27');
    expect(r.body.data.summary).toEqual({ sessions: 5, present: 3, absent: 1, late: 1, attended: 4, percent: 80 });
    expect(r.body.data.months).toEqual([
      { month: '2026-11', sessions: 1, attended: 1, percent: 100 },
      { month: '2026-12', sessions: 4, attended: 3, percent: 75 },
    ]);
  });

  test('another academic year has no sessions: percent null', async () => {
    const w = await f.makeTeachingSetup();
    await seed(w);
    const r = await profile(w.sA, w.aarav._id, '?academicYear=2025-26');
    expect(r.body.data.summary).toMatchObject({ sessions: 0, attended: 0, percent: null });
    expect(r.body.data.months).toEqual([]);
  });

  test('a student with no sessions has percent null', async () => {
    const w = await f.makeTeachingSetup();
    await seed(w);
    const r = await profile(w.sA, w.diya._id);
    expect(r.body.data.summary.percent).toBeNull();
  });

  test('scope and role: other centre staff 404, teacher 403, owner 200, bad academic year 400', async () => {
    const w = await f.makeTeachingSetup();
    await seed(w);
    expect((await profile(w.sB, w.aarav._id)).status).toBe(404);
    expect((await profile(w.tA, w.aarav._id)).status).toBe(403);
    expect((await profile(w.owner, w.aarav._id)).status).toBe(200);
    expect((await profile(w.sA, w.aarav._id, '?academicYear=2026')).status).toBe(400);
  });
});
