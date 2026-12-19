const mongoose = require('mongoose');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { User, Centre, Batch, Fee, Target, Student } = require('../../../coaching/models');
const f = require('../helpers/factories');

beforeAll(connectTestDb);
afterEach(clearDb);
afterAll(closeTestDb);

test('user JSON never contains password or tokenVersion', async () => {
  const u = await f.makeOwner();
  const json = JSON.stringify(u.toJSON());
  expect(json).not.toMatch(/password|tokenVersion|\$2[aby]\$/);
  const fromDb = await User.findById(u._id); // password is select:false
  expect(fromDb.password).toBeUndefined();
});

test('username is unique and lower-cased', async () => {
  await f.makeUser({ username: 'Staff.A' });
  const again = f.makeUser({ username: 'staff.a' });
  await expect(again).rejects.toMatchObject({ code: 11000 });
  expect(await User.countDocuments({ username: 'staff.a' })).toBe(1);
});

test('centre names are unique ignoring case', async () => {
  await f.makeCentre({ name: 'Centre A' });
  await expect(f.makeCentre({ name: 'centre a' })).rejects.toMatchObject({ code: 11000 });
});

test('one fee record per student per academic year', async () => {
  const c = await f.makeCentre();
  const b = await f.makeBatch(c);
  const { student, fee } = await f.makeStudentWithFee(b);
  const dup = Fee.create({ studentId: student._id, batchId: b._id, centreId: c._id, academicYear: fee.academicYear, courseFee: 1, instalments: [{ amount: 1, dueDate: '2026-12-17' }] });
  await expect(dup).rejects.toMatchObject({ code: 11000 });
});

test('fee rejects non-integer money and more than 3 instalments', async () => {
  const c = await f.makeCentre(); const b = await f.makeBatch(c);
  const base = { studentId: new mongoose.Types.ObjectId(), batchId: b._id, centreId: c._id, academicYear: '2026-27' };
  await expect(Fee.create({ ...base, courseFee: 100.5, instalments: [{ amount: 100.5, dueDate: '2026-12-17' }] })).rejects.toThrow();
  const four = Array.from({ length: 4 }, (_, i) => ({ amount: 25, dueDate: `2026-12-1${i}` }));
  await expect(Fee.create({ ...base, studentId: new mongoose.Types.ObjectId(), courseFee: 100, instalments: four })).rejects.toThrow();
});

test('target unique per batch and month', async () => {
  const c = await f.makeCentre(); const b = await f.makeBatch(c); const o = await f.makeOwner();
  await Target.create({ batchId: b._id, month: '2026-12', target: 8, setBy: o._id });
  await expect(Target.create({ batchId: b._id, month: '2026-12', target: 9, setBy: o._id })).rejects.toMatchObject({ code: 11000 });
});

test('factory student defaults match the Rahul example', async () => {
  const c = await f.makeCentre(); const b = await f.makeBatch(c);
  const { student, fee } = await f.makeStudentWithFee(b);
  expect(fee.courseFee).toBe(120000);
  expect(fee.instalments.map((i) => i.amount)).toEqual([40000, 40000, 40000]);
  expect(String(student.currentFeeId)).toBe(String(fee._id));
  expect(fee.admittedAt).toBeNull();
  expect(fee.kind).toBe('admission');
  expect(fee.admittedBatchId).toBeNull();
  expect(student.regNo).toMatch(/^\d{4}-\d{4,}$/);
  expect(await Student.countDocuments()).toBe(1);
  expect(await Batch.countDocuments()).toBe(1);
  expect(await Centre.countDocuments()).toBe(1);
});
