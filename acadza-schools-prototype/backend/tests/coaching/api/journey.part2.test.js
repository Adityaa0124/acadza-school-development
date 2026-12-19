const crypto = require('node:crypto');
const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const { expectNoPrivateData } = require('../helpers/privacy');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { Student } = require('../../../coaching/models');

let app;
let now;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const API = '/api/v1';
const uuid = () => crypto.randomUUID();
const at = (iso) => { now = new Date(iso); };
const GET = (user, path) => request(app).get(`${API}${path}`).set(authHeader(user));
const PUT = (user, path, body) => request(app).put(`${API}${path}`).set(authHeader(user)).send(body);
const POST = (user, path, body) => request(app).post(`${API}${path}`).set(authHeader(user)).send(body);
const dataOf = (res, status) => {
  if (res.status !== status) throw new Error(`Expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body.data;
};
const binary = (res, cb) => { const d = []; res.on('data', (c) => d.push(c)); res.on('end', () => cb(null, Buffer.concat(d))); };

test('Part 2 story: teaching, attendance, tests, parent updates, report cards, windows', async () => {
  // Setup (factories): settings, centres, users, batch, students
  now = new Date('2026-12-14T04:00:00.000Z');
  jest.spyOn(clock, 'now').mockImplementation(() => now);
  await f.makeSettings({ coachingName: 'Sharma Classes' });
  const A = await f.makeCentre({ name: 'Centre A' });
  const B = await f.makeCentre({ name: 'Centre B' });
  const owner = await f.makeOwner();
  const sA = await f.makeStaff(A, { name: 'Staff A' });
  const tA = await f.makeTeacher({ name: 'A. Mehta' });
  const tB = await f.makeTeacher({ name: 'R. Rao' });
  const JEE1 = await f.makeBatch(A, { name: 'JEE Batch 1', coachingTeacherId: tA._id, schedule: { days: ['Mon', 'Wed', 'Thu'], time: '16:00' } });
  const NEET1 = await f.makeBatch(B, { name: 'NEET Batch 1', course: 'NEET', coachingTeacherId: tB._id });
  const jeeId = String(JEE1._id);
  const admit = async (name, parentPhone) => (await f.makeAdmittedStudent(JEE1, { name, admittedAt: '2026-12-01', parentPhone })).student;
  const aarav = await admit('Aarav Sharma', '9876500001');
  const diya = await admit('Diya Verma', '9876500002');
  const kabir = await admit('Kabir Singh', '9876500003');
  const zoya = (await f.makeStudentWithFee(JEE1, { name: 'Zoya Khan', parentPhone: '9876500005' })).student; // awaiting payment
  const ids = { aarav: String(aarav._id), diya: String(diya._id), kabir: String(kabir._id) };

  // 1. Teacher sees own batch only, with today's view
  let r = await GET(tA, '/teaching/batches');
  let d = dataOf(r, 200);
  expect(d.batches).toHaveLength(1);
  expect(d.batches[0]).toMatchObject({ name: 'JEE Batch 1', classToday: true, studentCount: 3 });
  expectNoPrivateData(r.body);

  // 2. Attendance for today: three rows, no Zoya; save
  d = dataOf(await GET(tA, `/attendance?batchId=${jeeId}&date=2026-12-14`), 200);
  expect(d.rows).toHaveLength(3);
  expect(d.rows.map((x) => x.studentId)).not.toContain(String(zoya._id));
  dataOf(await PUT(tA, '/attendance', {
    batchId: jeeId, date: '2026-12-14',
    records: [{ studentId: ids.aarav, status: 'P' }, { studentId: ids.diya, status: 'A' }, { studentId: ids.kabir, status: 'L' }],
  }), 200);

  // 3. Teacher fixes one mark: edit count goes to 1
  d = dataOf(await PUT(tA, '/attendance', {
    batchId: jeeId, date: '2026-12-14',
    records: [{ studentId: ids.aarav, status: 'P' }, { studentId: ids.diya, status: 'P' }, { studentId: ids.kabir, status: 'L' }],
  }), 200);
  expect(d.session.editCount).toBe(1);

  // 4. Syllabus for the week
  dataOf(await PUT(tA, '/syllabus', {
    batchId: jeeId, weekStart: '2026-12-14', topics: 'Quadratic equations; sequences and series', remarks: 'Revise at home',
  }), 200);

  // 5. Wednesday: attendance for 16 Dec, then a test
  at('2026-12-16T11:00:00.000Z');
  dataOf(await PUT(tA, '/attendance', {
    batchId: jeeId, date: '2026-12-16',
    records: [{ studentId: ids.aarav, status: 'P' }, { studentId: ids.diya, status: 'P' }, { studentId: ids.kabir, status: 'P' }],
  }), 200);
  r = await POST(tA, '/tests', {
    requestId: uuid(), batchId: jeeId, name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-16', maxMarks: 100,
    marks: [{ studentId: ids.aarav, marks: 86 }, { studentId: ids.diya, marks: 91 }, { studentId: ids.kabir, marks: null }],
  });
  const testId = String(dataOf(r, 201).test._id);
  expect(dataOf(await GET(tA, `/tests/${testId}`), 200).test.stats.average).toBe(88.5);

  // 6. Teacher from the other batch cannot see JEE1 or its test
  expect((await GET(tB, `/teaching/batches/${jeeId}`)).status).toBe(404);
  expect((await GET(tB, `/tests/${testId}`)).status).toBe(404);

  // 7. Saturday: weekly parent update for 14-20 Dec
  at('2026-12-19T06:30:00.000Z');
  const weekly = dataOf(await GET(sA, `/parent-updates/weekly?batchId=${jeeId}`), 200);
  expect(weekly.week).toMatchObject({ start: '2026-12-14', end: '2026-12-20' });
  const item = (name) => weekly.items.find((i) => i.name === name);
  expect(item('Aarav Sharma').text).toContain('Classes attended: 2 of 2');
  expect(item('Aarav Sharma').text).toContain('Syllabus covered: Quadratic equations; sequences and series');
  expect(item('Aarav Sharma').text).toContain("Teacher's note: Revise at home");
  expect(item('Aarav Sharma').text).toContain('- Unit Test 04, Mathematics, 16/12/2026: 86/100 (86%)');
  expect(item('Kabir Singh').text).toContain('(1 late)');
  expect(item('Kabir Singh').text).toContain(': absent');
  expect(item('Aarav Sharma').link.startsWith('https://wa.me/919876500001?text=')).toBe(true);

  // 8. Message logs: two sent, one failed, a repeated request is refused
  const aaravRequest = uuid();
  dataOf(await POST(sA, '/message-logs', { kind: 'weekly', studentId: ids.aarav, batchId: jeeId, period: '2026-12-14', status: 'sent', requestId: aaravRequest }), 201);
  dataOf(await POST(sA, '/message-logs', { kind: 'weekly', studentId: ids.diya, batchId: jeeId, period: '2026-12-14', status: 'sent', requestId: uuid() }), 201);
  dataOf(await POST(sA, '/message-logs', { kind: 'weekly', studentId: ids.kabir, batchId: jeeId, period: '2026-12-14', status: 'failed', note: 'Number not on WhatsApp', requestId: uuid() }), 201);
  expect(dataOf(await GET(sA, `/parent-updates/weekly?batchId=${jeeId}`), 200).counts).toEqual({ total: 3, sent: 2, failed: 1, notSent: 0 });
  expect((await POST(sA, '/message-logs', { kind: 'weekly', studentId: ids.aarav, batchId: jeeId, period: '2026-12-14', status: 'sent', requestId: aaravRequest })).status).toBe(409);

  // 9. Teacher writes the December remark for Aarav
  dataOf(await PUT(tA, '/remarks', {
    batchId: jeeId, month: '2026-12', remarks: [{ studentId: ids.aarav, text: 'Consistent effort. Revise mechanics weekly.' }],
  }), 200);

  // 10. Early January: report card, PDF, and its message log
  at('2027-01-02T06:30:00.000Z');
  const card = dataOf(await GET(sA, `/report-cards/${ids.aarav}?month=2026-12`), 200);
  expect(card.reportCard.attendance).toMatchObject({ sessions: 2, attended: 2, percent: 100 });
  expect(card.reportCard.subjects).toEqual(expect.arrayContaining([expect.objectContaining({ subject: 'Mathematics', percent: 86 })]));
  expect(card.reportCard.remark).toMatchObject({ text: 'Consistent effort. Revise mechanics weekly.', by: { name: 'A. Mehta' } });
  expect(card.message.text).toBe('Report card of Aarav Sharma for December 2026 from Sharma Classes. The PDF is attached.');
  const pdf = await request(app).get(`${API}/report-cards/${ids.aarav}/pdf?month=2026-12`).set(authHeader(sA)).buffer(true).parse(binary);
  expect(pdf.status).toBe(200);
  expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
  dataOf(await POST(sA, '/message-logs', { kind: 'report_card', studentId: ids.aarav, batchId: jeeId, period: '2026-12', status: 'sent', requestId: uuid() }), 201);
  expect(dataOf(await GET(sA, `/report-cards?batchId=${jeeId}&month=2026-12`), 200).counts.sent).toBe(1);

  // 11. Student attendance on the profile
  const att = dataOf(await GET(sA, `/students/${ids.aarav}/attendance`), 200);
  expect(att.summary.percent).toBe(100);
  expect(att.months).toEqual([{ month: '2026-12', sessions: 2, attended: 2, percent: 100 }]);

  // 12. Windows: teacher cannot edit 14 Dec now, owner can; teacher may edit December remarks, not November
  const oldRecords = [{ studentId: ids.aarav, status: 'P' }, { studentId: ids.diya, status: 'P' }, { studentId: ids.kabir, status: 'L' }];
  const tooOld = await PUT(tA, '/attendance', { batchId: jeeId, date: '2026-12-14', records: oldRecords });
  expect(tooOld.status).toBe(422);
  expect(tooOld.body.code).toBe('DATE_TOO_OLD');
  dataOf(await PUT(owner, '/attendance', { batchId: jeeId, date: '2026-12-14', records: oldRecords }), 200);
  dataOf(await PUT(tA, '/remarks', { batchId: jeeId, month: '2026-12', remarks: [{ studentId: ids.aarav, text: 'Consistent effort. Revise mechanics weekly.' }] }), 200);
  expect((await PUT(tA, '/remarks', { batchId: jeeId, month: '2026-11', remarks: [{ studentId: ids.aarav, text: 'x' }] })).status).toBe(422);

  // 13. Zoya pays (admitted 20 Dec): on the roster from 2 Jan, not on 16 Dec
  await Student.updateOne({ _id: zoya._id }, { $set: { admittedAt: '2026-12-20' } });
  const rosterJan = dataOf(await GET(tA, `/teaching/batches/${jeeId}?date=2027-01-02`), 200);
  expect(rosterJan.students.map((s) => s.name)).toContain('Zoya Khan');
  const rosterDec = dataOf(await GET(tA, `/teaching/batches/${jeeId}?date=2026-12-16`), 200);
  expect(rosterDec.students.map((s) => s.name)).not.toContain('Zoya Khan');

  // 14. Part 1 routes stay closed to teachers
  expect((await GET(tA, '/students')).status).toBe(403);
}, 120000);
