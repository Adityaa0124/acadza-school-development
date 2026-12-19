const crypto = require('node:crypto');
const fs = require('node:fs');
const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { makeCentre, makeStaff, makeOwner, makeTeacher, makeBatch, makeStudentWithFee, makePayment, makeSettings } = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { PNG_1x1 } = require('../helpers/fixtures');
const { Fee } = require('../../../coaching/models');
const { imagePath } = require('../../../coaching/services/fileService');
const clock = require('../../../coaching/utils/clock');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const binary = (res, cb) => { const d = []; res.on('data', (x) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); };
const payBody = (over = {}) => ({ amount: 40000, paidOn: '2026-12-17', method: 'cash', requestId: crypto.randomUUID(), ...over });

async function setup() {
  const centre = await makeCentre();
  const batch = await makeBatch(centre);
  const { student, fee } = await makeStudentWithFee(batch);
  const staff = await makeStaff(centre, { name: 'Staff A' });
  const owner = await makeOwner();
  return { centre, batch, student, fee, staff, owner, url: `/api/v1/fees/${fee.id}/admission-form` };
}

const download = (url, actor) => request(app).get(url).set(authHeader(actor)).buffer(true).parse(binary);

test('form is not ready before the first payment', async () => {
  const s = await setup();
  const r = await request(app).get(s.url).set(authHeader(s.owner));
  expect(r.status).toBe(409);
  expect(r.body.code).toBe('FORM_NOT_READY');
});

test('after the first payment the owner and staff download a PDF', async () => {
  const s = await setup();
  await request(app).post(`/api/v1/fees/${s.fee.id}/payments`).set(authHeader(s.staff)).send(payBody());
  const r = await download(s.url, s.staff);
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toBe('application/pdf');
  expect(r.headers['content-disposition']).toContain('admission-form-');
  expect(r.headers['content-disposition']).toContain('.pdf');
  expect(r.headers['cache-control']).toBe('no-store');
  expect(r.body.subarray(0, 5).toString()).toBe('%PDF-');
  expect((await download(s.url, s.owner)).status).toBe(200);
});

test('scope and role are enforced', async () => {
  const s = await setup();
  await request(app).post(`/api/v1/fees/${s.fee.id}/payments`).set(authHeader(s.staff)).send(payBody());
  const other = await makeStaff(await makeCentre());
  expect((await download(s.url, other)).status).toBe(404);
  expect((await download(s.url, await makeTeacher())).status).toBe(403);
});

test('a continuation year has no form of its own; the admission form still downloads', async () => {
  const s = await setup();
  await request(app).post(`/api/v1/fees/${s.fee.id}/payments`).set(authHeader(s.staff)).send(payBody());
  const cont = await Fee.create({
    studentId: s.student.id, centreId: s.centre.id, batchId: s.batch.id, academicYear: '2027-28',
    kind: 'continuation', courseFee: 120000, instalments: s.fee.instalments,
  });
  await makePayment(cont, { recordedBy: s.staff.id });
  const r = await request(app).get(`/api/v1/fees/${cont.id}/admission-form`).set(authHeader(s.owner));
  expect(r.status).toBe(409);
  expect(r.body.code).toBe('NOT_AN_ADMISSION');
  expect((await download(s.url, s.owner)).status).toBe(200);
});

test('the stored snapshot does not change after later payments, edits or a new photo', async () => {
  const s = await setup();
  const up1 = await request(app).post(`/api/v1/students/${s.student.id}/photo`).set(authHeader(s.owner)).attach('photo', PNG_1x1, 'photo.png');
  expect(up1.status).toBe(200);
  const original = (await Fee.findById(s.fee.id).lean()).admissionForm;
  await request(app).post(`/api/v1/fees/${s.fee.id}/payments`).set(authHeader(s.staff)).send(payBody());
  const before = await Fee.findById(s.fee.id).lean();
  const originalPhoto = before.admissionForm.snapshot.student.photo;
  expect(originalPhoto).toBeTruthy();

  await request(app).post(`/api/v1/fees/${s.fee.id}/payments`).set(authHeader(s.owner)).send(payBody({ amount: 10000 }));
  await request(app).patch(`/api/v1/students/${s.student.id}`).set(authHeader(s.owner)).send({ name: 'Changed' });
  const up2 = await request(app).post(`/api/v1/students/${s.student.id}/photo`).set(authHeader(s.owner)).attach('photo', PNG_1x1, 'photo2.png');
  expect(up2.status).toBe(200);

  const after = await Fee.findById(s.fee.id).lean();
  expect(after.admissionForm.snapshot.student.name).toBe('Rahul Verma');
  expect(after.admissionForm.snapshot.fee.paidOnAdmission).toBe(40000);
  expect(after.admissionForm.snapshot.student.photo).toBe(originalPhoto);
  expect(after.admissionForm.snapshot).toEqual(before.admissionForm.snapshot);
  expect(fs.existsSync(imagePath('photo', originalPhoto))).toBe(true);
  expect(original.generatedAt).toBeNull();
  expect((await download(s.url, s.owner)).status).toBe(200);
});
