const { Batch, Centre, Student, Fee, Target, User, AttendanceSession, Test, SyllabusEntry } = require('../models');
const { ROLES } = require('../constants');
const { centreFilter, effectiveCentreFilter } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');
const byId = require('../utils/byId');

const batchNotFound = () => new HttpError(404, 'NOT_FOUND', 'Batch not found');
const invalidTeacher = () => new HttpError(422, 'INVALID_TEACHER', 'Pick an active teacher account');
const batchExists = () => new HttpError(409, 'BATCH_EXISTS', 'A batch with that name already exists for this centre and year');

// Ids must be ObjectIds here: aggregation $match does not cast strings.
async function toBatchViews(batches) {
  if (!batches.length) return [];
  const ids = batches.map((b) => b._id);
  const centreIds = [...new Set(batches.map((b) => String(b.centreId)))];
  const teacherIds = [...new Set(batches.filter((b) => b.coachingTeacherId).map((b) => String(b.coachingTeacherId)))];
  const [centres, teachers, students, admissions] = await Promise.all([
    Centre.find({ _id: { $in: centreIds } }).select('name').lean(),
    User.find({ _id: { $in: teacherIds } }).select('name').lean(),
    Student.aggregate([{ $match: { batchId: { $in: ids } } }, { $group: { _id: '$batchId', n: { $sum: 1 } } }]),
    Fee.aggregate([
      { $match: { admittedBatchId: { $in: ids }, admittedAt: { $ne: null }, kind: 'admission' } },
      { $group: { _id: '$admittedBatchId', n: { $sum: 1 } } },
    ]),
  ]);
  const centreById = byId(centres);
  const teacherById = byId(teachers);
  const studentCount = new Map(students.map((r) => [String(r._id), r.n]));
  const admittedCount = new Map(admissions.map((r) => [String(r._id), r.n]));
  return batches.map((b) => {
    const centre = centreById.get(String(b.centreId));
    const teacher = b.coachingTeacherId ? teacherById.get(String(b.coachingTeacherId)) : null;
    return {
      _id: b._id,
      centreId: b.centreId,
      centre: centre ? { _id: centre._id, name: centre.name } : null,
      name: b.name,
      academicYear: b.academicYear,
      course: b.course,
      grade: b.grade,
      coachingTeacherId: b.coachingTeacherId || null,
      teacher: teacher ? { _id: teacher._id, name: teacher.name } : null,
      schedule: { days: b.schedule?.days || [], time: b.schedule?.time || '' },
      standardFee: b.standardFee,
      isActive: b.isActive,
      studentCount: studentCount.get(String(b._id)) || 0,
      admittedCount: admittedCount.get(String(b._id)) || 0,
    };
  });
}

async function assertTeacher(coachingTeacherId) {
  if (!coachingTeacherId || !(await User.exists({ _id: coachingTeacherId, role: ROLES.TEACHER, isBlocked: false }))) throw invalidTeacher();
}

async function listBatches(actor, query) {
  const filter = { ...effectiveCentreFilter(actor, query.centreId) };
  if (query.academicYear) filter.academicYear = query.academicYear;
  if (query.course) filter.course = query.course;
  if (query.isActive !== undefined) filter.isActive = query.isActive;
  const batches = await Batch.find(filter).sort({ academicYear: -1, name: 1 }).lean();
  return { batches: await toBatchViews(batches) };
}

async function getBatch(actor, id) {
  const batch = await Batch.findOne({ _id: id, ...centreFilter(actor) }).lean();
  if (!batch) throw batchNotFound();
  const [view] = await toBatchViews([batch]);
  return { batch: view };
}

async function createBatch(input) {
  if (!(await Centre.exists({ _id: input.centreId }))) throw new HttpError(404, 'NOT_FOUND', 'Centre not found');
  await assertTeacher(input.coachingTeacherId);
  let batch;
  try {
    batch = await Batch.create(input);
  } catch (err) {
    if (err.code === 11000) throw batchExists();
    throw err;
  }
  const [view] = await toBatchViews([batch.toObject()]);
  return { batch: view };
}

async function updateBatch(id, patch) {
  if (patch.coachingTeacherId) await assertTeacher(patch.coachingTeacherId);
  else if (patch.isActive === true) {
    // A reactivated batch needs a teacher who can still sign in.
    const current = await Batch.findById(id).select('coachingTeacherId').lean();
    if (current) await assertTeacher(current.coachingTeacherId);
  }
  let batch;
  try {
    batch = await Batch.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' }).lean();
  } catch (err) {
    if (err.code === 11000) throw batchExists();
    throw err;
  }
  if (!batch) throw batchNotFound();
  const [view] = await toBatchViews([batch]);
  return { batch: view };
}

async function deleteBatch(id) {
  const batch = await Batch.findById(id).select('_id').lean();
  if (!batch) throw batchNotFound();
  const inUse = await Student.exists({ batchId: id })
    || await Fee.exists({ $or: [{ batchId: id }, { admittedBatchId: id }] })
    || await AttendanceSession.exists({ batchId: id }) || await Test.exists({ batchId: id }) || await SyllabusEntry.exists({ batchId: id });
  if (inUse) throw new HttpError(409, 'BATCH_HAS_STUDENTS', 'This batch has students, fee or teaching records and cannot be deleted');
  await Batch.deleteOne({ _id: id });
  await Target.deleteMany({ batchId: id });
}

module.exports = { listBatches, getBatch, createBatch, updateBatch, deleteBatch };
