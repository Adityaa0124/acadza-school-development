const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeOwner, makeTeacher, makeBatch, makeStudentWithFee, makePayment } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Fee, Student } = require('../../../coaching/models');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

async function setup() {
  const centre = await makeCentre();
  const other = await makeCentre();
  const batch = await makeBatch(centre);
  const { student, fee } = await makeStudentWithFee(batch);
  const staff = await makeStaff(centre, { name: 'Staff A' });
  const owner = await makeOwner();
  return { centre, other, batch, student, fee, staff, owner, url: `/api/v1/fees/${fee._id}` };
}

test('GET fee: owner sees the view, other centre gets 404, teacher 403, bad id 400', async () => {
  const { other, url, owner } = await setup();
  const res = await request(app).get(url).set(authHeader(owner));
  expect(res.status).toBe(200);
  expect(res.body.data.enrolment.summary.pending).toBe(120000);
  expect(JSON.stringify(res.body)).not.toMatch(/snapshot/);
  expect((await request(app).get(url).set(authHeader(await makeStaff(other)))).status).toBe(404);
  expect((await request(app).get(url).set(authHeader(await makeTeacher()))).status).toBe(403);
  expect((await request(app).get('/api/v1/fees/not-an-id').set(authHeader(owner))).status).toBe(400);
});

test('PUT instalments: valid plan saved with history; wrong sum and 4 items rejected', async () => {
  const { student, url, owner, staff } = await setup();
  const plan = [{ amount: 60000, dueDate: '2026-12-17' }, { amount: 60000, dueDate: '2027-01-17' }];
  const res = await request(app).put(`${url}/instalments`).set(authHeader(staff)).send({ instalments: plan });
  expect(res.status).toBe(200);
  expect(res.body.data.enrolment.summary.instalments.length).toBe(2);
  const saved = await Student.findById(student._id).lean();
  expect(saved.history.at(-1).text.startsWith('Instalments changed: ₹60,000 due 17/12/2026')).toBe(true);

  const sumBad = [{ amount: 50000, dueDate: '2026-12-17' }, { amount: 50000, dueDate: '2027-01-17' }];
  expect((await request(app).put(`${url}/instalments`).set(authHeader(owner)).send({ instalments: sumBad })).status).toBe(422);
  const four = [1, 2, 3, 4].map((k) => ({ amount: 30000, dueDate: `2027-0${k}-01` }));
  expect((await request(app).put(`${url}/instalments`).set(authHeader(owner)).send({ instalments: four })).status).toBe(400);
});

test('staff discount request is pending and the full-fee plan matches', async () => {
  const { fee, url, staff } = await setup();
  const res = await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 20000, reason: 'Sibling' });
  expect(res.status).toBe(200);
  expect((await Fee.findById(fee._id).lean()).discount.status).toBe('pending');
  expect(res.body.data.enrolment.summary.payable).toBe(120000);
  expect(res.body.data.enrolment.summary.discountPending).toBe(20000);
  expect(res.body.data.enrolment.summary.planMismatch).toBe(false);
  const view = await request(app).get(url).set(authHeader(staff));
  expect(view.body.data.enrolment.summary).toMatchObject({ payable: 120000, pending: 120000, discountNote: 'discount waiting for approval' });
  expect((await request(app).put(`${url}/instalments`).set(authHeader(staff)).send({ instalments: [{ amount: 100000, dueDate: '2027-01-17' }] })).body.code).toBe('INSTALMENT_SUM_MISMATCH');
});

test('owner lists discount requests; staff cannot', async () => {
  const { url, staff, owner } = await setup();
  await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 20000, reason: 'Sibling' });
  const res = await request(app).get('/api/v1/fees/discount-requests').set(authHeader(owner));
  expect(res.status).toBe(200);
  expect(res.body.data.requests.length).toBe(1);
  expect(res.body.data.requests[0].student.regNo).toBeTruthy();
  expect(res.body.data.requests[0].discount.requestedBy.name).toBe('Staff A');
  expect((await request(app).get('/api/v1/fees/discount-requests').set(authHeader(staff))).status).toBe(403);
});

test('owner approves pending discount; second approve and reject after approve are 422', async () => {
  const { url, staff, owner } = await setup();
  await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 20000, reason: 'Sibling' });
  const ok = await request(app).post(`${url}/discount/approve`).set(authHeader(owner));
  expect(ok.status).toBe(200);
  expect(ok.body.data.enrolment.summary.payable).toBe(100000);
  expect((await request(app).post(`${url}/discount/approve`).set(authHeader(owner))).body.code).toBe('DISCOUNT_NOT_PENDING');
  expect((await request(app).post(`${url}/discount/reject`).set(authHeader(owner))).body.code).toBe('DISCOUNT_NOT_PENDING');
});

test('owner rejects; staff can request again', async () => {
  const { fee, url, staff, owner } = await setup();
  await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 20000, reason: 'Sibling' });
  const rej = await request(app).post(`${url}/discount/reject`).set(authHeader(owner));
  expect(rej.status).toBe(200);
  expect((await Fee.findById(fee._id).lean()).discount.status).toBe('rejected');
  expect(rej.body.data.enrolment.summary.payable).toBe(120000);
  expect((await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 20000, reason: 'Sibling' })).status).toBe(200);
});

test('owner gives a discount directly; staff cannot replace an approved one', async () => {
  const { fee, url, staff, owner } = await setup();
  const res = await request(app).post(`${url}/discount`).set(authHeader(owner)).send({ amount: 20000, reason: 'Sibling' });
  expect(res.status).toBe(200);
  const saved = (await Fee.findById(fee._id).lean()).discount;
  expect(saved.status).toBe('approved');
  expect(String(saved.approvedBy)).toBe(String(owner.id || owner._id));
  expect((await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 10000, reason: 'Other' })).status).toBe(403);
});

test('DISCOUNT_BELOW_PAID on request and on approve when more is paid meanwhile', async () => {
  const { fee, url, staff, owner } = await setup();
  await makePayment(fee, { amount: 40000 });
  const low = await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 90000, reason: 'Sibling' });
  expect(low.body.code).toBe('DISCOUNT_BELOW_PAID');
  expect((await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 80000, reason: 'Sibling' })).status).toBe(200);
  await makePayment(fee, { amount: 10000 });
  const approve = await request(app).post(`${url}/discount/approve`).set(authHeader(owner));
  expect(approve.status).toBe(422);
  expect(approve.body.code).toBe('DISCOUNT_BELOW_PAID');
});

test('discount input: too large, decimal and missing reason are rejected', async () => {
  const { url, owner } = await setup();
  expect((await request(app).post(`${url}/discount`).set(authHeader(owner)).send({ amount: 120000, reason: 'x' })).body.code).toBe('DISCOUNT_TOO_LARGE');
  expect((await request(app).post(`${url}/discount`).set(authHeader(owner)).send({ amount: 100.5, reason: 'x' })).status).toBe(400);
  expect((await request(app).post(`${url}/discount`).set(authHeader(owner)).send({ amount: 1000 })).status).toBe(400);
});

test('staff cannot approve or reject', async () => {
  const { url, staff } = await setup();
  expect((await request(app).post(`${url}/discount/approve`).set(authHeader(staff))).status).toBe(403);
  expect((await request(app).post(`${url}/discount/reject`).set(authHeader(staff))).status).toBe(403);
});

test('a large approved discount that leaves less than the first instalment still admits once the payable is paid', async () => {
  const { fee, url, staff, owner } = await setup();
  await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 90000, reason: 'Scholarship' }).expect(200);
  await request(app).post(`${url}/discount/approve`).set(authHeader(owner)).expect(200);
  const paid = await request(app).post(`${url}/payments`).set(authHeader(staff)).send({ amount: 30000, paidOn: '2026-12-17', method: 'cash', requestId: require('node:crypto').randomUUID() });
  expect(paid.status).toBe(201);
  expect(paid.body.data.admitted).toBe(true);
  expect(paid.body.data.enrolment.summary).toMatchObject({ status: 'admitted', pending: 0 });
  expect((await Fee.findById(fee._id)).admittedAt).toBe('2026-12-17');
});

test('approving a discount admits a student whose payments now cover the payable', async () => {
  const { fee, url, staff, owner } = await setup();
  await makePayment(fee, { amount: 30000, paidOn: '2026-12-15' });
  await request(app).post(`${url}/discount`).set(authHeader(staff)).send({ amount: 90000, reason: 'Scholarship' }).expect(200);
  const r = await request(app).post(`${url}/discount/approve`).set(authHeader(owner)).expect(200);
  expect(r.body.data.enrolment.summary.status).toBe('admitted');
  expect((await Fee.findById(fee._id)).admittedAt).toBe('2026-12-15');
  const direct = await setup();
  await makePayment(direct.fee, { amount: 30000, paidOn: '2026-12-16' });
  const given = await request(app).post(`${direct.url}/discount`).set(authHeader(direct.owner)).send({ amount: 90000, reason: 'Scholarship' }).expect(200);
  expect(given.body.data.enrolment.summary.status).toBe('admitted');
});
