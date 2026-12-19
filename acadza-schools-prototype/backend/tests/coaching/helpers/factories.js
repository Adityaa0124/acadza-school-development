const bcrypt = require('bcryptjs');
const { User, Centre, Batch, Student, Fee, Payment, Setting, AttendanceSession, SyllabusEntry, Test, MonthlyRemark } = require('../../../coaching/models');

let n = 0;
let studentNumber = 900000;
const uniq = () => `${Date.now().toString(36)}${(n += 1).toString(36)}`;
const DEFAULT_PASSWORD = 'Password@123';

const makeCentre = (over = {}) => Centre.create({ name: `Centre ${uniq()}`, address: 'Main Road', ...over });

async function makeUser(over = {}) {
  const { password = DEFAULT_PASSWORD, ...rest } = over;
  return User.create({ name: 'Test User', username: `u${uniq()}`, role: 'staff', ...rest, password: await bcrypt.hash(password, 4) });
}
const makeOwner = (over = {}) => makeUser({ role: 'superadmin', centreId: null, name: 'Owner', ...over });
const makeStaff = (centre, over = {}) => makeUser({ role: 'staff', centreId: centre ? centre._id : null, ...over });
const makeTeacher = (over = {}) => makeUser({ role: 'teacher', name: 'A. Mehta', ...over });

const makeBatch = async (centre, over = {}) => Batch.create({
  centreId: centre._id, name: `JEE Batch ${uniq()}`, academicYear: '2026-27', course: 'JEE', grade: '12',
  schedule: { days: ['Mon', 'Wed', 'Fri'], time: '16:00' }, standardFee: 120000,
  coachingTeacherId: over.coachingTeacherId || (await makeTeacher())._id, ...over,
});

// Direct insert (no API): an "Awaiting payment" student with the Rahul fee plan.
async function makeStudentWithFee(batch, over = {}) {
  const { fee: feeOver = {}, ...studentOver } = over;
  const student = await Student.create({
    regNo: `2026-${String(studentNumber++).padStart(6, '0')}`,
    name: 'Rahul Verma', grade: '12', parentName: 'Meera Verma', parentRelation: 'Mother',
    parentPhone: '9876541023', centreId: batch.centreId, batchId: batch._id, ...studentOver,
  });
  const fee = await Fee.create({
    studentId: student._id, batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear,
    courseFee: batch.standardFee,
    instalments: [
      { amount: 40000, dueDate: '2026-12-17' }, { amount: 40000, dueDate: '2027-01-17' }, { amount: 40000, dueDate: '2027-02-17' },
    ],
    ...feeOver,
  });
  student.currentFeeId = fee._id;
  await student.save();
  return { student, fee };
}

const makePayment = (fee, over = {}) => Payment.create({
  studentId: fee.studentId, feeId: fee._id, centreId: fee.centreId, amount: 40000, paidOn: '2026-12-17',
  method: 'cash', recordedBy: fee.studentId /* any id; override in tests that care */, ...over,
});

const makeSettings = (over = {}) => Setting.findByIdAndUpdate('main', { coachingName: 'Test Coaching', ...over }, { upsert: true, returnDocument: 'after' });

// An admitted student (as if the first instalment was paid on `admittedAt`).
async function makeAdmittedStudent(batch, over = {}) {
  const { admittedAt = '2026-12-01', ...rest } = over;
  const { student, fee } = await makeStudentWithFee(batch, rest);
  await Student.updateOne({ _id: student._id }, { $set: { admittedAt } });
  await Fee.updateOne({ _id: fee._id }, { $set: { admittedAt, admittedBatchId: batch._id, admittedCentreId: batch.centreId } });
  return { student: await Student.findById(student._id), fee: await Fee.findById(fee._id) };
}

const makeSession = (batch, date, records, by) => AttendanceSession.create({
  batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear, date,
  records: records.map(([student, status]) => ({ studentId: student._id, status })),
  takenBy: by._id, takenAt: new Date(), updatedBy: by._id,
});

const makeSyllabus = (batch, weekStart, topics, by, remarks = '') => SyllabusEntry.create({
  batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear, weekStart, topics, remarks, updatedBy: by._id,
});

const makeTest = (batch, by, over = {}) => {
  const { marks = [], ...rest } = over;
  return Test.create({
    batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear,
    name: 'Unit Test 04', subject: 'Mathematics', date: '2026-12-14', maxMarks: 100,
    marks: marks.map(([student, m]) => ({ studentId: student._id, marks: m })),
    createdBy: by._id, updatedBy: by._id, ...rest,
  });
};

const makeRemark = (student, batch, month, text, by) => MonthlyRemark.create({
  studentId: student._id, batchId: batch._id, centreId: batch.centreId, month, text, updatedBy: by._id,
});

// The standard Part 2 world (see 00-conventions "Testing").
async function makeTeachingSetup() {
  const A = await makeCentre({ name: 'Centre A' });
  const B = await makeCentre({ name: 'Centre B' });
  const owner = await makeOwner();
  const sA = await makeStaff(A, { name: 'Staff A' });
  const sB = await makeStaff(B, { name: 'Staff B' });
  const tA = await makeTeacher({ name: 'A. Mehta' });
  const tB = await makeTeacher({ name: 'R. Rao' });
  const JEE1 = await makeBatch(A, { name: 'JEE Batch 1', coachingTeacherId: tA._id, grade: '12', schedule: { days: ['Mon', 'Wed', 'Thu'], time: '16:00' } });
  const NEET1 = await makeBatch(B, { name: 'NEET Batch 1', course: 'NEET', coachingTeacherId: tB._id });
  const adm = async (name, admittedAt = '2026-12-01', parentPhone = '9876541023') =>
    (await makeAdmittedStudent(JEE1, { name, admittedAt, parentPhone })).student;
  const aarav = await adm('Aarav Sharma', '2026-12-01', '9876500001');
  const diya = await adm('Diya Verma', '2026-12-01', '9876500002');
  const kabir = await adm('Kabir Singh', '2026-12-01', '9876500003');
  const ishaan = await adm('Ishaan Gupta', '2026-12-16', '9876500004');
  const zoya = (await makeStudentWithFee(JEE1, { name: 'Zoya Khan', parentPhone: '9876500005' })).student; // awaiting payment
  const neetStudent = (await makeAdmittedStudent(NEET1, { name: 'Neha Joshi', parentPhone: '9876500006' })).student;
  return { A, B, owner, sA, sB, tA, tB, JEE1, NEET1, aarav, diya, kabir, ishaan, zoya, neetStudent };
}

module.exports = {
  DEFAULT_PASSWORD, makeCentre, makeUser, makeOwner, makeStaff, makeTeacher, makeBatch, makeStudentWithFee, makePayment, makeSettings,
  makeAdmittedStudent, makeSession, makeSyllabus, makeTest, makeRemark, makeTeachingSetup,
};
