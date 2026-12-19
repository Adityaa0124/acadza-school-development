const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { Batch } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const list = (user, qs = '') => request(app).get(`/api/v1/teaching/batches${qs}`).set(authHeader(user));
const one = (user, id, qs = '') => request(app).get(`/api/v1/teaching/batches/${id}${qs}`).set(authHeader(user));
const names = (rows) => rows.map((s) => s.name);

describe('GET /teaching/batches', () => {
  test('teacher sees only own batch with today view; no fee data', async () => {
    const w = await f.makeTeachingSetup();
    const r = await list(w.tA);
    expect(r.status).toBe(200);
    expect(r.body.data.today).toBe('2026-12-17');
    expect(r.body.data.weekday).toBe('Thu');
    expect(r.body.data.batches).toHaveLength(1);
    const b = r.body.data.batches[0];
    expect(b.name).toBe('JEE Batch 1');
    expect(b.studentCount).toBe(4);
    expect(b.classToday).toBe(true);
    expect(b.teacher.name).toBe('A. Mehta');
    expect(b.attendanceTakenToday).toBe(false);
    expectNoPrivateData(r.body);
    expect(JSON.stringify(r.body)).not.toContain('standardFee');
  });

  test('scope: teacher, staff and owner see the right batches; owner centreId filter honoured only for owner', async () => {
    const w = await f.makeTeachingSetup();
    expect(names((await list(w.tB)).body.data.batches)).toEqual(['NEET Batch 1']);
    expect(names((await list(w.sA)).body.data.batches)).toEqual(['JEE Batch 1']);
    expect(names((await list(w.owner)).body.data.batches).sort()).toEqual(['JEE Batch 1', 'NEET Batch 1']);
    expect(names((await list(w.owner, `?centreId=${w.B._id}`)).body.data.batches)).toEqual(['NEET Batch 1']);
    expect(names((await list(w.sA, `?centreId=${w.B._id}`)).body.data.batches)).toEqual(['JEE Batch 1']);
  });

  test('teacher with no batches gets an empty list', async () => {
    await f.makeTeachingSetup();
    const lonely = await f.makeTeacher({ name: 'No Batch' });
    const r = await list(lonely);
    expect(r.status).toBe(200);
    expect(r.body.data.batches).toEqual([]);
    expect(r.body.data.truncated).toBe(false);
  });

  test('returns the first 100 sorted batches and reports whether more are in scope', async () => {
    const w = await f.makeTeachingSetup();
    for (let i = 0; i < 99; i += 1) {
      await f.makeBatch(w.A, { name: `Batch ${String(i).padStart(3, '0')}`, coachingTeacherId: w.tA._id });
    }
    const full = await list(w.tA);
    expect(full.body.data.batches).toHaveLength(100);
    expect(full.body.data.truncated).toBe(false);
    await f.makeBatch(w.A, { name: 'ZZZ Batch', coachingTeacherId: w.tA._id });
    const truncated = await list(w.tA);
    expect(truncated.body.data.batches).toHaveLength(100);
    expect(truncated.body.data.truncated).toBe(true);
    expect(truncated.body.data.batches.map((batch) => batch.name)).toEqual(full.body.data.batches.map((batch) => batch.name));
  });

  test('attendanceTakenToday becomes true after a session today', async () => {
    const w = await f.makeTeachingSetup();
    await f.makeSession(w.JEE1, '2026-12-17', [[w.aarav, 'P']], w.tA);
    const r = await list(w.tA);
    expect(r.body.data.batches[0].attendanceTakenToday).toBe(true);
  });
});

describe('GET /teaching/batches/:batchId', () => {
  test('teacher gets roster with only _id, name, regNo; canEdit and week', async () => {
    const w = await f.makeTeachingSetup();
    const r = await one(w.tA, w.JEE1._id);
    expect(r.status).toBe(200);
    expect(names(r.body.data.students)).toEqual(['Aarav Sharma', 'Diya Verma', 'Ishaan Gupta', 'Kabir Singh']);
    r.body.data.students.forEach((s) => expect(Object.keys(s).sort()).toEqual(['_id', 'name', 'regNo']));
    expect(r.body.data.canEdit).toBe(true);
    expect(r.body.data.week.start).toBe('2026-12-14');
    expectNoPrivateData(r.body);
  });

  test('date filter: roster uses admittedAt <= date; old date canEdit false for teacher, true for owner', async () => {
    const w = await f.makeTeachingSetup();
    const r15 = await one(w.tA, w.JEE1._id, '?date=2026-12-15');
    expect(names(r15.body.data.students)).not.toContain('Ishaan Gupta');
    const old = await one(w.tA, w.JEE1._id, '?date=2026-12-09');
    expect(old.body.data.canEdit).toBe(false);
    const ownerOld = await one(w.owner, w.JEE1._id, '?date=2026-12-09');
    expect(ownerOld.body.data.canEdit).toBe(true);
  });

  test('future date is 422; impossible date is 400', async () => {
    const w = await f.makeTeachingSetup();
    const future = await one(w.tA, w.JEE1._id, '?date=2026-12-18');
    expect(future.status).toBe(422);
    expect(future.body.code).toBe('DATE_IN_FUTURE');
    const bad = await one(w.tA, w.JEE1._id, '?date=2026-02-30');
    expect(bad.status).toBe(400);
  });

  test('batch outside scope is 404 for other teacher and other-centre staff; owner and own-centre staff see NEET only via their scope', async () => {
    const w = await f.makeTeachingSetup();
    const id = w.NEET1._id;
    expect((await one(w.tA, id)).status).toBe(404);
    expect((await one(w.sA, id)).status).toBe(404);
    expect((await one(w.sB, id)).status).toBe(200);
    expect((await one(w.owner, id)).status).toBe(200);
    expect((await one(w.owner, new mongoose.Types.ObjectId())).status).toBe(404);
    expect((await one(w.owner, 'abc')).status).toBe(400);
  });

  test('attendance counts and syllabus for the week of the date', async () => {
    const w = await f.makeTeachingSetup();
    await f.makeSession(w.JEE1, '2026-12-17', [[w.aarav, 'P'], [w.diya, 'A'], [w.kabir, 'L']], w.tA);
    await f.makeSyllabus(w.JEE1, '2026-12-14', 'Quadratic equations', w.tA);
    const r = await one(w.tA, w.JEE1._id);
    expect(r.body.data.attendance).toEqual({ taken: true, present: 1, absent: 1, late: 1 });
    expect(r.body.data.week.syllabusEntered).toBe(true);
  });

  test('recentTests: 5 latest by date, no marks', async () => {
    const w = await f.makeTeachingSetup();
    for (let d = 1; d <= 6; d += 1) {
      await f.makeTest(w.JEE1, w.tA, { name: `Test ${d}`, date: `2026-12-0${d}`, marks: [[w.aarav, 50]] });
    }
    const r = await one(w.tA, w.JEE1._id);
    expect(r.body.data.recentTests).toHaveLength(5);
    expect(r.body.data.recentTests[0].date).toBe('2026-12-06');
    r.body.data.recentTests.forEach((t) => expect(t).not.toHaveProperty('marks'));
  });

  test('reassigning the batch removes the old teacher access at once', async () => {
    const w = await f.makeTeachingSetup();
    await Batch.updateOne({ _id: w.JEE1._id }, { $set: { coachingTeacherId: w.tB._id } });
    expect((await one(w.tA, w.JEE1._id)).status).toBe(404);
    expect((await list(w.tA)).body.data.batches).toEqual([]);
  });
});
