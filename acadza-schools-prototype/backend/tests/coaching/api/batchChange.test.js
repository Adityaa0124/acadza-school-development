const request = require('supertest');
const crypto = require('node:crypto');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeOwner, makeTeacher, makeBatch, makeSettings } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Fee, Payment } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const fail = (r, status, code) => { expect(r.status).toBe(status); expect(r.body.code).toBe(code); };
const registerBody = (batch) => ({ name: 'Rahul Verma', grade: '12', parentName: 'Meera Verma', parentRelation: 'Mother', parentPhone: '9876541023', batchId: String(batch._id), instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' }], requestId: crypto.randomUUID() });
const change = (user, studentId, body) => request(app).post(`/api/v1/students/${studentId}/change-batch`).set(authHeader(user)).send(body);
const pay = (user, feeId, amount) => request(app).post(`/api/v1/fees/${feeId}/payments`).set(authHeader(user)).send({ amount, paidOn: '2026-12-17', method: 'cash', requestId: crypto.randomUUID() });

// Two batches in centre A (2026-27), Rahul registered in A1 at 120000.
async function setup() {
  const a = await makeCentre({ name: 'Centre A' });
  const staffA = await makeStaff(a);
  const a1 = await makeBatch(a, { name: 'A1', standardFee: 120000 });
  const a2 = await makeBatch(a, { name: 'A2', standardFee: 150000 });
  const reg = await request(app).post('/api/v1/students').set(authHeader(staffA)).send(registerBody(a1));
  return { a, staffA, a1, a2, studentId: reg.body.data.student._id, feeId: reg.body.data.enrolment.fee._id };
}

test('staff moves an awaiting student in their centre; fee, course fee and instalments do not change', async () => {
  const { staffA, a2, studentId, feeId } = await setup();
  const before = await Fee.findById(feeId).lean();
  const r = await change(staffA, studentId, { batchId: String(a2._id), reason: 'Timing clash' });
  expect(r.status).toBe(200);
  expect(JSON.stringify(r.body)).not.toContain('requestId');
  expect(r.body.data.student.batchId).toBe(String(a2._id));
  const fee = await Fee.findById(feeId).lean();
  expect(String(fee.batchId)).toBe(String(a2._id));
  expect(fee.courseFee).toBe(120000);
  expect(fee.instalments).toEqual(before.instalments);
  const history = (await request(app).get(`/api/v1/students/${studentId}`).set(authHeader(staffA))).body.data.student.history;
  expect(history.at(-1).text).toMatch(/^Batch changed from A1 \(Centre A\) to A2 \(Centre A\): Timing clash/);
});

test('the first payment after a move admits the student in the new batch', async () => {
  const { staffA, a2, feeId } = await setup();
  await change(staffA, (await Fee.findById(feeId).lean()).studentId, { batchId: String(a2._id) }).expect(200);
  await pay(staffA, feeId, 40000).expect(201);
  const fee = await Fee.findById(feeId).lean();
  expect(String(fee.admittedBatchId)).toBe(String(a2._id));
});

test('an admitted student moved later keeps the admission in the batch where it was counted', async () => {
  const { staffA, a1, a2, studentId, feeId } = await setup();
  await pay(staffA, feeId, 40000).expect(201);
  const before = await Fee.findById(feeId).lean();
  await change(staffA, studentId, { batchId: String(a2._id) }).expect(200);
  const fee = await Fee.findById(feeId).lean();
  expect(String(fee.admittedBatchId)).toBe(String(a1._id));
  expect(fee.admittedAt).toBe('2026-12-17');
  expect(fee.admissionForm.snapshot).toEqual(before.admissionForm.snapshot);
  const owner = await makeOwner();
  const dash = await request(app).get('/api/v1/dashboard?month=2026-12').set(authHeader(owner));
  const rows = dash.body.data.byBatch;
  expect(rows.find(r => r.batchId === String(a1._id)).admitted).toBe(1);
  expect(rows.find(r => r.batchId === String(a2._id)).admitted).toBe(0);
  const b1 = await request(app).get(`/api/v1/batches/${a1._id}`).set(authHeader(owner));
  expect(b1.body.data.batch).toMatchObject({ admittedCount: 1, studentCount: 0 });
  const b2 = await request(app).get(`/api/v1/batches/${a2._id}`).set(authHeader(owner));
  expect(b2.body.data.batch).toMatchObject({ admittedCount: 0, studentCount: 1 });
});

test('centre and role scoping: other centre staff and teachers get 404 or 403, owner may move across centres', async () => {
  const { a, staffA, a2, studentId, feeId } = await setup();
  await pay(staffA, feeId, 40000).expect(201);
  const b = await makeCentre({ name: 'Centre B' });
  const staffB = await makeStaff(b);
  const b1 = await makeBatch(b, { name: 'B1', standardFee: 120000 });
  fail(await change(staffA, studentId, { batchId: String(b1._id) }), 404, 'NOT_FOUND');
  fail(await change(staffB, studentId, { batchId: String(a2._id) }), 404, 'NOT_FOUND');
  fail(await change(await makeTeacher(), studentId, { batchId: String(a2._id) }), 403, 'FORBIDDEN');
  const owner = await makeOwner();
  expect((await change(owner, studentId, { batchId: String(b1._id) })).status).toBe(200);
  expect((await request(app).get(`/api/v1/students/${studentId}`).set(authHeader(staffA))).status).toBe(404);
  const profileB = await request(app).get(`/api/v1/students/${studentId}`).set(authHeader(staffB));
  expect(profileB.status).toBe(200);
  expect(profileB.body.data.enrolments[0].summary).toMatchObject({ paid: 40000, pending: 80000 });
  const payments = await Payment.find({ feeId }).lean();
  expect(payments.every(p => String(p.centreId) === String(a._id))).toBe(true);
});

test('same batch, next-year batch, inactive batch and courseFee in the body are rejected', async () => {
  const { a, staffA, a1, a2, studentId } = await setup();
  fail(await change(staffA, studentId, { batchId: String(a1._id) }), 422, 'BATCH_SAME');
  const next = await makeBatch(a, { name: 'A27', academicYear: '2027-28', standardFee: 135000 });
  fail(await change(staffA, studentId, { batchId: String(next._id) }), 422, 'ACADEMIC_YEAR_MISMATCH');
  const inactive = await makeBatch(a, { name: 'A3 closed', isActive: false });
  fail(await change(staffA, studentId, { batchId: String(inactive._id) }), 422, 'BATCH_INACTIVE');
  const bad = await change(staffA, studentId, { batchId: String(a2._id), courseFee: 1 });
  expect(bad.status).toBe(400);
});

test('after a move, payments still work on the same fee and pending is unchanged', async () => {
  const { staffA, a2, studentId, feeId } = await setup();
  await change(staffA, studentId, { batchId: String(a2._id) }).expect(200);
  const r = await pay(staffA, feeId, 40000);
  expect(r.status).toBe(201);
  expect(r.body.data.enrolment.summary.pending).toBe(80000);
});

test('concurrent continuation and batch change keep student and current fee in the same batch', async () => { const { a, staffA, a2, studentId, feeId } = await setup(); await pay(staffA, feeId, 120000).expect(201); clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z')); const later = await makeBatch(a, { name: 'Later', academicYear: '2027-28', standardFee: 135000 }); const [move, continuation] = await Promise.all([change(staffA, studentId, { batchId: String(a2._id) }), request(app).post(`/api/v1/students/${studentId}/enrolments`).set(authHeader(staffA)).send({ batchId: String(later._id), instalments: [{ amount: 135000, dueDate: '2027-04-10' }] })]); expect(continuation.status).toBe(201); expect([200, 422, 409]).toContain(move.status); const student = await require('../../../coaching/models').Student.findById(studentId).lean(); const fee = await Fee.findById(student.currentFeeId).lean(); expect(String(student.batchId)).toBe(String(fee.batchId)); expect(String(student.batchId)).toBe(String(later._id)); expect(JSON.stringify(move.body)).not.toContain('requestId'); });

test('a moved student is on the new batch roster only from the move date', async () => {
  const { rosterFor } = require('../../../coaching/services/teachingScope');
  clock.now.mockReturnValue(new Date('2026-12-15T06:30:00.000Z'));
  const { staffA, a2, studentId, feeId } = await setup();
  await request(app).post(`/api/v1/fees/${feeId}/payments`).set(authHeader(staffA)).send({ amount: 40000, paidOn: '2026-12-15', method: 'cash', requestId: crypto.randomUUID() }).expect(201);
  clock.now.mockReturnValue(new Date('2026-12-18T06:30:00.000Z'));
  await change(staffA, studentId, { batchId: String(a2._id) }).expect(200);
  expect(await rosterFor(a2, '2026-12-15')).toHaveLength(0);
  expect((await rosterFor(a2, '2026-12-18')).map((s) => String(s._id))).toEqual([studentId]);
});

test('a backdated admission after a move: the old batch keeps the student before the move, the new batch only from it', async () => {
  const { rosterFor } = require('../../../coaching/services/teachingScope');
  clock.now.mockReturnValue(new Date('2026-12-15T06:30:00.000Z'));
  const { staffA, a1, a2, studentId, feeId } = await setup();
  clock.now.mockReturnValue(new Date('2026-12-18T06:30:00.000Z'));
  await change(staffA, studentId, { batchId: String(a2._id) }).expect(200);
  await request(app).post(`/api/v1/fees/${feeId}/payments`).set(authHeader(staffA)).send({ amount: 40000, paidOn: '2026-12-14', method: 'cash', requestId: crypto.randomUUID() }).expect(201);
  const ids = async (batch, date) => (await rosterFor(batch, date)).map((s) => String(s._id));
  expect(await ids(a2, '2026-12-15')).toEqual([]);
  expect(await ids(a1, '2026-12-15')).toEqual([studentId]);
  expect(await ids(a1, '2026-12-18')).toEqual([]);
  expect(await ids(a2, '2026-12-18')).toEqual([studentId]);
});
