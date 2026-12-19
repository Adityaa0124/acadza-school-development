const crypto = require('node:crypto');
const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeTeacher, makeOwner, makeBatch, makeStudentWithFee, makePayment } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Target } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const URL = '/api/v1/dashboard';

async function setup() {
  const a = await makeCentre({ name: 'Centre A' });
  const b = await makeCentre({ name: 'Centre B' });
  const jee1 = await makeBatch(a, { name: 'JEE Batch 1', course: 'JEE' });
  const neet1 = await makeBatch(a, { name: 'NEET Batch 1', course: 'NEET', grade: '12' });
  const jee2 = await makeBatch(b, { name: 'JEE Batch 2', course: 'JEE' });
  const owner = await makeOwner();
  const setTarget = (batch, target, month = '2026-12') => Target.create({ batchId: batch._id, month, target, setBy: owner._id });
  return { a, b, jee1, neet1, jee2, owner, setTarget };
}

// A fee already admitted in the given batch (frozen admission fields set).
const admitted = (batch, admittedAt, over = {}) => makeStudentWithFee(batch, {
  fee: { admittedAt, admittedBatchId: batch._id, admittedCentreId: batch.centreId, ...over },
});

const get = (owner, query = '') => request(app).get(`${URL}${query}`).set(authHeader(owner));

test('staff and teacher get 403', async () => {
  const { a, owner } = await setup();
  expect((await get(await makeStaff(a), '')).status).toBe(403);
  expect((await get(await makeTeacher(), '')).status).toBe(403);
  expect((await get(owner, '?month=2026-13')).status).toBe(400);
});

test('admissions, targets and batch rows for the month', async () => {
  const { a, b, jee1, neet1, jee2, owner, setTarget } = await setup();
  await setTarget(jee1, 8); await setTarget(neet1, 9); await setTarget(jee2, 5);
  await admitted(jee1, '2026-12-05'); await admitted(jee1, '2026-12-10'); await admitted(jee1, '2026-12-17');
  await admitted(jee2, '2026-12-02');
  await admitted(jee1, '2026-11-28');
  await makeStudentWithFee(jee1); // awaiting payment, not counted

  const res = await get(owner, '?month=2026-12');
  expect(res.status).toBe(200);
  const d = res.body.data;
  expect(d.today).toBe('2026-12-17');
  expect(d.admissions).toEqual({ admitted: 4, target: 22, remaining: 18 });
  expect(d.byCentre.find((c) => c.centreId === String(a._id))).toMatchObject({ name: 'Centre A', admitted: 3, target: 17, remaining: 14 });
  expect(d.byBatch.find((r) => r.batchId === String(jee1._id))).toMatchObject({ admitted: 3, target: 8, remaining: 5 });
  expect(d.byCentre.find((c) => c.centreId === String(b._id))).toMatchObject({ admitted: 1, target: 5 });
  expect(d.fees.awaitingPaymentCount).toBe(1);
});

test('admissions are counted by payment date, not entry date', async () => {
  const { jee1, owner } = await setup();
  const { fee } = await makeStudentWithFee(jee1);
  clock.now.mockReturnValue(new Date('2026-12-03T06:30:00.000Z'));
  const pay = await request(app).post(`/api/v1/fees/${fee._id}/payments`).set(authHeader(owner))
    .send({ amount: 40000, paidOn: '2026-11-30', method: 'cash', requestId: crypto.randomUUID() });
  expect(pay.status).toBe(201);
  expect((await get(owner, '?month=2026-11')).body.data.admissions.admitted).toBe(1);
  expect((await get(owner, '?month=2026-12')).body.data.admissions.admitted).toBe(0);
});

test('no target for the month gives null target and null remaining', async () => {
  const { jee1, owner, setTarget } = await setup();
  await setTarget(jee1, 8, '2026-12');
  await admitted(jee1, '2027-01-05');
  const d = (await get(owner, '?month=2027-01')).body.data;
  expect(d.admissions).toEqual({ admitted: 1, target: null, remaining: null });
  expect(d.byBatch.every((r) => r.target === null && r.remaining === null)).toBe(true);
});

test('over target gives remaining 0, never negative', async () => {
  const { jee1, owner, setTarget } = await setup();
  await setTarget(jee1, 1);
  await admitted(jee1, '2026-12-01'); await admitted(jee1, '2026-12-02'); await admitted(jee1, '2026-12-03');
  const row = (await get(owner, '?month=2026-12')).body.data.byBatch.find((r) => r.name === 'JEE Batch 1');
  expect(row).toMatchObject({ admitted: 3, target: 1, remaining: 0 });
});

test('centreId narrows the rows and numbers to that centre', async () => {
  const { a, jee1, jee2, owner, setTarget } = await setup();
  await setTarget(jee1, 8); await setTarget(jee2, 5);
  await admitted(jee1, '2026-12-05'); await admitted(jee2, '2026-12-02');
  const d = (await get(owner, `?month=2026-12&centreId=${a._id}`)).body.data;
  expect(d.byCentre.map((c) => c.centreId)).toEqual([String(a._id)]);
  expect(d.byBatch.every((r) => r.centreId === String(a._id))).toBe(true);
  expect(d.admissions).toMatchObject({ admitted: 1, target: 8, remaining: 7 });
});

test('fees: collected today and this month ignore cancelled payments; pending and overdue totals', async () => {
  const { jee1, owner } = await setup();
  const plan = [{ amount: 40000, dueDate: '2026-12-01' }, { amount: 40000, dueDate: '2027-01-01' }, { amount: 40000, dueDate: '2027-02-01' }];
  const { fee: f1 } = await admitted(jee1, '2026-11-20');
  await makePayment(f1, { amount: 40000, paidOn: '2026-12-17' });
  await makePayment(f1, { amount: 40000, paidOn: '2026-12-05' });
  await makePayment(f1, { amount: 40000, paidOn: '2026-11-20' });
  await makePayment(f1, { amount: 40000, paidOn: '2026-12-17', status: 'cancelled' });
  await admitted(jee1, '2026-12-01', { instalments: plan });
  await makeStudentWithFee(jee1); // awaiting: adds nothing to totals

  const f = (await get(owner, '?month=2026-12')).body.data.fees;
  expect(f).toEqual({ collectedToday: 40000, collectedThisMonth: 80000, pendingTotal: 120000, overdueTotal: 40000, awaitingPaymentCount: 1, partPaidCount: 0 });
});

test('a continuation fee never counts as admission but its pending is in the totals', async () => {
  const { jee1, owner } = await setup();
  const { fee } = await makeStudentWithFee(jee1, { fee: { kind: 'continuation', academicYear: '2027-28' } });
  await makePayment(fee, { amount: 40000, paidOn: '2026-12-10' });
  const d = (await get(owner, '?month=2026-12')).body.data;
  expect(d.admissions.admitted).toBe(0);
  expect(d.byBatch.find((r) => r.name === 'JEE Batch 1').admitted).toBe(0);
  expect(d.fees.pendingTotal).toBe(80000);
  expect(d.fees.awaitingPaymentCount).toBe(0);
});

test('a batch change does not move a counted admission', async () => {
  const { a, jee1, neet1, owner } = await setup();
  await admitted(jee1, '2026-12-05', { batchId: neet1._id, centreId: a._id });
  const d = (await get(owner, '?month=2026-12')).body.data;
  expect(d.byBatch.find((r) => r.name === 'JEE Batch 1').admitted).toBe(1);
  expect(d.byBatch.find((r) => r.name === 'NEET Batch 1').admitted).toBe(0);
});

test('part-paid students are counted apart from those awaiting their first payment', async () => {
  const { jee1, owner } = await setup();
  await makeStudentWithFee(jee1);
  const { fee } = await makeStudentWithFee(jee1);
  await makePayment(fee, { amount: 5000, paidOn: '2026-12-10' });
  const f = (await get(owner, '?month=2026-12')).body.data.fees;
  expect(f).toMatchObject({ awaitingPaymentCount: 1, partPaidCount: 1 });
});
