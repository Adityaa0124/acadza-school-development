const request = require('supertest');
const crypto = require('node:crypto');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeOwner, makeTeacher, makeBatch, makeSettings } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Fee, Student } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const fail = (r, status, code) => { expect(r.status).toBe(status); expect(r.body.code).toBe(code); };
const registerBody = (batch) => ({ name: 'Rahul Verma', grade: '11', parentName: 'Meera Verma', parentRelation: 'Mother', parentPhone: '9876541023', batchId: String(batch._id), instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' }], requestId: crypto.randomUUID() });
const enrol = (user, studentId, body) => request(app).post(`/api/v1/students/${studentId}/enrolments`).set(authHeader(user)).send(body);
const cont = (batch, over = {}) => ({ batchId: String(batch._id), instalments: [{ amount: batch.standardFee, dueDate: '2027-04-10' }], ...over });
const pay = (user, feeId, amount, paidOn) => request(app).post(`/api/v1/fees/${feeId}/payments`).set(authHeader(user)).send({ amount, paidOn, method: 'cash', requestId: crypto.randomUUID() });

// Rahul registered in a Class 11 batch (2026-27) and admitted with 40000 paid today.
async function setup(settle = true) {
  const centre = await makeCentre({ name: 'Centre A' });
  const staff = await makeStaff(centre);
  const b26 = await makeBatch(centre, { name: 'JEE Batch 11', academicYear: '2026-27', grade: '11', standardFee: 120000 });
  const b27 = await makeBatch(centre, { name: 'JEE Batch 12', academicYear: '2027-28', grade: '12', standardFee: 135000 });
  const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send(registerBody(b26));
  expect(reg.status).toBe(201);
  expect(JSON.stringify(reg.body)).not.toContain('requestId');
  const studentId = reg.body.data.student._id;
  const oldFeeId = reg.body.data.enrolment.fee._id;
  await pay(staff, oldFeeId, 40000, '2026-12-17').expect(201);
  if (settle) await pay(staff, oldFeeId, 80000, '2026-12-17').expect(201);
  clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z')); // next year is open
  return { centre, staff, b26, b27, studentId, oldFeeId, regNo: reg.body.data.student.regNo };
}

test('continuation gives the same student a new batch and a new fee for the next year', async () => {
  const { staff, b27, studentId, regNo } = await setup();
  const r = await enrol(staff, studentId, cont(b27));
  expect(r.status).toBe(201);
  const { student, enrolment } = r.body.data;
  expect(student.regNo).toBe(regNo);
  expect(student.batchId).toBe(String(b27._id));
  expect(student.grade).toBe('12');
  expect(student.currentFeeId).toBe(enrolment.fee._id);
  expect(enrolment.fee.kind).toBe('continuation');
  expect(enrolment.fee.courseFee).toBe(135000);
  expect(enrolment.summary.status).toBe('continuing');
  expect(student.admittedAt).toBe('2026-12-17');
});

test('next year cannot be opened before 1 April of its start year (IST), for continuation and restart', async () => {
  const { centre, staff, b27, studentId } = await setup();
  clock.now.mockReturnValue(new Date('2027-03-31T18:00:00.000Z')); // 31/03/2027 23:30 IST
  const r = await enrol(staff, studentId, cont(b27));
  fail(r, 422, 'NEXT_YEAR_NOT_OPEN');
  expect(r.body.message).toBe('Next year opens on 01/04/2027.');
  const old = await makeBatch(centre, { academicYear: '2026-27', standardFee: 120000 });
  const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send(registerBody(old)).expect(201);
  fail(await request(app).post(`/api/v1/students/${reg.body.data.student._id}/enrolments/restart-admission`).set(authHeader(staff)).send(cont(b27)), 422, 'NEXT_YEAR_NOT_OPEN');
  clock.now.mockReturnValue(new Date('2027-03-31T18:30:00.000Z')); // 01/04/2027 00:00 IST
  expect((await enrol(staff, studentId, cont(b27))).status).toBe(201);
});

test('the earlier fee, its payments and its admission form stay as they were', async () => {
  const { staff, b27, studentId, oldFeeId } = await setup();
  const before = JSON.stringify(await Fee.findById(oldFeeId).lean());
  expect((await enrol(staff, studentId, cont(b27))).status).toBe(201);
  const after = await Fee.findById(oldFeeId).lean();
  expect(after.paymentSeq).toBe(JSON.parse(before).paymentSeq + 1);
  after.paymentSeq -= 1;
  expect(JSON.stringify(after)).toBe(before);
  expect(JSON.parse(before).academicYear).toBe('2026-27');
});

test('student profile lists both years and the old year is settled', async () => {
  const { staff, b27, studentId } = await setup();
  await enrol(staff, studentId, cont(b27)).expect(201);
  const r = await request(app).get(`/api/v1/students/${studentId}`).set(authHeader(staff));
  expect(r.body.data.enrolments).toHaveLength(2);
  expect(r.body.data.enrolments[0].fee.academicYear).toBe('2027-28');
  expect(r.body.data.enrolments[1].summary.pending).toBe(0);
});

test('student list still shows the student as admitted, with status continuing', async () => {
  const { staff, b27, studentId } = await setup();
  await enrol(staff, studentId, cont(b27)).expect(201);
  const admitted = await request(app).get('/api/v1/students?status=admitted').set(authHeader(staff));
  expect(admitted.body.data.students[0].status).toBe('continuing');
  const awaiting = await request(app).get('/api/v1/students?status=awaiting_payment').set(authHeader(staff));
  expect(awaiting.body.data.students).toHaveLength(0);
});

test('same or earlier year is rejected, and a second enrolment for the same year is a conflict', async () => {
  const { centre, staff, b27, studentId } = await setup();
  const sameYear = await makeBatch(centre, { name: 'JEE Batch 11 B', academicYear: '2026-27', standardFee: 120000 });
  const older = await makeBatch(centre, { name: 'JEE Batch 10', academicYear: '2025-26', standardFee: 100000 });
  fail(await enrol(staff, studentId, cont(sameYear)), 422, 'ACADEMIC_YEAR_NOT_LATER');
  fail(await enrol(staff, studentId, cont(older)), 422, 'ACADEMIC_YEAR_NOT_LATER');
  await enrol(staff, studentId, cont(b27)).expect(201);
  const another = await makeBatch(centre, { name: 'JEE Batch 12 B', academicYear: '2027-28', standardFee: 135000 });
  fail(await enrol(staff, studentId, cont(another)), 409, 'ENROLMENT_EXISTS');
});

test('a year between two existing years is rejected when a later year is already on file', async () => {
  const { centre, staff, b27, studentId } = await setup();
  const b28 = await makeBatch(centre, { name: 'JEE Batch 13', academicYear: '2028-29', standardFee: 150000 });
  clock.now.mockReturnValue(new Date('2028-04-02T06:30:00.000Z'));
  await enrol(staff, studentId, cont(b28)).expect(201);
  fail(await enrol(staff, studentId, cont(b27)), 422, 'ACADEMIC_YEAR_NOT_LATER');
});

test('staff of another centre and teachers cannot enrol', async () => {
  const { staff, b27, studentId } = await setup();
  const other = await makeCentre({ name: 'Centre B' });
  const staffB = await makeStaff(other);
  const batchB = await makeBatch(other, { name: 'B JEE 12', academicYear: '2027-28', standardFee: 135000 });
  fail(await enrol(staffB, studentId, cont(b27)), 404, 'NOT_FOUND');
  fail(await enrol(staff, studentId, cont(batchB)), 404, 'NOT_FOUND');
  fail(await enrol(await makeTeacher(), studentId, cont(b27)), 403, 'FORBIDDEN');
});

test('a continuation is not a new admission: no admission form, not counted', async () => {
  const { staff, b27, studentId } = await setup();
  const owner = await makeOwner();
  const contFeeId = (await enrol(staff, studentId, cont(b27))).body.data.enrolment.fee._id;
  clock.now.mockReturnValue(new Date('2027-04-12T06:30:00.000Z'));
  const paid = await pay(staff, contFeeId, 45000, '2027-04-12');
  expect(paid.status).toBe(201);
  expect(paid.body.data.admitted).toBe(false);
  const fee = await Fee.findById(contFeeId).lean();
  expect(fee.admittedAt).toBeNull();
  expect(fee.admissionForm.snapshot).toBeNull();
  fail(await request(app).get(`/api/v1/fees/${contFeeId}/admission-form`).set(authHeader(owner)), 409, 'NOT_AN_ADMISSION');
  const april = await request(app).get('/api/v1/dashboard?month=2027-04').set(authHeader(owner));
  expect(april.body.data.admissions.admitted).toBe(0);
  expect(april.body.data.byBatch.find(r => r.batchId === String(b27._id)).admitted).toBe(0);
  const december = await request(app).get('/api/v1/dashboard?month=2026-12').set(authHeader(owner));
  expect(december.body.data.admissions.admitted).toBe(1);
});

test('the continuation fee shows in dues once its instalment is past due', async () => {
  const { staff, b27, studentId } = await setup();
  const contFeeId = (await enrol(staff, studentId, cont(b27))).body.data.enrolment.fee._id;
  clock.now.mockReturnValue(new Date('2027-04-12T06:30:00.000Z'));
  const owner = await makeOwner();
  const dues = await request(app).get('/api/v1/dues').set(authHeader(owner));
  expect(JSON.stringify(dues.body.data)).toContain(contFeeId);
});

test('the settled old fee rejects overpayment after a continuation', async () => {
  const { staff, b27, studentId, oldFeeId } = await setup();
  await enrol(staff, studentId, cont(b27)).expect(201);
  const r = await pay(staff, oldFeeId, 40000, '2027-04-02');
  expect(r.status).toBe(422);
  expect(r.body.code).toBe('AMOUNT_EXCEEDS_PENDING');
  expect(await Student.countDocuments()).toBe(1);
});

test('profile scopes historical fees after a continuation across centres', async () => { const { studentId, oldFeeId } = await setup(); const owner = await makeOwner(); const b = await makeCentre({ name: 'Centre B' }); const staff = await makeStaff(b); const batch = await makeBatch(b, { academicYear: '2027-28', standardFee: 135000 }); await enrol(owner, studentId, cont(batch)).expect(201); const r = await request(app).get(`/api/v1/students/${studentId}`).set(authHeader(staff)); expect(r.status).toBe(200); expect(JSON.stringify(r.body)).not.toContain(oldFeeId); expect(r.body.data.enrolments).toHaveLength(1); });

test('concurrent continuations cannot leave the current year behind', async () => { const { centre, staff, b27, studentId } = await setup(); const b28 = await makeBatch(centre, { name: 'Later', academicYear: '2028-29', standardFee: 150000 }); const results = await Promise.all([enrol(staff, studentId, cont(b27)), enrol(staff, studentId, cont(b28))]); expect(results.some(r => r.status === 201)).toBe(true); const student = await Student.findById(studentId).lean(); expect(results.some(r => r.status === 201 && r.body.data.enrolment.fee.academicYear === (student.currentFeeId && (String(student.currentFeeId) === r.body.data.enrolment.fee._id ? r.body.data.enrolment.fee.academicYear : '')))).toBe(true); });

test('student responses omit requestId', async () => { const { staff, b27, studentId } = await setup(); const profile = await request(app).get(`/api/v1/students/${studentId}`).set(authHeader(staff)); const update = await request(app).patch(`/api/v1/students/${studentId}`).set(authHeader(staff)).send({ name: 'Changed' }); const continuation = await enrol(staff, studentId, cont(b27)); for (const r of [profile, update, continuation]) { expect(r.status).toBeLessThan(300); expect(JSON.stringify(r.body)).not.toContain('requestId'); } });


test('awaiting-payment student cannot continue and no fee is created', async () => {
  const centre = await makeCentre(); const staff = await makeStaff(centre);
  const oldBatch = await makeBatch(centre, { academicYear: '2026-27', standardFee: 120000 });
  const nextBatch = await makeBatch(centre, { academicYear: '2027-28', standardFee: 135000 });
  const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send(registerBody(oldBatch)).expect(201);
  const studentId = reg.body.data.student._id;
  clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z'));
  fail(await enrol(staff, studentId, cont(nextBatch)), 422, 'NOT_ADMITTED');
  expect(await Fee.countDocuments({ studentId })).toBe(1);
});

test('pending earlier fee blocks continuation with amount and year', async () => { const { staff, b27, studentId, oldFeeId } = await setup(false); await pay(staff, oldFeeId, 75000, '2027-04-02').expect(201); const r = await enrol(staff, studentId, cont(b27)); expect(r.status).toBe(422); expect(r.body).toMatchObject({ code: 'EARLIER_FEE_PENDING', message: '₹5,000 pending from 2026-27. Collect it first.' }); });
test('unpaid admission can restart in a later year', async () => { const centre = await makeCentre(); const staff = await makeStaff(centre); const old = await makeBatch(centre, { academicYear: '2026-27', standardFee: 120000 }); const next = await makeBatch(centre, { academicYear: '2027-28', standardFee: 135000 }); const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send(registerBody(old)).expect(201); const id = reg.body.data.student._id; const feeId = reg.body.data.enrolment.fee._id; clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z')); const r = await request(app).post(`/api/v1/students/${id}/enrolments/restart-admission`).set(authHeader(staff)).send(cont(next)).expect(201); expect(r.body.data.student.regNo).toBe(reg.body.data.student.regNo); expect(r.body.data.enrolment.fee.kind).toBe('admission'); const profile = await request(app).get(`/api/v1/students/${id}`).set(authHeader(staff)); expect(profile.body.data.enrolments.find(e => e.fee._id === feeId).summary).toMatchObject({ status: 'closed_never_paid', pending: 0 }); expect((await pay(staff, feeId, 500, '2027-04-02')).body.code).toBe('FEE_CLOSED'); });
test('partial admission cannot restart without owner refund or carry-over rule', async () => { const centre = await makeCentre(); const staff = await makeStaff(centre); const old = await makeBatch(centre, { academicYear: '2026-27', standardFee: 120000 }); const next = await makeBatch(centre, { academicYear: '2027-28', standardFee: 135000 }); const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send(registerBody(old)).expect(201); await pay(staff, reg.body.data.enrolment.fee._id, 500, '2026-12-17').expect(201); clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z')); const r = await request(app).post(`/api/v1/students/${reg.body.data.student._id}/enrolments/restart-admission`).set(authHeader(staff)).send(cont(next)); fail(r, 422, 'REFUND_OR_CARRY_OVER_REQUIRED'); });

test('restart: an admitted student is 422 ALREADY_ADMITTED', async () => {
  const { staff, b27, studentId } = await setup();
  fail(await request(app).post(`/api/v1/students/${studentId}/enrolments/restart-admission`).set(authHeader(staff)).send(cont(b27)), 422, 'ALREADY_ADMITTED');
});

test('restart: the closed fee is left out of dues, dashboard totals and counts, and discount requests', async () => {
  const centre = await makeCentre(); const staff = await makeStaff(centre); const owner = await makeOwner();
  const old = await makeBatch(centre, { academicYear: '2026-27', standardFee: 120000 });
  const next = await makeBatch(centre, { academicYear: '2027-28', standardFee: 135000 });
  const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send({ ...registerBody(old), discount: { amount: 10000, reason: 'Merit' } }).expect(201);
  const closedFeeId = reg.body.data.enrolment.fee._id;
  clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z'));
  await request(app).post(`/api/v1/students/${reg.body.data.student._id}/enrolments/restart-admission`).set(authHeader(staff)).send(cont(next)).expect(201);
  expect(JSON.stringify((await request(app).get('/api/v1/dues').set(authHeader(owner))).body.data)).not.toContain(closedFeeId);
  const fees = (await request(app).get('/api/v1/dashboard?month=2027-04').set(authHeader(owner))).body.data.fees;
  expect(fees).toMatchObject({ pendingTotal: 0, overdueTotal: 0, awaitingPaymentCount: 1, partPaidCount: 0 });
  expect((await request(app).get('/api/v1/fees/discount-requests').set(authHeader(owner))).body.data.requests).toEqual([]);
});

test('continuation: a pending or rejected discount does not clear the earlier fee; an approved one does', async () => {
  const { staff, b27, studentId, oldFeeId } = await setup(false);
  const owner = await makeOwner();
  const ask = () => request(app).post(`/api/v1/fees/${oldFeeId}/discount`).set(authHeader(staff)).send({ amount: 80000, reason: 'Scholarship' }).expect(200);
  await ask();
  fail(await enrol(staff, studentId, cont(b27)), 422, 'EARLIER_FEE_PENDING');
  await request(app).post(`/api/v1/fees/${oldFeeId}/discount/reject`).set(authHeader(owner)).expect(200);
  fail(await enrol(staff, studentId, cont(b27)), 422, 'EARLIER_FEE_PENDING');
  await ask();
  await request(app).post(`/api/v1/fees/${oldFeeId}/discount/approve`).set(authHeader(owner)).expect(200);
  expect((await enrol(staff, studentId, cont(b27))).status).toBe(201);
});

test('continuation: a part-paid, never admitted student is 422 NOT_ADMITTED', async () => {
  const centre = await makeCentre(); const staff = await makeStaff(centre);
  const old = await makeBatch(centre, { academicYear: '2026-27', standardFee: 120000 });
  const next = await makeBatch(centre, { academicYear: '2027-28', standardFee: 135000 });
  const reg = await request(app).post('/api/v1/students').set(authHeader(staff)).send(registerBody(old)).expect(201);
  await pay(staff, reg.body.data.enrolment.fee._id, 500, '2026-12-17').expect(201);
  clock.now.mockReturnValue(new Date('2027-04-02T06:30:00.000Z'));
  fail(await enrol(staff, reg.body.data.student._id, cont(next)), 422, 'NOT_ADMITTED');
});
