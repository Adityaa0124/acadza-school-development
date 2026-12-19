const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { AttendanceSession, Batch, Student } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const get = (u, qs) => request(app).get(`/api/v1/attendance?${qs}`).set(authHeader(u));
const put = (u, body) => request(app).put('/api/v1/attendance').set(authHeader(u)).send(body);
const sessions = (u, qs) => request(app).get(`/api/v1/attendance/sessions?${qs}`).set(authHeader(u));

describe('GET /attendance', () => {
  test('before saving: no session, every row unmarked, nothing private', async () => {
    const w = await f.makeTeachingSetup();
    const r = await get(w.tA, `batchId=${w.JEE1._id}&date=2026-12-17`);
    expect(r.status).toBe(200);
    expect(r.body.data.session).toBeNull();
    expect(r.body.data.canEdit).toBe(true);
    expect(r.body.data.rows).toHaveLength(4);
    expect(r.body.data.rows.every((x) => x.status === null)).toBe(true);
    expect(r.body.data.summary).toMatchObject({ marked: 0, total: 4 });
    expectNoPrivateData(r.body);
  });

  test('date that is in the future is 422; a bad date is 400', async () => {
    const w = await f.makeTeachingSetup();
    expect((await get(w.owner, `batchId=${w.JEE1._id}&date=2026-12-18`)).body.code).toBe('DATE_IN_FUTURE');
    expect((await get(w.owner, `batchId=${w.JEE1._id}&date=2026-13-01`)).status).toBe(400);
  });
});

describe('PUT /attendance', () => {
  test('saves P/A/L for the roster and returns the fresh view', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), date: '2026-12-17', records: [
      { studentId: String(w.aarav._id), status: 'P' }, { studentId: String(w.diya._id), status: 'A' },
      { studentId: String(w.ishaan._id), status: 'P' }, { studentId: String(w.kabir._id), status: 'L' },
    ] });
    expect(r.status).toBe(200);
    expect(r.body.data.summary).toMatchObject({ present: 2, absent: 1, late: 1, attended: 3, percent: 75, total: 4, marked: 4 });
    expect(r.body.data.session.takenBy.name).toBe('A. Mehta');
    expect(r.body.data.session.editCount).toBe(0);
    expectNoPrivateData(r.body);
  });

  test('saving again edits the same session and keeps who took it', async () => {
    const w = await f.makeTeachingSetup();
    const body = { batchId: String(w.JEE1._id), date: '2026-12-17', records: [w.aarav, w.diya, w.ishaan, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' })) };
    await put(w.tA, body);
    const r = await put(w.tA, { ...body, records: body.records.map((x) => (x.studentId === String(w.diya._id) ? { ...x, status: 'P' } : x)) });
    expect(r.status).toBe(200);
    expect(r.body.data.session.editCount).toBe(1);
    expect(r.body.data.session.takenBy.name).toBe('A. Mehta');
    expect(await AttendanceSession.countDocuments()).toBe(1);
  });

  test('owner fixes a teacher save: updatedBy is the owner, takenBy unchanged', async () => {
    const w = await f.makeTeachingSetup();
    const records = [w.aarav, w.diya, w.ishaan, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' }));
    await put(w.tA, { batchId: String(w.JEE1._id), date: '2026-12-17', records });
    const r = await put(w.owner, { batchId: String(w.JEE1._id), date: '2026-12-17', records });
    expect(r.body.data.session.updatedBy.name).toBe('Owner');
    expect(r.body.data.session.takenBy.name).toBe('A. Mehta');
  });

  test('a rostered student left unmarked is 422 ATTENDANCE_INCOMPLETE', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), date: '2026-12-17', records: [w.aarav, w.diya, w.ishaan].map((s) => ({ studentId: String(s._id), status: 'P' })) });
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('ATTENDANCE_INCOMPLETE');
    expect(r.body.details[0].message).toBe('Kabir Singh is not marked');
  });

  test('students who are not in the batch, duplicates, bad status and extra keys are rejected', async () => {
    const w = await f.makeTeachingSetup();
    const all = [w.aarav, w.diya, w.ishaan, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' }));
    const base = { batchId: String(w.JEE1._id), date: '2026-12-17' };
    expect((await put(w.tA, { ...base, records: [...all, { studentId: String(w.zoya._id), status: 'P' }] })).body.code).toBe('STUDENT_NOT_IN_BATCH');
    expect((await put(w.tA, { ...base, records: [...all, { studentId: String(w.neetStudent._id), status: 'P' }] })).body.code).toBe('STUDENT_NOT_IN_BATCH');
    expect((await put(w.tA, { ...base, records: [...all, all[0]] })).body.code).toBe('DUPLICATE_STUDENT');
    expect((await put(w.tA, { ...base, records: [{ studentId: all[0].studentId, status: 'X' }] })).status).toBe(400);
    expect((await put(w.tA, { ...base, takenBy: String(w.tA._id), records: all })).status).toBe(400);
  });

  test('date window: teacher and staff 7 days back, owner any past date, never the future', async () => {
    const w = await f.makeTeachingSetup();
    const recs = (date) => ({ batchId: String(w.JEE1._id), date, records: [w.aarav, w.diya, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' })) });
    expect((await put(w.tA, recs('2026-12-10'))).status).toBe(200);
    expect((await put(w.tA, recs('2026-12-09'))).body.code).toBe('DATE_TOO_OLD');
    expect((await put(w.sA, recs('2026-12-09'))).body.code).toBe('DATE_TOO_OLD');
    expect((await put(w.owner, recs('2026-12-09'))).status).toBe(200);
    expect((await put(w.owner, recs('2026-12-18'))).body.code).toBe('DATE_IN_FUTURE');
  });

  test('a student admitted after the date is not on that date’s roster', async () => {
    const w = await f.makeTeachingSetup();
    const three = [w.aarav, w.diya, w.kabir];
    const base = { batchId: String(w.JEE1._id), date: '2026-12-15' };
    expect((await put(w.tA, { ...base, records: three.map((s) => ({ studentId: String(s._id), status: 'P' })) })).status).toBe(200);
    const withIshaan = [...three, w.ishaan].map((s) => ({ studentId: String(s._id), status: 'P' }));
    expect((await put(w.tA, { ...base, records: withIshaan })).body.code).toBe('STUDENT_NOT_IN_BATCH');
  });

  test('scope: other centre and other teacher get 404; own centre staff OK; reassigned teacher loses access', async () => {
    const w = await f.makeTeachingSetup();
    const recs = { batchId: String(w.JEE1._id), date: '2026-12-17', records: [w.aarav, w.diya, w.ishaan, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' })) };
    expect((await put(w.tB, recs)).status).toBe(404);
    expect((await put(w.sB, recs)).status).toBe(404);
    expect((await get(w.tB, `batchId=${w.JEE1._id}&date=2026-12-17`)).status).toBe(404);
    expect((await put(w.sA, recs)).status).toBe(200);
    await Batch.updateOne({ _id: w.JEE1._id }, { coachingTeacherId: w.tB._id });
    expect((await get(w.tA, `batchId=${w.JEE1._id}&date=2026-12-17`)).status).toBe(404);
  });

  test('a student who left the batch keeps their saved record unless re-sent', async () => {
    const w = await f.makeTeachingSetup();
    const b2 = await f.makeBatch(w.A, { name: 'JEE Batch 2' });
    const base = { batchId: String(w.JEE1._id), date: '2026-12-17' };
    await put(w.tA, { ...base, records: [w.aarav, w.diya, w.ishaan, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' })) });
    await Student.updateOne({ _id: w.kabir._id }, { batchId: b2._id });

    const view = await get(w.tA, `batchId=${w.JEE1._id}&date=2026-12-17`);
    const kabir = view.body.data.rows.find((x) => x.name === 'Kabir Singh');
    expect(kabir).toMatchObject({ leftBatch: true, status: 'P' });

    const three = [w.aarav, w.diya, w.ishaan].map((s) => ({ studentId: String(s._id), status: 'P' }));
    expect((await put(w.tA, { ...base, records: three })).status).toBe(200);
    expect((await AttendanceSession.findOne({ date: '2026-12-17' }).lean()).records).toHaveLength(4);

    expect((await put(w.tA, { ...base, records: [...three, { studentId: String(w.kabir._id), status: 'A' }] })).status).toBe(200);
    const saved = await AttendanceSession.findOne({ date: '2026-12-17' }).lean();
    expect(saved.records.find((r) => String(r.studentId) === String(w.kabir._id)).status).toBe('A');
  });

  test('empty records list is 400 with a plain message', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), date: '2026-12-17', records: [] });
    expect(r.status).toBe(400);
    expect(r.body.details[0].message).toBe('There are no students to mark in this batch');
  });

  test('two first saves at the same time both succeed and make one session', async () => {
    const w = await f.makeTeachingSetup();
    const body = { batchId: String(w.JEE1._id), date: '2026-12-16', records: [w.aarav, w.diya, w.ishaan, w.kabir].map((s) => ({ studentId: String(s._id), status: 'P' })) };
    const [a, b] = await Promise.all([put(w.tA, body), put(w.sA, body)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await AttendanceSession.countDocuments()).toBe(1);
    expect((await AttendanceSession.findOne().lean()).editCount).toBe(1);
  });
});

describe('GET /attendance/sessions', () => {
  test('an impossible date is 400 VALIDATION_ERROR with details', async () => {
    const w = await f.makeTeachingSetup();
    const r = await sessions(w.tA, `batchId=${w.JEE1._id}&from=2026-02-30`);
    expect(r.status).toBe(400);
    expect(r.body.details[0].path).toBe('from');
  });

  test('lists newest first, honours from/to, rejects bad ranges, scopes teachers', async () => {
    const w = await f.makeTeachingSetup();
    const recs = [[w.aarav, 'P']];
    await f.makeSession(w.JEE1, '2026-12-14', recs, w.tA);
    await f.makeSession(w.JEE1, '2026-12-16', recs, w.tA);
    await f.makeSession(w.JEE1, '2026-12-17', recs, w.tA);
    const all = await sessions(w.tA, `batchId=${w.JEE1._id}`);
    expect(all.status).toBe(200);
    expect(all.body.data.sessions).toHaveLength(3);
    expect(all.body.data.sessions[0].date).toBe('2026-12-17');
    expect((await sessions(w.tA, `batchId=${w.JEE1._id}&from=2026-12-15`)).body.data.sessions).toHaveLength(2);
    expect((await sessions(w.tA, `batchId=${w.JEE1._id}&from=2026-12-17&to=2026-12-01`)).status).toBe(400);
    expect((await sessions(w.tA, `batchId=${w.JEE1._id}&from=2026-09-01&to=2026-12-17`)).status).toBe(400);
    expect((await sessions(w.tB, `batchId=${w.JEE1._id}`)).status).toBe(404);
  });
});

test('list accepts 92 inclusive dates and rejects 93', async () => {
 const w = await f.makeTeachingSetup();
 const base = `batchId=${w.JEE1._id}&to=2026-12-17`;
 expect((await sessions(w.tA, `${base}&from=2026-09-17`)).status).toBe(200);
 const r = await sessions(w.tA, `${base}&from=2026-09-16`);
 expect(r.status).toBe(400); expect(r.body.code).toBe('VALIDATION_ERROR');
});
