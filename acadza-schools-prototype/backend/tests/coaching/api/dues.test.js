const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeTeacher, makeOwner, makeBatch, makeStudentWithFee, makePayment } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const URL = '/api/v1/dues';
const get = (user, query = '') => request(app).get(`${URL}${query}`).set(authHeader(user));

// Admitted fee (frozen admission fields set), so it is in the dues list when it owes money.
const admitted = (batch, admittedAt, over = {}) => makeStudentWithFee(batch, {
  fee: { admittedAt, admittedBatchId: batch._id, admittedCentreId: batch.centreId, ...over },
});

async function setup() {
  const a = await makeCentre({ name: 'Centre A' });
  const b = await makeCentre({ name: 'Centre B' });
  const jee1 = await makeBatch(a, { name: 'JEE Batch 1' });
  const jee2 = await makeBatch(b, { name: 'JEE Batch 2' });
  const owner = await makeOwner();
  return { a, b, jee1, jee2, owner };
}

test('staff sees only own centre rows, and the body has only dues (no totals)', async () => {
  const { a, jee1, jee2 } = await setup();
  const staff = await makeStaff(a);
  await admitted(jee1, '2026-12-05');
  await admitted(jee2, '2026-12-05');
  const res = await get(staff);
  expect(res.status).toBe(200);
  expect(Object.keys(res.body.data)).toEqual(['dues']);
  expect(res.body.data.dues).toHaveLength(1);
  expect(res.body.data.dues[0].centre.name).toBe('Centre A');
});

test('awaiting and fully paid fees are not listed; a continuation with pending is listed', async () => {
  const { jee1, owner } = await setup();
  const { fee: paidFee } = await admitted(jee1, '2026-12-05');
  await makePayment(paidFee, { amount: 40000 });
  await makePayment(paidFee, { amount: 40000 });
  await makePayment(paidFee, { amount: 40000 });
  await makeStudentWithFee(jee1); // awaiting payment
  const { student } = await makeStudentWithFee(jee1, { fee: { kind: 'continuation', academicYear: '2027-28' } });
  const dues = (await get(owner)).body.data.dues;
  expect(dues.map((d) => d.student.regNo)).toEqual([student.regNo]);
});

test('overdueOnly keeps overdue rows; dueBy keeps rows whose next due is on or before the date', async () => {
  const { jee1, owner } = await setup();
  const { student: overdue } = await admitted(jee1, '2026-12-01', {
    instalments: [{ amount: 40000, dueDate: '2026-12-01' }, { amount: 40000, dueDate: '2027-01-01' }, { amount: 40000, dueDate: '2027-02-01' }],
  });
  const { student: onTime } = await admitted(jee1, '2026-12-05'); // next due 2026-12-17
  await admitted(jee1, '2026-12-05', {
    instalments: [{ amount: 40000, dueDate: '2027-03-01' }, { amount: 40000, dueDate: '2027-04-01' }, { amount: 40000, dueDate: '2027-05-01' }],
  });
  const regNos = (q) => get(owner, q).then((r) => r.body.data.dues.map((d) => d.student.regNo));
  expect(await regNos('?overdueOnly=true')).toEqual([overdue.regNo]);
  expect((await regNos('?dueBy=2027-01-31')).sort()).toEqual([overdue.regNo, onTime.regNo].sort());
  expect(await regNos('')).toHaveLength(3);
});

test('overdue rows come first, then the larger overdue amount, then the earlier next due', async () => {
  const { jee1, owner } = await setup();
  const { student: notDue } = await admitted(jee1, '2026-12-05');
  const { student: overdue40 } = await admitted(jee1, '2026-12-01', {
    instalments: [{ amount: 40000, dueDate: '2026-12-01' }, { amount: 40000, dueDate: '2027-01-01' }, { amount: 40000, dueDate: '2027-02-01' }],
  });
  const { student: overdue60 } = await admitted(jee1, '2026-12-01', {
    instalments: [{ amount: 60000, dueDate: '2026-12-01' }, { amount: 30000, dueDate: '2027-01-01' }, { amount: 30000, dueDate: '2027-02-01' }],
  });
  const dues = (await get(owner)).body.data.dues;
  expect(dues.map((d) => d.student.regNo)).toEqual([overdue60.regNo, overdue40.regNo, notDue.regNo]);
});

test('row fields: student, centre, batch, pending and next due', async () => {
  const { a, jee1, owner } = await setup();
  const { student, fee } = await admitted(jee1, '2026-12-05');
  await makePayment(fee, { amount: 40000, paidOn: '2026-12-05' });
  const [row] = (await get(owner)).body.data.dues;
  expect(row).toMatchObject({
    feeId: String(fee._id),
    student: { regNo: student.regNo, name: 'Rahul Verma', parentName: 'Meera Verma', parentPhone: '9876541023' },
    centre: { _id: String(a._id), name: 'Centre A' },
    batch: { _id: String(jee1._id), name: 'JEE Batch 1' },
    academicYear: '2026-27',
    payable: 120000,
    paid: 40000,
    pending: 80000,
    isOverdue: false,
    overdueAmount: 0,
    nextDue: { index: 2, amount: 40000, dueDate: '2027-01-17' },
  });
});

test('teacher gets 403; staff cannot widen to another centre with ?centreId', async () => {
  const { a, b, jee1, jee2, owner } = await setup();
  expect((await get(await makeTeacher())).status).toBe(403);
  const staff = await makeStaff(a);
  await admitted(jee1, '2026-12-05');
  await admitted(jee2, '2026-12-05');
  const dues = (await get(staff, `?centreId=${b._id}`)).body.data.dues;
  expect(dues.map((d) => d.centre.name)).toEqual(['Centre A']);
  expect((await get(owner, `?centreId=${b._id}`)).body.data.dues.map((d) => d.centre.name)).toEqual(['Centre B']);
});

test('staff cannot see dues for a student now in another centre', async () => { const { a, b, jee1, owner } = await setup(); const staff = await makeStaff(a); const { student } = await admitted(jee1, '2026-12-05'); student.centreId = b._id; await student.save(); expect((await get(staff)).body.data.dues).toHaveLength(0); expect((await get(owner)).body.data.dues[0].student.name).toBe(student.name); });

test('a part-paid, not admitted student is listed with status and the amount left to admit', async () => {
  const { jee1, owner } = await setup();
  const { fee } = await makeStudentWithFee(jee1);
  await makePayment(fee, { amount: 5000, paidOn: '2026-12-10' });
  const [row] = (await get(owner)).body.data.dues;
  expect(row).toMatchObject({ feeId: String(fee._id), status: 'part_paid_not_admitted', admissionRemaining: 35000, paid: 5000, pending: 115000 });
});
