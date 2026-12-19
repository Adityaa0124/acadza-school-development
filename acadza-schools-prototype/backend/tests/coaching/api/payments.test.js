const crypto = require('node:crypto');
const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeOwner, makeTeacher, makeBatch, makeStudentWithFee, makePayment, makeSettings } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Fee, Student, Payment } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');
let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });
async function setup() { const centre = await makeCentre(); const batch = await makeBatch(centre); const { student, fee } = await makeStudentWithFee(batch); const staff = await makeStaff(centre, { name: 'Staff A' }); const owner = await makeOwner(); return { centre, batch, student, fee, staff, owner, url: `/api/v1/fees/${fee.id}/payments` }; }
const body = (over = {}) => ({ amount: 40000, paidOn: '2026-12-17', method: 'cash', requestId: crypto.randomUUID(), ...over });
const post = (s, b = body(), actor = s.staff) => request(app).post(s.url).set(authHeader(actor)).send(b);
test('first payment admits, freezes snapshot and records actor and history', async () => { const s = await setup(); const r = await post(s); expect(r.status).toBe(201); expect(r.body.data).toMatchObject({ admitted: true, enrolment: { summary: { status: 'admitted', pending: 80000 } }, payment: { recordedBy: { _id: s.staff.id } } }); expect(r.body.data.payment.createdAt).toBeTruthy(); const f = await Fee.findById(s.fee.id).lean(); const st = await Student.findById(s.student.id).lean(); expect(f.admittedAt).toBe('2026-12-17'); expect(st.admittedAt).toBe(f.admittedAt); expect(String(f.admittedBatchId)).toBe(s.batch.id); expect(String(f.admittedCentreId)).toBe(s.centre.id); expect(f.admissionForm.generatedAt).toBeTruthy(); expect(st.history.at(-1).text).toMatch(/\(admitted\)$/); expect(f.admissionForm.snapshot).toMatchObject({ coachingName: 'Test Coaching', regNo: s.student.regNo, centre: { name: s.centre.name }, batch: { name: s.batch.name }, academicYear: '2026-27', fee: { courseFee: 120000, pendingOnAdmission: 80000 }, firstPayment: { method: 'cash' } }); expect(f.admissionForm.snapshot.instalments).toHaveLength(3); });
test('partial and subsequent payments preserve snapshot and enforce pending', async () => { const s = await setup(); expect((await post(s, body({ amount: 25000 }))).body.data).toMatchObject({ admitted: false, enrolment: { summary: { pending: 95000, status: 'part_paid_not_admitted', admissionRemaining: 15000 } } }); expect((await Fee.findById(s.fee.id).lean()).admissionForm.snapshot).toBeNull(); expect((await post(s)).body.data.admitted).toBe(true); const before = (await Fee.findById(s.fee.id).lean()).admissionForm.snapshot; expect((await Fee.findById(s.fee.id).lean()).admissionForm.snapshot).toEqual(before); expect((await post(s, body({ amount: 55001 }))).body.code).toBe('AMOUNT_EXCEEDS_PENDING'); expect(await Payment.countDocuments()).toBe(2); expect((await post(s, body({ amount: 55000 }))).body.data.enrolment.summary.pending).toBe(0); expect((await post(s, body({ amount: 1 }))).body.code).toBe('AMOUNT_EXCEEDS_PENDING'); });
test('date rules and payment month', async () => { const s = await setup(); expect((await post(s, body({ paidOn: '2026-12-10' }))).status).toBe(201); expect((await post(s, body({ paidOn: '2026-12-09' }))).body.code).toBe('PAID_ON_TOO_OLD'); expect((await post(s, body({ paidOn: '1999-06-01' }), s.owner)).status).toBe(201); expect((await post(s, body({ paidOn: '2026-12-18' }), s.owner)).body.code).toBe('PAID_ON_IN_FUTURE'); expect((await post(s, body({ paidOn: '17/12/2026' }))).status).toBe(400); const t = await setup(); clock.now.mockReturnValue(new Date('2026-12-03T06:30:00.000Z')); expect((await post(t, body({ paidOn: '2026-11-30' }))).status).toBe(201); expect((await Fee.findById(t.fee.id)).admittedAt).toBe('2026-11-30'); });
test('strict input and scope', async () => { const s = await setup(); for (const bad of [{ amount: '40000' }, { amount: 40000.5 }, { amount: 0 }, { method: 'upi' }, { recordedBy: s.staff.id }, { status: 'valid' }, { requestId: undefined }, { requestId: '123e4567-e89b-12d3-a456-426614174000' }]) expect((await post(s, body(bad))).status).toBe(400); const other = await makeStaff(await makeCentre()); expect((await post(s, body(), other)).status).toBe(404); expect((await post(s, body(), await makeTeacher())).status).toBe(403); expect((await post(s, body(), s.owner)).status).toBe(201); expect((await request(app).get(s.url).set(authHeader(other))).status).toBe(404); });
test('cancelled payments excluded, list sorted and retries rejected', async () => { const s = await setup(); await makePayment(s.fee, { status: 'cancelled', recordedBy: s.staff.id }); const b = body({ amount: 40000, paidOn: '2026-12-16' }); expect((await post(s, b)).status).toBe(201); expect((await post(s, b)).body.code).toBe('ALREADY_SAVED'); expect((await post(s, body({ amount: 80000 }))).status).toBe(201); const r = await request(app).get(s.url).set(authHeader(s.staff)); expect(r.body.data.payments).toHaveLength(3); expect(r.body.data.payments[0].paidOn).toBe('2026-12-17'); expect(r.body.data.payments[0].recordedBy.name).toBe('Staff A'); });
test('continuation payment never admits or changes the original form', async () => { const s = await setup(); await Student.updateOne({ _id: s.student.id }, { admittedAt: '2026-06-10' }); await Fee.updateOne({ _id: s.fee.id }, { admittedAt: '2026-06-10', 'admissionForm.snapshot': { marker: 'original' } }); const f = await Fee.create({ studentId: s.student.id, centreId: s.centre.id, batchId: s.batch.id, academicYear: '2027-28', kind: 'continuation', courseFee: 120000, instalments: s.fee.instalments }); await Student.updateOne({ _id: s.student.id }, { currentFeeId: f.id }); s.url = `/api/v1/fees/${f.id}/payments`; const r = await post(s); expect(r.body.data).toMatchObject({ admitted: false, enrolment: { summary: { status: 'continuing', pending: 80000 } } }); const saved = await Fee.findById(f.id).lean(); expect(saved).toMatchObject({ admittedAt: null, admittedBatchId: null, admittedCentreId: null, admissionForm: { snapshot: null, generatedAt: null } }); const st = await Student.findById(s.student.id).lean(); expect(st.admittedAt).toBe('2026-06-10'); expect(st.history.at(-1).text).not.toContain('(admitted)'); expect((await Fee.findById(s.fee.id).lean()).admissionForm.snapshot).toEqual({ marker: 'original' }); });

test('a retry after paying the full balance remains idempotent', async () => { const s = await setup(); const b = body({ amount: 120000 }); expect((await post(s, b)).status).toBe(201); expect((await post(s, b)).body.code).toBe('ALREADY_SAVED'); expect(await Payment.countDocuments()).toBe(1); });

test('first instalment completion controls admission and month', async () => { const s = await setup(); const first = await post(s, body({ amount: 500, paidOn: '2026-11-30' }), s.owner); expect(first.body.data.enrolment.summary).toMatchObject({ status: 'part_paid_not_admitted', admissionRemaining: 39500 }); expect((await Fee.findById(s.fee.id)).admittedAt).toBeNull(); await post(s, body({ amount: 4500, paidOn: '2026-11-30' }), s.owner); const second = await post(s, body({ amount: 35000, paidOn: '2026-12-01' }), s.owner); expect(second.body.data.admitted).toBe(true); expect((await Fee.findById(s.fee.id)).admittedAt).toBe('2026-12-01'); const dashboard = await request(app).get('/api/v1/dashboard?month=2026-12').set(authHeader(s.owner)); expect(dashboard.body.data.admissions.admitted).toBe(1); });
test('overpaying the first instalment admits', async () => { const s = await setup(); expect((await post(s, body({ amount: 50000 }))).body.data.admitted).toBe(true); });
test('editing the first instalment to the paid amount admits', async () => { const s = await setup(); await post(s, body({ amount: 5000 })); const r = await request(app).put(`/api/v1/fees/${s.fee.id}/instalments`).set(authHeader(s.staff)).send({ instalments: [{ amount: 5000, dueDate: '2026-12-17' }, { amount: 115000, dueDate: '2027-01-17' }] }); expect(r.status).toBe(200); expect(r.body.data.enrolment.summary.status).toBe('admitted'); expect((await Fee.findById(s.fee.id)).admittedAt).toBe('2026-12-17'); });

test('a part-paid student is not counted and not on the teacher roster', async () => {
  const { rosterFor } = require('../../../coaching/services/teachingScope');
  const s = await setup();
  await post(s, body({ amount: 500 })).expect(201);
  const dashboard = (await request(app).get('/api/v1/dashboard?month=2026-12').set(authHeader(s.owner))).body.data;
  expect(dashboard.admissions.admitted).toBe(0);
  expect(dashboard.byBatch.find((r) => r.batchId === s.batch.id).admitted).toBe(0);
  const batch = (await request(app).get(`/api/v1/batches/${s.batch.id}`).set(authHeader(s.owner))).body.data.batch;
  expect(batch.admittedCount).toBe(0);
  expect(await rosterFor(s.batch, '2026-12-17')).toHaveLength(0);
});

test('changing the plan after admission keeps the admission, its form and the count, and is logged', async () => {
  const s = await setup();
  await post(s).expect(201);
  const before = await Fee.findById(s.fee.id).lean();
  const r = await request(app).put(`/api/v1/fees/${s.fee.id}/instalments`).set(authHeader(s.staff)).send({ instalments: [{ amount: 60000, dueDate: '2026-12-17' }, { amount: 60000, dueDate: '2027-01-17' }] });
  expect(r.status).toBe(200);
  const after = await Fee.findById(s.fee.id).lean();
  expect(after.admittedAt).toBe(before.admittedAt);
  expect(after.admissionForm.snapshot).toEqual(before.admissionForm.snapshot);
  expect((await Student.findById(s.student.id).lean()).history.at(-1).text).toMatch(/^Instalments changed/);
  const dashboard = await request(app).get('/api/v1/dashboard?month=2026-12').set(authHeader(s.owner));
  expect(dashboard.body.data.admissions.admitted).toBe(1);
});

test('a backdated admitting payment puts the student on the roster from the payment date', async () => {
  const { rosterFor } = require('../../../coaching/services/teachingScope');
  const s = await setup();
  await post(s, body({ paidOn: '2026-12-12' })).expect(201);
  expect(await rosterFor(s.batch, '2026-12-14')).toHaveLength(1);
});
