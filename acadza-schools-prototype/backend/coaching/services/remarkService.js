const { MonthlyRemark, Student } = require('../models');
const { ROLES } = require('../constants');
const { HttpError } = require('../utils/httpError');
const { todayIST, monthRange, assertRemarkMonth, canEditMonth } = require('../utils/dates');
const { loadTeachingBatch, rosterFor } = require('./teachingScope');

// Roster for a month: students on the batch on the month's last day, or today if that day is still ahead.
function monthRoster(batch, month) {
  const end = monthRange(month).end;
  const today = todayIST();
  return rosterFor(batch, end < today ? end : today);
}

async function getRemarks(actor, batchId, month) {
  const batch = await loadTeachingBatch(actor, batchId);
  assertRemarkMonth(month, ROLES.OWNER); // any past month may be viewed; only the future is refused
  const roster = await monthRoster(batch, month);
  const remarks = await MonthlyRemark.find({ studentId: { $in: roster.map((s) => s._id) }, month })
    .populate('updatedBy', 'name')
    .lean();
  const byStudent = new Map(remarks.map((r) => [String(r.studentId), r]));
  return {
    batch: { _id: batch._id, name: batch.name },
    month,
    canEdit: canEditMonth(month, actor.role),
    rows: roster.map((s) => {
      const r = byStudent.get(String(s._id));
      return {
        studentId: s._id,
        regNo: s.regNo,
        name: s.name,
        text: r ? r.text : '',
        updatedBy: r && r.updatedBy ? { name: r.updatedBy.name } : null,
        updatedAt: r ? r.updatedAt : null,
      };
    }),
  };
}

async function saveRemarks(actor, body) {
  const batch = await loadTeachingBatch(actor, body.batchId);
  assertRemarkMonth(body.month, actor.role);
  const ids = body.remarks.map((r) => r.studentId);
  if (new Set(ids).size !== ids.length) throw new HttpError(422, 'DUPLICATE_STUDENT', 'The same student is listed twice');
  const roster = new Set((await monthRoster(batch, body.month)).map((s) => String(s._id)));
  if (actor.role === ROLES.TEACHER) {
    const outsideRoster = ids.filter((id) => !roster.has(id));
    const students = await Student.find({ _id: { $in: outsideRoster } }).select('batchId').lean();
    for (const student of students) await loadTeachingBatch(actor, student.batchId);
  }
  if (ids.some((id) => !roster.has(id))) throw new HttpError(422, 'STUDENT_NOT_IN_BATCH', 'A student is not in this batch');

  const ops = body.remarks.map(({ studentId, text }) => (text
    ? { updateOne: {
      filter: { studentId, month: body.month },
      update: { $set: { text, batchId: batch._id, centreId: batch.centreId, updatedBy: actor.id } },
      upsert: true,
    } }
    : { deleteOne: { filter: { studentId, month: body.month } } }));
  await MonthlyRemark.bulkWrite(ops);
  return getRemarks(actor, body.batchId, body.month);
}

module.exports = { getRemarks, saveRemarks };
