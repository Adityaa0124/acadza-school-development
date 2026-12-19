const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const clock = require('../../../coaching/utils/clock');
const f = require('../helpers/factories');
const { authHeader } = require('../helpers/auth');
const { Batch, Fee, Target, User } = require('../../../coaching/models');

let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });

const batchBody = (centre, teacher, over = {}) => ({
  centreId: String(centre._id),
  name: 'JEE Batch 1',
  academicYear: '2026-27',
  course: 'JEE',
  grade: '12',
  coachingTeacherId: teacher ? String(teacher._id) : null,
  schedule: { days: ['Mon', 'Wed', 'Fri'], time: '16:00' },
  standardFee: 120000,
  ...over,
});

describe('batches API', () => {
  test('owner creates a batch with all fields', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const teacher = await f.makeTeacher({ name: 'A. Mehta' });
    const res = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, teacher));
    expect(res.status).toBe(201);
    expect(res.body.data.batch.teacher.name).toBe('A. Mehta');
    expect(res.body.data.batch.studentCount).toBe(0);
  });

  test('validation rejects bad academic year, fractional or string fee, unknown course, bad time and unknown keys', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const cases = [
      { academicYear: '2026-28' },
      { standardFee: 100.5 },
      { standardFee: '120000' },
      { course: 'CBSE' },
      { schedule: { days: [], time: '25:00' } },
      { foo: 1 },
    ];
    for (const over of cases) {
      const res = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, await f.makeTeacher(), over));
      expect(res.status).toBe(400);
    }
  });

  test('teacher must be an active teacher', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const staffUser = await f.makeStaff(centre);
    const wrongRole = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, staffUser));
    expect(wrongRole.status).toBe(422);
    expect(wrongRole.body.code).toBe('INVALID_TEACHER');
    const blocked = await f.makeTeacher({ isBlocked: true });
    const blockedRes = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, blocked));
    expect(blockedRes.status).toBe(422);
  });

  test('a batch must have a teacher: create without one or patch to null is 400', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const { coachingTeacherId, ...noTeacher } = batchBody(centre, await f.makeTeacher());
    expect((await request(app).post('/api/v1/batches').set(authHeader(owner)).send(noTeacher)).status).toBe(400);
    const batch = await f.makeBatch(centre);
    const cleared = await request(app).patch(`/api/v1/batches/${batch._id}`).set(authHeader(owner)).send({ coachingTeacherId: null });
    expect(cleared.status).toBe(400);
    expect(String((await Batch.findById(batch._id)).coachingTeacherId)).toBe(String(batch.coachingTeacherId));
  });

  test('reactivating a batch whose teacher is blocked is 422 INVALID_TEACHER', async () => {
    const owner = await f.makeOwner();
    const teacher = await f.makeTeacher();
    const batch = await f.makeBatch(await f.makeCentre(), { coachingTeacherId: teacher._id, isActive: false });
    await User.updateOne({ _id: teacher._id }, { isBlocked: true });
    const res = await request(app).patch(`/api/v1/batches/${batch._id}`).set(authHeader(owner)).send({ isActive: true });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('INVALID_TEACHER');
  });

  test('duplicate name in the same centre and year is refused (any case); another year is allowed', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const first = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, await f.makeTeacher()));
    expect(first.status).toBe(201);
    const dup = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, await f.makeTeacher(), { name: 'jee batch 1' }));
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('BATCH_EXISTS');
    const nextYear = await request(app).post('/api/v1/batches').set(authHeader(owner)).send(batchBody(centre, await f.makeTeacher(), { academicYear: '2027-28' }));
    expect(nextYear.status).toBe(201);
  });

  test('staff list is limited to their own centre even when asking for another', async () => {
    const centreA = await f.makeCentre({ name: 'Centre A' });
    const centreB = await f.makeCentre({ name: 'Centre B' });
    const mine = await f.makeBatch(centreA, { name: 'Mine' });
    await f.makeBatch(centreB, { name: 'Theirs' });
    const staff = await f.makeStaff(centreA);
    const res = await request(app).get(`/api/v1/batches?centreId=${centreB._id}`).set(authHeader(staff));
    expect(res.status).toBe(200);
    expect(res.body.data.batches.map((b) => b._id)).toEqual([String(mine._id)]);
  });

  test('staff get-by-id: other centre is 404, own is 200', async () => {
    const centreA = await f.makeCentre();
    const centreB = await f.makeCentre();
    const own = await f.makeBatch(centreA);
    const other = await f.makeBatch(centreB);
    const staff = await f.makeStaff(centreA);
    expect((await request(app).get(`/api/v1/batches/${other._id}`).set(authHeader(staff))).status).toBe(404);
    expect((await request(app).get(`/api/v1/batches/${own._id}`).set(authHeader(staff))).status).toBe(200);
  });

  test('staff cannot create or edit batches', async () => {
    const centre = await f.makeCentre();
    const staff = await f.makeStaff(centre);
    const batch = await f.makeBatch(centre);
    const create = await request(app).post('/api/v1/batches').set(authHeader(staff)).send(batchBody(centre, await f.makeTeacher()));
    expect(create.status).toBe(403);
    const patch = await request(app).patch(`/api/v1/batches/${batch._id}`).set(authHeader(staff)).send({ grade: '11' });
    expect(patch.status).toBe(403);
  });

  test('patch cannot move a batch to another centre or change its academic year', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const batch = await f.makeBatch(centre);
    const moved = await request(app).patch(`/api/v1/batches/${batch._id}`).set(authHeader(owner)).send({ centreId: String(centre._id) });
    expect(moved.status).toBe(400);
    const year = await request(app).patch(`/api/v1/batches/${batch._id}`).set(authHeader(owner)).send({ academicYear: '2027-28' });
    expect(year.status).toBe(400);
  });

  test('changing standardFee does not change existing fees', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const batch = await f.makeBatch(centre);
    const { fee } = await f.makeStudentWithFee(batch);
    const res = await request(app).patch(`/api/v1/batches/${batch._id}`).set(authHeader(owner)).send({ standardFee: 150000 });
    expect(res.status).toBe(200);
    expect(res.body.data.batch.standardFee).toBe(150000);
    expect((await Fee.findById(fee._id)).courseFee).toBe(120000);
  });

  test('counts: studentCount includes continuation students, admittedCount does not', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const batch = await f.makeBatch(centre);
    const { fee } = await f.makeStudentWithFee(batch);
    await f.makeStudentWithFee(batch);
    await Fee.updateOne({ _id: fee._id }, { admittedAt: '2026-12-17', admittedBatchId: batch._id });
    const list = await request(app).get(`/api/v1/batches?centreId=${centre._id}`).set(authHeader(owner));
    expect(list.body.data.batches[0]).toMatchObject({ studentCount: 2, admittedCount: 1 });
    await f.makeStudentWithFee(batch, { fee: { kind: 'continuation' } });
    const after = await request(app).get(`/api/v1/batches?centreId=${centre._id}`).set(authHeader(owner));
    expect(after.body.data.batches[0]).toMatchObject({ studentCount: 3, admittedCount: 1 });
  });

  test('delete: a batch with attendance, tests or syllabus is 409 even with no students', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const batch = await f.makeBatch(centre);
    await f.makeSession(batch, '2026-12-14', [], owner);
    const res = await request(app).delete(`/api/v1/batches/${batch._id}`).set(authHeader(owner));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('BATCH_HAS_STUDENTS');
  });

  test('delete: batch with a student is 409; empty batch is 204 and its targets go too', async () => {
    const owner = await f.makeOwner();
    const centre = await f.makeCentre();
    const busy = await f.makeBatch(centre);
    await f.makeStudentWithFee(busy);
    const refused = await request(app).delete(`/api/v1/batches/${busy._id}`).set(authHeader(owner));
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('BATCH_HAS_STUDENTS');
    const empty = await f.makeBatch(centre);
    await Target.create({ batchId: empty._id, month: '2026-12', target: 10, setBy: owner._id });
    const gone = await request(app).delete(`/api/v1/batches/${empty._id}`).set(authHeader(owner));
    expect(gone.status).toBe(204);
    expect(await Batch.findById(empty._id)).toBeNull();
    expect(await Target.countDocuments({ batchId: empty._id })).toBe(0);
  });
});
