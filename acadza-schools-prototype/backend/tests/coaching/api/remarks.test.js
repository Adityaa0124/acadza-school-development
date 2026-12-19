const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { MonthlyRemark, Student } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const get = (u, qs) => request(app).get(`/api/v1/remarks?${qs}`).set(authHeader(u));
const put = (u, body) => request(app).put('/api/v1/remarks').set(authHeader(u)).send(body);

describe('GET /remarks', () => {
  test('lists the roster with blank remarks for the month; caller may edit', async () => {
    const w = await f.makeTeachingSetup();
    const r = await get(w.tA, `batchId=${w.JEE1._id}&month=2026-12`);
    expect(r.status).toBe(200);
    expect(r.body.data.canEdit).toBe(true);
    expect(r.body.data.rows.map((x) => x.name)).toEqual(['Aarav Sharma', 'Diya Verma', 'Ishaan Gupta', 'Kabir Singh']);
    expect(r.body.data.rows.every((x) => x.text === '' && x.updatedBy === null)).toBe(true);
    expectNoPrivateData(r.body);
  });

  test('a month in the future is 422; a bad month is 400', async () => {
    const w = await f.makeTeachingSetup();
    expect((await get(w.owner, `batchId=${w.JEE1._id}&month=2027-01`)).body.code).toBe('DATE_IN_FUTURE');
    expect((await get(w.owner, `batchId=${w.JEE1._id}&month=2026-13`)).status).toBe(400);
  });

  test('November roster is built from the last day of November, so Ishaan (admitted 16/12) is not listed', async () => {
    const w = await f.makeTeachingSetup();
    const r = await get(w.tA, `batchId=${w.JEE1._id}&month=2026-11`);
    expect(r.status).toBe(200);
    expect(r.body.data.rows.map((x) => x.name)).not.toContain('Ishaan Gupta');
  });
});

describe('PUT /remarks', () => {
  test('teacher saves two remarks; rows show them with the writer name', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), month: '2026-12', remarks: [
      { studentId: String(w.aarav._id), text: 'Consistent effort. Revise mechanics weekly.' },
      { studentId: String(w.diya._id), text: 'Good work' },
    ] });
    expect(r.status).toBe(200);
    const row = (name) => r.body.data.rows.find((x) => x.name === name);
    expect(row('Aarav Sharma')).toMatchObject({ text: 'Consistent effort. Revise mechanics weekly.', updatedBy: { name: 'A. Mehta' } });
    expect(row('Diya Verma').text).toBe('Good work');
    expect(row('Kabir Singh').text).toBe('');
    expectNoPrivateData(r.body);
  });

  test('empty text deletes the remark', async () => {
    const w = await f.makeTeachingSetup();
    const base = { batchId: String(w.JEE1._id), month: '2026-12' };
    await put(w.tA, { ...base, remarks: [
      { studentId: String(w.aarav._id), text: 'x' }, { studentId: String(w.diya._id), text: 'y' },
    ] });
    const r = await put(w.tA, { ...base, remarks: [{ studentId: String(w.diya._id), text: '' }] });
    expect(r.body.data.rows.find((x) => x.name === 'Diya Verma').text).toBe('');
    expect(await MonthlyRemark.countDocuments()).toBe(1);
  });

  test('previous month is editable by the teacher; the month before that is locked for teacher and staff', async () => {
    const w = await f.makeTeachingSetup();
    const { student: old } = await f.makeAdmittedStudent(w.JEE1, { name: 'Old Student', admittedAt: '2026-11-01' });
    const ok = await put(w.tA, { batchId: String(w.JEE1._id), month: '2026-11', remarks: [{ studentId: String(old._id), text: 'Steady' }] });
    expect(ok.status).toBe(200);
    const body = { batchId: String(w.JEE1._id), month: '2026-10', remarks: [{ studentId: String(w.aarav._id), text: 'x' }] };
    expect((await put(w.tA, body)).body.code).toBe('DATE_TOO_OLD');
    expect((await put(w.sA, body)).body.code).toBe('DATE_TOO_OLD');
  });

  test('future month is 422 on save', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), month: '2027-01', remarks: [{ studentId: String(w.aarav._id), text: 'x' }] });
    expect(r.body.code).toBe('DATE_IN_FUTURE');
  });

  test('a student not on the roster is 422 STUDENT_NOT_IN_BATCH', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), month: '2026-12', remarks: [{ studentId: String(w.zoya._id), text: 'x' }] });
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('STUDENT_NOT_IN_BATCH');
  });

  test('text over 500 characters is 400', async () => {
    const w = await f.makeTeachingSetup();
    const r = await put(w.tA, { batchId: String(w.JEE1._id), month: '2026-12', remarks: [{ studentId: String(w.aarav._id), text: 'a'.repeat(501) }] });
    expect(r.status).toBe(400);
  });

  test('the same student twice is 422 DUPLICATE_STUDENT', async () => {
    const w = await f.makeTeachingSetup();
    const s = String(w.aarav._id);
    const r = await put(w.tA, { batchId: String(w.JEE1._id), month: '2026-12', remarks: [{ studentId: s, text: 'a' }, { studentId: s, text: 'b' }] });
    expect(r.body.code).toBe('DUPLICATE_STUDENT');
  });

  test('another teacher gets 404 and another centre staff gets 404; own staff and owner get 200', async () => {
    const w = await f.makeTeachingSetup();
    const body = { batchId: String(w.JEE1._id), month: '2026-12', remarks: [{ studentId: String(w.aarav._id), text: 'x' }] };
    expect((await put(w.tB, body)).status).toBe(404);
    expect((await put(w.sB, body)).status).toBe(404);
    expect((await put(w.sA, body)).status).toBe(200);
    expect((await put(w.owner, body)).status).toBe(200);
  });

  test('a remark saved in one batch still shows after the student moves to another batch', async () => {
    const w = await f.makeTeachingSetup();
    await put(w.tA, { batchId: String(w.JEE1._id), month: '2026-12', remarks: [{ studentId: String(w.aarav._id), text: 'Consistent' }] });
    const batch2 = await f.makeBatch(w.A, { name: 'JEE Batch 2', coachingTeacherId: w.tB._id });
    await Student.updateOne({ _id: w.aarav._id }, { $set: { batchId: batch2._id } });
    const r = await get(w.tB, `batchId=${batch2._id}&month=2026-12`);
    expect(r.body.data.rows.find((x) => x.name === 'Aarav Sharma').text).toBe('Consistent');
  });

  test('last month remark follows a transferred student and the former teacher loses access', async () => {
    const w = await f.makeTeachingSetup();
    const { student } = await f.makeAdmittedStudent(w.JEE1, { name: 'Transferred Student', admittedAt: '2026-11-01' });
    const remark = { studentId: String(student._id), text: 'Original' };
    const oldBody = { batchId: String(w.JEE1._id), month: '2026-11', remarks: [remark] };
    expect((await put(w.tA, oldBody)).status).toBe(200);
    await Student.updateOne({ _id: student._id }, { $set: { batchId: w.NEET1._id } });
    const query = `batchId=${w.NEET1._id}&month=2026-11`;
    const read = await get(w.tB, query);
    expect(read.status).toBe(200);
    expect(read.body.data.rows.find((row) => row.studentId === String(student._id)).text).toBe('Original');
    const edited = await put(w.tB, { ...oldBody, batchId: String(w.NEET1._id), remarks: [{ ...remark, text: 'Updated' }] });
    expect(edited.status).toBe(200);
    expect(edited.body.data.rows.find((row) => row.studentId === String(student._id)).text).toBe('Updated');
    const deniedRead = await get(w.tA, query);
    expect(deniedRead.status).toBe(404);
    expect(deniedRead.body.code).toBe('NOT_FOUND');
    const deniedWrite = await put(w.tA, oldBody);
    expect(deniedWrite.status).toBe(404);
    expect(deniedWrite.body.code).toBe('NOT_FOUND');
    expect((await get(w.tB, query)).body.data.rows.find((row) => row.studentId === String(student._id)).text).toBe('Updated');
  });
});
