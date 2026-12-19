const request = require('supertest');
const crypto = require('node:crypto');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { expectNoPrivateData } = require('../helpers/privacy');
const { AttendanceSession, SyllabusEntry, Test, MonthlyRemark, MessageLog } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

describe('Part 2 models', () => {
  test('AttendanceSession is unique on batchId + date', async () => {
    const w = await f.makeTeachingSetup();
    await f.makeSession(w.JEE1, '2026-12-16', [[w.aarav, 'P']], w.tA);
    await expect(f.makeSession(w.JEE1, '2026-12-16', [[w.diya, 'A']], w.tA))
      .rejects.toMatchObject({ code: 11000 });
  });

  test('AttendanceSession rejects status X and a dd-mm-yyyy date', async () => {
    const w = await f.makeTeachingSetup();
    const doc = new AttendanceSession({
      batchId: w.JEE1._id, centreId: w.A._id, academicYear: '2026-27', date: '17-12-2026',
      records: [{ studentId: w.aarav._id, status: 'X' }], takenBy: w.tA._id, takenAt: new Date(), updatedBy: w.tA._id,
    });
    const err = doc.validateSync();
    expect(err.errors.date).toBeDefined();
    expect(err.errors['records.0.status']).toBeDefined();
  });

  test('SyllabusEntry is unique on batchId + weekStart and needs topics up to 1000 chars', async () => {
    const w = await f.makeTeachingSetup();
    await f.makeSyllabus(w.JEE1, '2026-12-14', 'Kinematics', w.tA);
    await expect(f.makeSyllabus(w.JEE1, '2026-12-14', 'Laws of motion', w.tA))
      .rejects.toMatchObject({ code: 11000 });
    const noTopics = new SyllabusEntry({ batchId: w.JEE1._id, centreId: w.A._id, academicYear: '2026-27', weekStart: '2026-12-07', updatedBy: w.tA._id });
    expect(noTopics.validateSync().errors.topics).toBeDefined();
    const tooLong = new SyllabusEntry({ batchId: w.JEE1._id, centreId: w.A._id, academicYear: '2026-27', weekStart: '2026-12-07', topics: 'x'.repeat(1001), updatedBy: w.tA._id });
    expect(tooLong.validateSync().errors.topics).toBeDefined();
  });

  test('Test rejects maxMarks 0 and 2.5, accepts absent marks, requestId unique only when set', async () => {
    const w = await f.makeTeachingSetup();
    const bad = (maxMarks) => new Test({
      batchId: w.JEE1._id, centreId: w.A._id, academicYear: '2026-27', name: 'UT', subject: 'Maths', date: '2026-12-14',
      maxMarks, createdBy: w.tA._id, updatedBy: w.tA._id,
    }).validateSync();
    expect(bad(0).errors.maxMarks).toBeDefined();
    expect(bad(2.5).errors.maxMarks).toBeDefined();

    const t = await f.makeTest(w.JEE1, w.tA, { marks: [[w.aarav, null]], requestId: 'req-1' });
    expect(t.marks[0].marks).toBeNull();
    await expect(f.makeTest(w.JEE1, w.tA, { requestId: 'req-1' })).rejects.toMatchObject({ code: 11000 });
    await f.makeTest(w.JEE1, w.tA, { requestId: undefined });
    await f.makeTest(w.JEE1, w.tA, { requestId: undefined });
  });

  test('MonthlyRemark is unique on studentId + month and rejects month 2026-13', async () => {
    const w = await f.makeTeachingSetup();
    await f.makeRemark(w.aarav, w.JEE1, '2026-12', 'Good focus', w.tA);
    await expect(f.makeRemark(w.aarav, w.JEE1, '2026-12', 'Again', w.tA))
      .rejects.toMatchObject({ code: 11000 });
    const bad = new MonthlyRemark({ studentId: w.diya._id, batchId: w.JEE1._id, centreId: w.A._id, month: '2026-13', text: 'x', updatedBy: w.tA._id });
    expect(bad.validateSync().errors.month).toBeDefined();
  });

  test('MessageLog rejects kind sms, accepts status queued, requestId unique when set', async () => {
    const w = await f.makeTeachingSetup();
    const base = {
      kind: 'weekly', studentId: w.aarav._id, batchId: w.JEE1._id, centreId: w.A._id, period: '2026-12-14',
      channel: 'whatsapp_manual', to: '9876500001', text: 'Hello', status: 'sent', at: new Date(), requestId: 'msg-1',
    };
    expect(new MessageLog({ ...base, kind: 'sms' }).validateSync().errors.kind).toBeDefined();
    expect(new MessageLog({ ...base, status: 'queued' }).validateSync()).toBeUndefined();
    await MessageLog.create(base);
    await expect(MessageLog.create({ ...base, to: '9876500009' })).rejects.toMatchObject({ code: 11000 });
  });

  test('makeTeachingSetup returns the documented world', async () => {
    const w = await f.makeTeachingSetup();
    expect(String(w.JEE1.coachingTeacherId)).toBe(String(w.tA._id));
    expect(w.aarav.admittedAt).toBe('2026-12-01');
    expect(w.diya.admittedAt).toBe('2026-12-01');
    expect(w.kabir.admittedAt).toBe('2026-12-01');
    expect(w.ishaan.admittedAt).toBe('2026-12-16');
    expect(w.zoya.admittedAt).toBeNull();
  });

  test('expectNoPrivateData passes clean data and throws on a phone field', () => {
    expect(() => expectNoPrivateData({ students: [{ name: 'A' }] })).not.toThrow();
    expect(() => expectNoPrivateData({ parentPhone: '9' })).toThrow();
  });
});
