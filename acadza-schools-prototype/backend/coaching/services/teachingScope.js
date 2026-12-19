const { Batch, Student } = require('../models');
const { ROLES } = require('../constants');
const { centreFilter } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');

const notFound = (what) => new HttpError(404, 'NOT_FOUND', `${what} not found`);

// Batches this user may see on teaching screens. Teacher: only batches assigned to them.
function teachingBatchFilter(actor) {
  if (actor.role === ROLES.TEACHER) return { coachingTeacherId: actor.id };
  return centreFilter(actor); // owner {}, staff { centreId }, staff without centre -> 403 NO_CENTRE
}

async function loadTeachingBatch(actor, batchId) {
  const batch = await Batch.findOne({ _id: batchId, ...teachingBatchFilter(actor) }).lean();
  if (!batch) throw notFound('Batch'); // another teacher's or another centre's batch looks the same as a missing one
  return batch;
}

// Admitted on or before `date`, and in their current batch since then (a moved student is not counted twice).
const inBatchOn = (date) => ({ admittedAt: { $ne: null, $lte: date }, $or: [{ batchFrom: null }, { batchFrom: { $lte: date } }] });

// Admitted students in the batch on `date`: current members since then, or (for one move back) its previous members before they left. Names only.
function rosterFor(batch, date) {
  return Student.find({
    admittedAt: { $ne: null, $lte: date },
    $or: [
      { batchId: batch._id, $or: [{ batchFrom: null }, { batchFrom: { $lte: date } }] },
      { previousBatchId: batch._id, batchFrom: { $gt: date } },
    ],
  })
    .select('_id regNo name').sort({ name: 1, regNo: 1 }).lean();
}

// Owner/staff only (teachers never load a student directly).
async function loadScopedStudent(actor, studentId) {
  const student = await Student.findOne({ _id: studentId, ...centreFilter(actor) }).lean();
  if (!student) throw notFound('Student');
  return student;
}

module.exports = { teachingBatchFilter, loadTeachingBatch, inBatchOn, rosterFor, loadScopedStudent };
