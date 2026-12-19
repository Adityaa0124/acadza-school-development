const request = require('supertest');
const crypto = require('node:crypto');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { Test, Student } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const marksFor = (pairs) => pairs.map(([s, m]) => ({ studentId: String(s._id), marks: m }));
const body = (w, over = {}) => ({
  batchId: String(w.JEE1._id), name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-14', maxMarks: 100,
  marks: marksFor([[w.aarav, 86], [w.diya, 91], [w.kabir, null]]), requestId: crypto.randomUUID(), ...over,
});
const updateBody = (over = {}) => ({
  name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-14', maxMarks: 100, remark: '', ...over,
});

const post = (user, b) => request(app).post('/api/v1/tests').set(authHeader(user)).send(b);
const get = (user, id) => request(app).get(`/api/v1/tests/${id}`).set(authHeader(user));
const put = (user, id, b) => request(app).put(`/api/v1/tests/${id}`).set(authHeader(user)).send(b);
const del = (user, id) => request(app).delete(`/api/v1/tests/${id}`).set(authHeader(user));
const list = (user, qs = '') => request(app).get(`/api/v1/tests${qs}`).set(authHeader(user));

describe('POST /tests', () => {
  test('editing keeps the mark of a student who left, so all current students absent is allowed', async () => {
    const w = await f.makeTeachingSetup();
    const t = await f.makeTest(w.JEE1, w.tA, { marks: [[w.aarav, 86], [w.diya, null], [w.kabir, null]] });
    await Student.updateOne({ _id: w.aarav._id }, { batchId: w.NEET1._id });
    const r = await put(w.tA, t._id, updateBody({ marks: marksFor([[w.diya, null], [w.kabir, null]]) }));
    expect(r.status).toBe(200);
  });

  test('a test with every box empty is 422 NO_MARKS', async () => {
    const w = await f.makeTeachingSetup();
    const r = await post(w.tA, body(w, { marks: marksFor([[w.aarav, null], [w.diya, null], [w.kabir, null]]) }));
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('NO_MARKS');
    expect(await Test.countDocuments()).toBe(0);
  });

  test('teacher records a test; stats and absent row; no private data', async () => {
    const w = await f.makeTeachingSetup();
    const r = await post(w.tA, body(w));
    expect(r.status).toBe(201);
    expect(r.body.data.test.batch).toEqual({ _id: String(w.JEE1._id), name: 'JEE Batch 1' });
    expect(r.body.data.test.stats).toEqual({ students: 3, entered: 2, absent: 1, average: 88.5 });
    const kabir = r.body.data.test.rows.find((x) => x.name === 'Kabir Singh');
    expect(kabir.marks).toBeNull();
    expect(kabir.percent).toBeNull();
    expect(r.body.data.test.createdBy).toEqual({ name: 'A. Mehta' });
    expect(r.body.data.test.canEdit).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain('requestId');
    expectNoPrivateData(r.body);
  });

  test('same requestId again gets 409; missing requestId gets 400', async () => {
    const w = await f.makeTeachingSetup();
    const b = body(w);
    expect((await post(w.tA, b)).status).toBe(201);
    const again = await post(w.tA, b);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_SAVED');
    expect(await Test.countDocuments()).toBe(1);
    const { requestId, ...noId } = body(w);
    expect((await post(w.tA, noId)).status).toBe(400);
  });

  test('a student missing from marks gets MARKS_INCOMPLETE naming them', async () => {
    const w = await f.makeTeachingSetup();
    const b = body(w, { marks: marksFor([[w.aarav, 86], [w.diya, 91]]) });
    const r = await post(w.tA, b);
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('MARKS_INCOMPLETE');
    expect(r.body.details[0].message.startsWith('Kabir Singh has no marks')).toBe(true);
  });

  test('marks range and decimals', async () => {
    const w = await f.makeTeachingSetup();
    const with1 = (m) => body(w, { marks: marksFor([[w.aarav, m], [w.diya, 91], [w.kabir, null]]) });
    expect((await post(w.tA, with1(101))).body.code).toBe('MARKS_OUT_OF_RANGE');
    expect((await post(w.tA, with1(-100))).status).toBe(201);
    expect((await post(w.tA, with1(-101))).body.code).toBe('MARKS_OUT_OF_RANGE');
    expect((await post(w.tA, with1(86.25))).status).toBe(201);
    expect((await post(w.tA, with1(86.255))).body.code).toBe('MARKS_OUT_OF_RANGE');
    expect((await post(w.tA, with1(0.07))).status).toBe(201);
    expect((await post(w.tA, with1('86'))).status).toBe(400);
    expect((await post(w.tA, body(w, { maxMarks: 0 }))).status).toBe(400);
    expect((await post(w.tA, body(w, { maxMarks: 12.5 }))).status).toBe(400);
  });

  test('student not in batch gets STUDENT_NOT_IN_BATCH; same student twice gets DUPLICATE_STUDENT', async () => {
    const w = await f.makeTeachingSetup();
    const zoya = await post(w.tA, body(w, { marks: marksFor([[w.aarav, 86], [w.diya, 91], [w.kabir, null], [w.zoya, 50]]) }));
    expect(zoya.body.code).toBe('STUDENT_NOT_IN_BATCH');
    const twice = await post(w.tA, body(w, { marks: marksFor([[w.aarav, 86], [w.aarav, 80], [w.diya, 91], [w.kabir, null]]) }));
    expect(twice.body.code).toBe('DUPLICATE_STUDENT');
  });

  test('dates: roster of that day; too old for staff/teacher; future is refused', async () => {
    const w = await f.makeTeachingSetup();
    const today = body(w, {
      date: '2026-12-17',
      marks: marksFor([[w.aarav, 86], [w.diya, 91], [w.kabir, null], [w.ishaan, 70]]),
    });
    expect((await post(w.tA, today)).status).toBe(201);
    expect((await post(w.tA, body(w, { date: '2026-12-09' }))).body.code).toBe('DATE_TOO_OLD');
    expect((await post(w.sA, body(w, { date: '2026-12-09' }))).body.code).toBe('DATE_TOO_OLD');
    expect((await post(w.owner, body(w, { date: '2026-12-09' }))).status).toBe(201);
    expect((await post(w.tA, body(w, { date: '2026-12-18' }))).body.code).toBe('DATE_IN_FUTURE');
  });

  test('scope: other teacher and other centre get 404', async () => {
    const w = await f.makeTeachingSetup();
    expect((await post(w.tB, body(w))).status).toBe(404);
    expect((await post(w.sB, body(w))).status).toBe(404);
    expect((await post(w.tA, body(w, { batchId: String(w.NEET1._id) }))).status).toBe(404);
  });
});

describe('PUT /tests/:id', () => {
  test('teacher edits own test: createdBy and updatedBy kept; owner edit shows Owner', async () => {
    const w = await f.makeTeachingSetup();
    const created = await post(w.tA, body(w));
    const id = created.body.data.test._id;
    const r = await put(w.tA, id, updateBody({
      remark: 'Good progress across the group',
      marks: marksFor([[w.aarav, 86], [w.diya, 95], [w.kabir, null]]),
    }));
    expect(r.status).toBe(200);
    expect(r.body.data.test.rows.find((x) => x.name === 'Diya Verma').marks).toBe(95);
    expect(r.body.data.test.remark).toBe('Good progress across the group');
    expect(r.body.data.test.updatedBy).toEqual({ name: 'A. Mehta' });
    expect(r.body.data.test.createdBy).toEqual({ name: 'A. Mehta' });
    const owned = await put(w.owner, id, updateBody({ marks: marksFor([[w.aarav, 86], [w.diya, 95], [w.kabir, null]]) }));
    expect(owned.body.data.test.updatedBy).toEqual({ name: 'Owner' });
  });

  test('old test: teacher gets DATE_TOO_OLD even when the new date is in the window; owner can', async () => {
    const w = await f.makeTeachingSetup();
    const old = await f.makeTest(w.JEE1, w.tA, { date: '2026-12-05', marks: [[w.aarav, 86], [w.diya, 91], [w.kabir, null]] });
    const marks = marksFor([[w.aarav, 86], [w.diya, 91], [w.kabir, null]]);
    expect((await put(w.tA, old._id, updateBody({ date: '2026-12-14', marks }))).body.code).toBe('DATE_TOO_OLD');
    expect((await put(w.owner, old._id, updateBody({ date: '2026-12-05', marks }))).status).toBe(200);
  });

  test('scope: other teacher and other centre get 404', async () => {
    const w = await f.makeTeachingSetup();
    const t = await f.makeTest(w.JEE1, w.tA, { marks: [[w.aarav, 86], [w.diya, 91], [w.kabir, null]] });
    const marks = marksFor([[w.aarav, 86], [w.diya, 91], [w.kabir, null]]);
    expect((await put(w.tB, t._id, updateBody({ marks }))).status).toBe(404);
    expect((await put(w.sB, t._id, updateBody({ marks }))).status).toBe(404);
    expect((await put(w.sA, t._id, updateBody({ marks }))).status).toBe(200);
  });

  test('a student who left the batch keeps the saved mark when not sent', async () => {
    const w = await f.makeTeachingSetup();
    const created = await post(w.tA, body(w));
    const id = created.body.data.test._id;
    const other = await f.makeBatch(w.A, { name: 'JEE Batch 2' });
    await Student.updateOne({ _id: w.kabir._id }, { $set: { batchId: other._id } });
    const got = await get(w.tA, id);
    expect(got.body.data.test.rows.find((x) => x.name === 'Kabir Singh').leftBatch).toBe(true);
    const r = await put(w.tA, id, updateBody({ marks: marksFor([[w.aarav, 86], [w.diya, 91]]) }));
    expect(r.status).toBe(200);
    const kabir = r.body.data.test.rows.find((x) => x.name === 'Kabir Singh');
    expect(kabir.marks).toBeNull();
    expect(kabir.leftBatch).toBe(true);
  });
});

describe('DELETE /tests/:id', () => {
  test('teacher deletes own recent test; old test refused; owner deletes old test', async () => {
    const w = await f.makeTeachingSetup();
    const created = await post(w.tA, body(w));
    const id = created.body.data.test._id;
    expect((await del(w.tA, id)).status).toBe(204);
    expect(await Test.findById(id)).toBeNull();
    const old = await f.makeTest(w.JEE1, w.tA, { date: '2026-12-05' });
    expect((await del(w.tA, old._id)).status).toBe(422);
    expect((await del(w.owner, old._id)).status).toBe(204);
  });

  test('scope: other teacher and other centre get 404', async () => {
    const w = await f.makeTeachingSetup();
    const t = await f.makeTest(w.JEE1, w.tA);
    expect((await del(w.tB, t._id)).status).toBe(404);
    expect((await del(w.sB, t._id)).status).toBe(404);
    expect((await get(w.tB, t._id)).status).toBe(404);
    expect((await get(w.sB, t._id)).status).toBe(404);
    expect((await get(w.sA, t._id)).status).toBe(200);
  });
});

describe('GET /tests (list) and GET /tests/:id', () => {
  test('list is newest first with counts and no marks array; from filter works', async () => {
    const w = await f.makeTeachingSetup();
    await f.makeTest(w.JEE1, w.tA, { date: '2026-12-01', marks: [[w.aarav, 80], [w.diya, 70], [w.kabir, null]] });
    await f.makeTest(w.JEE1, w.tA, { date: '2026-12-14', marks: [[w.aarav, 86], [w.diya, 91], [w.kabir, null]] });
    await f.makeTest(w.JEE1, w.tA, { date: '2026-12-16', marks: [[w.aarav, 50], [w.diya, 60], [w.kabir, 70], [w.ishaan, 40]] });
    const all = await list(w.tA, `?batchId=${w.JEE1._id}`);
    expect(all.status).toBe(200);
    expect(all.body.data.tests.map((t) => t.date)).toEqual(['2026-12-16', '2026-12-14', '2026-12-01']);
    all.body.data.tests.forEach((t) => {
      expect(t).toHaveProperty('entered');
      expect(t).toHaveProperty('absent');
      expect(t).toHaveProperty('average');
      expect(t).not.toHaveProperty('marks');
    });
    const from = await list(w.tA, `?batchId=${w.JEE1._id}&from=2026-12-10`);
    expect(from.body.data.tests).toHaveLength(2);
    expect((await list(w.tB, `?batchId=${w.JEE1._id}`)).status).toBe(404);
  });

  test('detail shows the roster on the test date and a left student after the move', async () => {
    const w = await f.makeTeachingSetup();
    const created = await post(w.tA, body(w));
    const id = created.body.data.test._id;
    const r = await get(w.tA, id);
    expect(r.status).toBe(200);
    expect(r.body.data.test.rows.map((x) => x.name)).toEqual(['Aarav Sharma', 'Diya Verma', 'Kabir Singh']);
    expect(r.body.data.test.stats).toEqual({ students: 3, entered: 2, absent: 1, average: 88.5 });
    expect(r.body.data.test.rows.every((x) => x.leftBatch === false)).toBe(true);
  });
});

test.each([95, -95])('lower maximum rejects retained mark %s without changing test', async (mark) => {
 const w = await f.makeTeachingSetup();
 const t = await f.makeTest(w.JEE1, w.tA, { marks: [[w.aarav, mark], [w.diya, 20], [w.kabir, null]] });
 await Student.updateOne({ _id:w.aarav._id }, { batchId:w.NEET1._id });
 const before = await Test.findById(t._id).lean();
 const r = await put(w.tA, t._id, updateBody({ maxMarks:90, remark:'Changed', marks:marksFor([[w.diya,20],[w.kabir,null]]) }));
 expect(r.status).toBe(422); expect(r.body.code).toBe('MARKS_OUT_OF_RANGE');
 expect(await Test.findById(t._id).lean()).toEqual(before);
});

test('list accepts 92 inclusive dates and rejects 93', async () => {
 const w = await f.makeTeachingSetup();
 const base = `?batchId=${w.JEE1._id}&to=2026-12-17`;
 expect((await list(w.tA, `${base}&from=2026-09-17`)).status).toBe(200);
 const r = await list(w.tA, `${base}&from=2026-09-16`);
 expect(r.status).toBe(400); expect(r.body.code).toBe('VALIDATION_ERROR');
});
