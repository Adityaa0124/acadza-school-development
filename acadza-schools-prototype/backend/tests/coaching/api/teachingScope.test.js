const mongoose = require('mongoose');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const s = require('../../../coaching/services/teachingScope');
const { Batch } = require('../../../coaching/models');

beforeAll(async () => { await connectTestDb(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const actor = (user) => ({ id: String(user._id), role: user.role, centreId: user.centreId ? String(user.centreId) : null });
const expectCode = async (promise, status, code) => {
  await expect(promise).rejects.toMatchObject({ status, code });
};

test('teacher sees only own batch', async () => {
  const w = await f.makeTeachingSetup();
  await expect(s.loadTeachingBatch(actor(w.tA), w.JEE1._id)).resolves.toMatchObject({ _id: w.JEE1._id });
  await expectCode(s.loadTeachingBatch(actor(w.tA), w.NEET1._id), 404, 'NOT_FOUND');
});

test('reassigning a batch removes the old teacher access at once', async () => {
  const w = await f.makeTeachingSetup();
  await Batch.updateOne({ _id: w.JEE1._id }, { coachingTeacherId: w.tB._id });
  await expectCode(s.loadTeachingBatch(actor(w.tA), w.JEE1._id), 404, 'NOT_FOUND');
  await expect(s.loadTeachingBatch(actor(w.tB), w.JEE1._id)).resolves.toMatchObject({ _id: w.JEE1._id });
});

test('staff: own centre only; staff without centre is 403 NO_CENTRE; owner sees all', async () => {
  const w = await f.makeTeachingSetup();
  await expect(s.loadTeachingBatch(actor(w.sA), w.JEE1._id)).resolves.toBeTruthy();
  await expectCode(s.loadTeachingBatch(actor(w.sA), w.NEET1._id), 404, 'NOT_FOUND');
  await expectCode(s.loadTeachingBatch({ id: String(w.sA._id), role: 'staff', centreId: null }, w.JEE1._id), 403, 'NO_CENTRE');
  await expect(s.loadTeachingBatch(actor(w.owner), w.JEE1._id)).resolves.toBeTruthy();
  await expect(s.loadTeachingBatch(actor(w.owner), w.NEET1._id)).resolves.toBeTruthy();
});

test('a non-existent batch id is 404', async () => {
  const w = await f.makeTeachingSetup();
  await expectCode(s.loadTeachingBatch(actor(w.owner), new mongoose.Types.ObjectId()), 404, 'NOT_FOUND');
});

test('teachingBatchFilter limits Batch.find per role', async () => {
  const w = await f.makeTeachingSetup();
  const names = async (user) => (await Batch.find(s.teachingBatchFilter(actor(user))).lean()).map((b) => b.name);
  expect(await names(w.tA)).toEqual(['JEE Batch 1']);
  expect(await names(w.sB)).toEqual(['NEET Batch 1']);
  expect((await names(w.owner)).sort()).toEqual(['JEE Batch 1', 'NEET Batch 1']);
});

test('rosterFor lists admitted students on the date, names only', async () => {
  const w = await f.makeTeachingSetup();
  const roster = await s.rosterFor(w.JEE1, '2026-12-17');
  expect(roster.map((r) => r.name)).toEqual(['Aarav Sharma', 'Diya Verma', 'Ishaan Gupta', 'Kabir Singh']);
  roster.forEach((r) => expect(Object.keys(r).sort()).toEqual(['_id', 'name', 'regNo']));
});

test('rosterFor leaves out students admitted after the date', async () => {
  const w = await f.makeTeachingSetup();
  const roster = await s.rosterFor(w.JEE1, '2026-12-15');
  expect(roster.map((r) => r.name)).not.toContain('Ishaan Gupta');
});

test('rosterFor leaves out closed-never-paid students and keeps continuing students', async () => {
  const w = await f.makeTeachingSetup();
  await f.makeStudentWithFee(w.JEE1, { name: 'Closed Never', fee: { closedNeverPaid: true } });
  await f.makeAdmittedStudent(w.JEE1, { name: 'Continuing Student', admittedAt: '2025-06-10' });
  const names = (await s.rosterFor(w.JEE1, '2026-12-17')).map((r) => r.name);
  expect(names).not.toContain('Closed Never');
  expect(names).toContain('Continuing Student');
});

test('loadScopedStudent: owner/own-centre staff ok; other centre 404; teacher 403', async () => {
  const w = await f.makeTeachingSetup();
  await expect(s.loadScopedStudent(actor(w.sA), w.aarav._id)).resolves.toMatchObject({ _id: w.aarav._id });
  await expectCode(s.loadScopedStudent(actor(w.sB), w.aarav._id), 404, 'NOT_FOUND');
  await expectCode(s.loadScopedStudent(actor(w.tA), w.aarav._id), 403, 'FORBIDDEN');
});
