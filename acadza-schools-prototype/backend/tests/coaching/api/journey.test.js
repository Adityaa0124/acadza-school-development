const crypto = require('node:crypto');
const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const clock = require('../../../coaching/utils/clock');
const { createOwner } = require('../../../coaching/services/bootstrapService');
const { Fee } = require('../../../coaching/models');

let app;
let now;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(() => {
  now = new Date('2026-12-03T06:30:00.000Z');
  jest.spyOn(clock, 'now').mockImplementation(() => now);
});
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const API = '/api/v1';
const as = (token) => ({ Authorization: `Bearer ${token}` });
const uuid = () => crypto.randomUUID();

function expectStatus(res, status) {
  if (res.status !== status) throw new Error(`Expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}
const dataOf = (res, status) => expectStatus(res, status).data;

async function login(username, password) {
  return dataOf(await request(app).post(`${API}/auth/login`).send({ username, password }), 200).token;
}

test('Rahul story: registration to continuation, through the API', async () => {
  // 1. Owner, then sign in
  await createOwner({ username: 'owner', name: 'Owner', password: 'Owner@12345' });
  const OW = as(await login('owner', 'Owner@12345'));

  // 2. Coaching name
  const settings = dataOf(await request(app).put(`${API}/settings`).set(OW).send({ coachingName: 'Sharma Classes' }), 200);
  expect(settings.coachingName).toBe('Sharma Classes');

  // 3. Centres and batches
  const centreA = dataOf(await request(app).post(`${API}/centres`).set(OW).send({ name: 'Centre A', address: 'Main Road' }), 201).centre;
  const centreB = dataOf(await request(app).post(`${API}/centres`).set(OW).send({ name: 'Centre B', address: 'Station Road' }), 201).centre;
  const makeUser = async (body) => dataOf(await request(app).post(`${API}/users`).set(OW).send(body), 201).user;
  const teacher = await makeUser({ name: 'Teacher M', username: 'teacher.m', password: 'Teacher@123', role: 'teacher' });
  const makeBatch = async (centre, name, academicYear, course, standardFee) => dataOf(
    await request(app).post(`${API}/batches`).set(OW).send({ centreId: centre._id, name, academicYear, course, grade: '12', coachingTeacherId: teacher._id, standardFee }), 201,
  ).batch;
  const jee1 = await makeBatch(centreA, 'JEE Batch 1', '2026-27', 'JEE', 120000);
  const jee2 = await makeBatch(centreA, 'JEE Batch 2', '2026-27', 'JEE', 120000);
  const jee12 = await makeBatch(centreA, 'JEE Batch 12', '2027-28', 'JEE', 135000);
  const neet1 = await makeBatch(centreB, 'NEET Batch 1', '2026-27', 'NEET', 130000);
  expect(jee1.standardFee).toBe(120000);

  // 4. Staff and teacher accounts
  const staffA = await makeUser({ name: 'Staff A', username: 'staff.a', password: 'Staff@12345', role: 'staff', centreId: centreA._id });
  await makeUser({ name: 'Staff B', username: 'staff.b', password: 'Staff@12345', role: 'staff', centreId: centreB._id });
  const A = as(await login('staff.a', 'Staff@12345'));
  const B = as(await login('staff.b', 'Staff@12345'));
  const T = as(await login('teacher.m', 'Teacher@123'));

  // 5. Targets for November and December
  for (const month of ['2026-11', '2026-12']) {
    dataOf(await request(app).put(`${API}/targets`).set(OW).send({ month, targets: [{ batchId: jee1._id, target: 8 }] }), 200);
  }

  // 6. Phone check before registering: nothing yet
  const check = dataOf(await request(app).get(`${API}/students/phone-check?phone=9876541023`).set(A), 200);
  expect(check.matches).toEqual([]);

  // 7. Register Rahul (Rahul plan: 3 x 40000)
  const reg = dataOf(await request(app).post(`${API}/students`).set(A).send({
    name: 'Rahul Verma', grade: '12', parentName: 'Meera Verma', parentRelation: 'Mother', parentPhone: '9876541023',
    batchId: jee1._id, requestId: uuid(),
    instalments: [
      { amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' },
    ],
  }), 201);
  expect(reg.student.regNo).toBe('2026-0001');
  expect(reg.enrolment.summary.status).toBe('awaiting_payment');
  const rahul = reg.student;
  const feeId = reg.enrolment.fee._id;

  // 8. First payment admits him; November admission counted
  const first = dataOf(await request(app).post(`${API}/fees/${feeId}/payments`).set(A).send({
    amount: 40000, paidOn: '2026-11-30', method: 'cash', requestId: uuid(),
  }), 201);
  expect(first.admitted).toBe(true);
  const nov = dataOf(await request(app).get(`${API}/dashboard?month=2026-11`).set(OW), 200);
  expect(nov.admissions).toMatchObject({ admitted: 1, target: 8, remaining: 7 });
  const dec = dataOf(await request(app).get(`${API}/dashboard?month=2026-12`).set(OW), 200);
  expect(dec.admissions.admitted).toBe(0);

  // 9. Admission form PDF
  const pdf = await request(app).get(`${API}/fees/${feeId}/admission-form`).set(A);
  expect(pdf.status).toBe(200);
  expect(pdf.headers['content-type']).toMatch(/application\/pdf/);

  // 10. Sibling with the same parent phone: warning, saved
  const sibling = dataOf(await request(app).post(`${API}/students`).set(A).send({
    name: 'Ananya Verma', grade: '10', parentName: 'Meera Verma', parentRelation: 'Mother', parentPhone: '9876541023',
    batchId: jee1._id, requestId: uuid(), instalments: [{ amount: 120000, dueDate: '2027-01-31' }],
  }), 201);
  expect(sibling.warnings[0].code).toBe('PHONE_IN_USE');
  expect(sibling.student.regNo).toBe('2026-0002');

  // 11. Discount: staff asks 10000, owner approves
  const asked = dataOf(await request(app).post(`${API}/fees/${feeId}/discount`).set(A).send({ amount: 10000, reason: 'Merit' }), 200);
  expect(asked.enrolment.summary.discountPending).toBe(10000);
  const approved = dataOf(await request(app).post(`${API}/fees/${feeId}/discount/approve`).set(OW), 200);
  expect(approved.enrolment.summary).toMatchObject({ payable: 110000, pending: 70000 });

  // 12. Staff records 30000 transfer today; the admission snapshot does not move
  const second = dataOf(await request(app).post(`${API}/fees/${feeId}/payments`).set(A).send({
    amount: 30000, paidOn: '2026-12-03', method: 'transfer', requestId: uuid(),
  }), 201);
  expect(second.enrolment.summary.pending).toBe(40000);
  const feeAfterSecond = await Fee.findById(feeId).lean();
  expect(feeAfterSecond.admissionForm.snapshot.fee.paidOnAdmission).toBe(40000);

  // 13. Two and a half months later: Rahul is overdue and appears in dues
  now = new Date('2027-02-20T06:30:00.000Z');
  const dues = await request(app).get(`${API}/dues?overdueOnly=true`).set(A);
  const duesData = dataOf(dues, 200);
  expect(Object.keys(duesData)).toEqual(['dues']);
  expect(duesData.dues.some((d) => d.feeId === feeId)).toBe(true);

  // 13a. Change batch within 2026-27: money, form and admission count stay
  const moved = dataOf(await request(app).post(`${API}/students/${rahul._id}/change-batch`).set(A).send({ batchId: jee2._id, reason: 'Timing' }), 200);
  expect(moved.enrolment.summary.pending).toBe(40000);
  expect((await request(app).get(`${API}/fees/${feeId}/admission-form`).set(A)).status).toBe(200);
  const feeAfterMove = await Fee.findById(feeId).lean();
  expect(feeAfterMove.admissionForm.snapshot.batch.name).toBe('JEE Batch 1');
  const novAfterMove = dataOf(await request(app).get(`${API}/dashboard?month=2026-11`).set(OW), 200);
  expect(novAfterMove.byBatch.find((r) => r.name === 'JEE Batch 1').admitted).toBe(1);
  expect(novAfterMove.byBatch.find((r) => r.name === 'JEE Batch 2').admitted).toBe(0);
  expectStatus(await request(app).post(`${API}/students/${rahul._id}/change-batch`).set(B).send({ batchId: neet1._id }), 404);

  // 14. Staff B cannot see Rahul at all
  expectStatus(await request(app).get(`${API}/students/${rahul._id}`).set(B), 404);
  expectStatus(await request(app).post(`${API}/fees/${feeId}/payments`).set(B).send({
    amount: 1000, paidOn: '2027-02-20', method: 'cash', requestId: uuid(),
  }), 404);
  expectStatus(await request(app).get(`${API}/fees/${feeId}/admission-form`).set(B), 404);
  const searchB = dataOf(await request(app).get(`${API}/students?q=Rahul`).set(B), 200);
  expect(searchB.students).toHaveLength(0);
  expectStatus(await request(app).get(`${API}/dashboard`).set(B), 403);

  // 15. Teacher has no student or dues access
  expectStatus(await request(app).get(`${API}/students`).set(T), 403);
  expectStatus(await request(app).get(`${API}/dues`).set(T), 403);

  await request(app).post(`${API}/fees/${feeId}/payments`).set(A).send({ amount: 40000, paidOn: '2027-02-20', method: 'cash', requestId: uuid() }).expect(201);

  // 16. Continue into 2027-28 once it opens on 1 April (continuation, same regNo, not an admission)
  now = new Date('2027-04-02T06:30:00.000Z');
  const cont = dataOf(await request(app).post(`${API}/students/${rahul._id}/enrolments`).set(A).send({
    batchId: jee12._id, instalments: [{ amount: 135000, dueDate: '2027-04-10' }],
  }), 201);
  expect(cont.student.regNo).toBe('2026-0001');
  expect(cont.enrolment.fee.kind).toBe('continuation');
  const contFeeId = cont.enrolment.fee._id;
  const feeStill = await Fee.findById(feeId).lean();
  expect(feeStill.kind).toBe('admission');
  expect(feeStill.admissionForm.snapshot.batch.name).toBe('JEE Batch 1');
  const contPay = dataOf(await request(app).post(`${API}/fees/${contFeeId}/payments`).set(A).send({
    amount: 40000, paidOn: '2027-04-02', method: 'cash', requestId: uuid(),
  }), 201);
  expect(contPay.admitted).toBe(false);
  expect(contPay.enrolment.summary.status).toBe('continuing');
  expectStatus(await request(app).get(`${API}/fees/${contFeeId}/admission-form`).set(A), 409);
  const dash2027 = dataOf(await request(app).get(`${API}/dashboard?month=2027-04`).set(OW), 200);
  expect(dash2027.admissions.admitted).toBe(0);
  expect(dash2027.byBatch.find((r) => r.name === 'JEE Batch 12')).toMatchObject({ admitted: 0 });
  const dash2026 = dataOf(await request(app).get(`${API}/dashboard?month=2026-11`).set(OW), 200);
  expect(dash2026.admissions.admitted).toBe(1);

  // 17. Owner blocks staff A: the old token stops working
  dataOf(await request(app).patch(`${API}/users/${staffA._id}`).set(OW).send({ isBlocked: true }), 200);
  expectStatus(await request(app).get(`${API}/auth/me`).set(A), 401);
}, 120000);
