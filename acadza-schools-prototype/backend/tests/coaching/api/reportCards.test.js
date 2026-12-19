const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { MessageLog } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const detail = (user, studentId, month) => request(app).get(`/api/v1/report-cards/${studentId}?month=${month}`).set(authHeader(user));
const pdf = (user, studentId, month) => request(app).get(`/api/v1/report-cards/${studentId}/pdf?month=${month}`).set(authHeader(user))
  .buffer(true).parse((res, cb) => { const d = []; res.on('data', (c) => d.push(c)); res.on('end', () => cb(null, Buffer.concat(d))); });
const list = (user, batchId, month) => request(app).get(`/api/v1/report-cards?batchId=${batchId}&month=${month}`).set(authHeader(user));

async function december() {
  const w = await f.makeTeachingSetup();
  const { aarav, JEE1, tA } = w;
  await f.makeSession(JEE1, '2026-12-14', [[aarav, 'P']], tA);
  await f.makeSession(JEE1, '2026-12-16', [[aarav, 'L']], tA);
  await f.makeSession(JEE1, '2026-12-17', [[aarav, 'P']], tA);
  await f.makeSession(JEE1, '2026-11-20', [[aarav, 'A']], tA);
  await f.makeTest(JEE1, tA, { name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-14', marks: [[aarav, 86], [w.diya, 70]] });
  await f.makeTest(JEE1, tA, { name: 'Physics Test 02', subject: 'Physics', date: '2026-12-15', marks: [[aarav, null]] });
  await f.makeTest(JEE1, tA, { name: 'Chem Test 01', subject: 'Chemistry', date: '2026-11-28', marks: [[aarav, 50]] });
  await f.makeRemark(aarav, JEE1, '2026-12', 'Consistent effort. Revise mechanics weekly.', tA);
  return w;
}

describe('GET /report-cards/:studentId', () => {
  test('December card for Aarav: attendance, tests, subjects, remark and WhatsApp message', async () => {
    const { sA, aarav } = await december();
    const r = await detail(sA, aarav._id, '2026-12');
    expect(r.status).toBe(200);
    const card = r.body.data.reportCard;
    expect(card.attendance).toMatchObject({ sessions: 3, present: 2, late: 1, absent: 0, attended: 3, percent: 100 });
    expect(card.tests).toHaveLength(2);
    expect(card.subjects.find((s) => s.subject === 'Mathematics').percent).toBe(86);
    expect(card.subjects.find((s) => s.subject === 'Physics').percent).toBeNull();
    expect(card.overall.percent).toBe(86);
    expect(card.remark.by.name).toBe('A. Mehta');
    expect(r.body.data.message.text).toBe('Report card of Aarav Sharma for December 2026 from Test Coaching. The PDF is attached.');
    expect(r.body.data.message.link).toMatch(/^https:\/\/wa\.me\/919876500001\?text=Report%20card/);
    expect(r.body.data.lastLog).toBeNull();
  });

  test('a past month shows the batch the student attended that month, not the current one', async () => {
    const { sA, A, diya, JEE1, tA } = await december();
    await f.makeSession(JEE1, '2026-11-21', [[diya, 'P']], tA);
    const JEE2 = await f.makeBatch(A, { name: 'JEE Batch 2', coachingTeacherId: tA._id });
    await diya.updateOne({ batchId: JEE2._id });
    expect((await detail(sA, diya._id, '2026-11')).body.data.reportCard.batch.name).toBe('JEE Batch 1');
    expect((await detail(sA, diya._id, '2026-12')).body.data.reportCard.batch.name).toBe('JEE Batch 2');
  });

  test('November has its own numbers and no remark', async () => {
    const { sA, aarav } = await december();
    const card = (await detail(sA, aarav._id, '2026-11')).body.data.reportCard;
    expect(card.attendance).toMatchObject({ sessions: 1, attended: 0, percent: 0 });
    expect(card.subjects[0]).toMatchObject({ subject: 'Chemistry', percent: 50 });
    expect(card.remark).toBeNull();
  });

  test('a student with no data still gets a card and a PDF', async () => {
    const { sA, kabir } = await december();
    const card = (await detail(sA, kabir._id, '2026-12')).body.data.reportCard;
    expect(card.attendance.percent).toBeNull();
    expect(card.tests).toEqual([]);
    expect(card.overall.percent).toBeNull();
    expect((await pdf(sA, kabir._id, '2026-12')).status).toBe(200);
  });

  test('month validation: future month 422, bad format or missing month 400', async () => {
    const { sA, aarav } = await december();
    expect((await detail(sA, aarav._id, '2027-01')).body.code).toBe('DATE_IN_FUTURE');
    expect((await detail(sA, aarav._id, '2026-13')).status).toBe(400);
    expect((await request(app).get(`/api/v1/report-cards/${aarav._id}`).set(authHeader(sA))).status).toBe(400);
  });
});

describe('GET /report-cards/:studentId/pdf', () => {
  test('returns an attachment PDF', async () => {
    const { sA, aarav } = await december();
    const r = await pdf(sA, aarav._id, '2026-12');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(r.headers['content-disposition']).toContain('report-card-');
    expect(r.headers['content-disposition']).toContain('2026-12.pdf');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('GET /report-cards (batch list)', () => {
  test('lists admitted students with counts; a sent log is counted', async () => {
    const { sA, JEE1, aarav } = await december();
    const r = await list(sA, JEE1._id, '2026-12');
    expect(r.status).toBe(200);
    expect(r.body.data.students).toHaveLength(4);
    const row = r.body.data.students.find((s) => s.name === 'Aarav Sharma');
    expect(row).toMatchObject({ attendancePercent: 100, testsSat: 1, testsTotal: 2, hasRemark: true, lastLog: null });
    expect(r.body.data.counts).toMatchObject({ total: 4, sent: 0, notSent: 4 });

    await MessageLog.create({
      kind: 'report_card', period: '2026-12', studentId: aarav._id, batchId: JEE1._id, centreId: JEE1.centreId,
      channel: 'whatsapp_manual', to: '9876500001', text: 'x', status: 'sent', actor: sA._id, at: new Date(),
    });
    const after = (await list(sA, JEE1._id, '2026-12')).body.data;
    expect(after.counts.sent).toBe(1);
    expect(after.students.find((s) => s.name === 'Aarav Sharma').lastLog.status).toBe('sent');
  });

  test('month validation on the list', async () => {
    const { sA, JEE1 } = await december();
    expect((await list(sA, JEE1._id, '2027-01')).body.code).toBe('DATE_IN_FUTURE');
    expect((await list(sA, JEE1._id, '2026-13')).status).toBe(400);
  });
});

describe('scope', () => {
  test('other centre staff get 404 on all three endpoints', async () => {
    const { sB, JEE1, aarav } = await december();
    expect((await detail(sB, aarav._id, '2026-12')).status).toBe(404);
    expect((await pdf(sB, aarav._id, '2026-12')).status).toBe(404);
    expect((await list(sB, JEE1._id, '2026-12')).status).toBe(404);
  });

  test('teacher gets 403 on all three endpoints', async () => {
    const { tA, JEE1, aarav } = await december();
    expect((await detail(tA, aarav._id, '2026-12')).status).toBe(403);
    expect((await pdf(tA, aarav._id, '2026-12')).status).toBe(403);
    expect((await list(tA, JEE1._id, '2026-12')).status).toBe(403);
  });

  test('owner sees any centre', async () => {
    const { owner, JEE1, aarav } = await december();
    expect((await detail(owner, aarav._id, '2026-12')).status).toBe(200);
    expect((await list(owner, JEE1._id, '2026-12')).status).toBe(200);
  });
});

test('a student who is not admitted gets 422 NOT_ADMITTED for the card and the PDF', async () => {
  const w = await f.makeTeachingSetup();
  for (const res of [await detail(w.sA, w.zoya._id, '2026-12'), await request(app).get(`/api/v1/report-cards/${w.zoya._id}/pdf?month=2026-12`).set(authHeader(w.sA))]) {
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('NOT_ADMITTED');
  }
});
