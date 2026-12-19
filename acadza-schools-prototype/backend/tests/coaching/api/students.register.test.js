const request = require('supertest');
const crypto = require('node:crypto');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeBatch } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Student, Fee, Counter } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');
let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(() => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });
const body = (batch, over = {}) => ({ name: 'Rahul Verma', grade: '12', parentName: 'Meera Verma', parentRelation: 'Mother', parentPhone: '9876541023', batchId: String(batch._id), instalments: [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' }], requestId: crypto.randomUUID(), ...over });
test('registers with fee and validates inputs', async () => { const centre = await makeCentre(); const staff = await makeStaff(centre); const batch = await makeBatch(centre); const post = (b) => request(app).post('/api/v1/students').set(authHeader(staff)).send(b); const r = await post(body(batch)); expect(r.status).toBe(201); expect(r.body.data.student.regNo).toBe('2026-0001'); expect(r.body.data.enrolment.summary.pending).toBe(120000); expect(r.body.data.enrolment.fee.hasAdmissionForm).toBe(false); expect((await post(body(batch, { centreId: String(centre._id) }))).status).toBe(400); expect((await post(body(batch, { parentPhone: '12345' }))).status).toBe(400); expect((await post(body(batch, { dob: '2027-01-01' }))).status).toBe(400); });
test('concurrency generates unique numbers', async () => { const centre = await makeCentre(); const staff = await makeStaff(centre); const batch = await makeBatch(centre); const rs = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/v1/students').set(authHeader(staff)).send(body(batch)))); expect(rs.map(r => r.status)).toEqual(Array(10).fill(201)); expect(rs.map(r => r.body.data.student.regNo).sort()).toEqual(Array.from({ length: 10 }, (_, i) => `2026-${String(i + 1).padStart(4, '0')}`)); expect((await Counter.findById('regNo:2026')).seq).toBe(10); });
test('concurrent duplicate request is saved once', async () => { const centre = await makeCentre(); const staff = await makeStaff(centre); const batch = await makeBatch(centre); const b = body(batch); const rs = await Promise.all([1, 2].map(() => request(app).post('/api/v1/students').set(authHeader(staff)).send(b))); expect(rs.map(r => r.status).sort()).toEqual([201, 409]); expect(rs.find(r => r.status === 409).body.code).toBe('ALREADY_SAVED'); expect(await Student.countDocuments()).toBe(1); expect(await Fee.countDocuments()).toBe(1); });
test('numbering, scopes, validation and discounts', async () => {
  const { makeOwner, makeTeacher, makeStudentWithFee } = require('../helpers/factories');
  const a = await makeCentre(); const b = await makeCentre(); const staff = await makeStaff(a); const owner = await makeOwner(); const teacher = await makeTeacher(); const noCentre = await makeStaff(null); const batch = await makeBatch(a); const other = await makeBatch(b); const inactive = await makeBatch(a, { isActive: false });
  const post = (user, data) => request(app).post('/api/v1/students').set(authHeader(user)).send(data);
  expect((await post(staff, body(other))).status).toBe(404); expect((await post(staff, body(inactive))).body.code).toBe('BATCH_INACTIVE'); expect((await post(teacher, body(batch))).status).toBe(403); expect((await post(noCentre, body(batch))).body.code).toBe('NO_CENTRE');
  for (const key of ['regNo', 'admittedAt', 'courseFee']) expect((await post(staff, body(batch, { [key]: 'x' }))).status).toBe(400);
  const bad = body(batch, { instalments: [{ amount: 110000, dueDate: '2026-12-17' }] }); expect((await post(staff, bad)).body.code).toBe('INSTALMENT_SUM_MISMATCH'); expect(await Student.countDocuments()).toBe(0); expect(await Counter.countDocuments()).toBe(0);
  await makeStudentWithFee(batch); let r = await post(staff, body(batch, { parentPhone: '+91 98765 41023' })); expect(r.body.data.student.parentPhone).toBe('9876541023'); expect(r.body.data.warnings[0].count).toBe(1); expect(r.body.data.student.currentFeeId).toBe(r.body.data.enrolment.fee._id); expect(r.body.data.student.history).toHaveLength(1); expect(JSON.stringify(r.body.data.enrolment.fee)).not.toMatch(/snapshot|paymentSeq/);
  r = await post(staff, body(batch)); expect(r.body.data.student.regNo).toBe('2026-0002'); const next = await makeBatch(a, { academicYear: '2027-28' }); expect((await post(staff, body(next))).body.data.student.regNo).toBe('2027-0001');
  const discount = { amount: 20000, reason: 'Sibling' }; const instalments = [{ amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 20000, dueDate: '2027-02-17' }]; r = await post(staff, body(batch, { discount })); expect(r.body.data.enrolment.fee.discount.status).toBe('pending'); expect(r.body.data.enrolment.summary.discountPending).toBe(20000); r = await post(owner, body(batch, { discount, instalments })); expect(r.body.data.enrolment.summary.payable).toBe(100000); expect((await post(owner, body(batch, { discount: { amount: 120000, reason: 'x' } }))).body.code).toBe('DISCOUNT_TOO_LARGE');
  const duplicate = body(batch); expect((await post(staff, duplicate)).status).toBe(201); expect((await post(staff, duplicate)).body.code).toBe('ALREADY_SAVED'); const missing = body(batch); delete missing.requestId; expect((await post(staff, missing)).status).toBe(400);
});


test('phone warnings are scoped for staff and across centres for the owner', async () => {
  const { makeOwner, makeStudentWithFee } = require('../helpers/factories');
  const a = await makeCentre(); const b = await makeCentre();
  const batchA = await makeBatch(a); const batchB = await makeBatch(b);
  await makeStudentWithFee(batchB);
  const staff = await makeStaff(a); const owner = await makeOwner();
  const check = user => request(app).get('/api/v1/students/phone-check?phone=9876541023').set(authHeader(user));
  const staffCheck = await check(staff); expect(staffCheck.body.data.matches).toHaveLength(0); expect(staffCheck.body.data).not.toHaveProperty('otherCentreCount');
  expect((await check(owner)).body.data.matches).toHaveLength(1);
  const post = user => request(app).post('/api/v1/students').set(authHeader(user)).send(body(batchA));
  const staffReg = await post(staff); expect(staffReg.status).toBe(201); expect(staffReg.body.data.warnings).toEqual([]);
  const ownerReg = await post(owner); expect(ownerReg.status).toBe(201); expect(ownerReg.body.data.warnings[0].count).toBe(2);
});
