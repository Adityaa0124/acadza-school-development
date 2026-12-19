const mongoose = require('mongoose');
const { AttendanceSession, Student, User, Fee } = require('../models');
const { HttpError } = require('../utils/httpError');
const clock = require('../utils/clock');
const { assertTeachingDate, assertNotFutureDate, canEditDate, resolveRange } = require('../utils/dates');
const { attendanceCounts } = require('./teachingMath');
const { loadTeachingBatch, rosterFor, loadScopedStudent } = require('./teachingScope');

const DEFAULT_RANGE_DAYS = 30;

async function namesById(ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  const users = unique.length ? await User.find({ _id: { $in: unique } }).select('name').lean() : [];
  return new Map(users.map((u) => [String(u._id), { name: u.name }]));
}

// Rows = roster (status or null) plus students in the saved session who have since left the batch.
async function buildView(actor, batch, date, roster, session) {
  const saved = new Map((session ? session.records : []).map((r) => [String(r.studentId), r.status]));
  const rosterIds = new Set(roster.map((s) => String(s._id)));
  const leftIds = [...saved.keys()].filter((id) => !rosterIds.has(id));
  const left = leftIds.length
    ? await Student.find({ _id: { $in: leftIds } }).select('_id regNo name').sort({ name: 1, regNo: 1 }).lean()
    : [];
  const row = (s, leftBatch) => ({
    studentId: String(s._id), regNo: s.regNo, name: s.name, status: saved.get(String(s._id)) ?? null, leftBatch,
  });
  const rows = [...roster.map((s) => row(s, false)), ...left.map((s) => row(s, true))];
  const statuses = rows.map((r) => r.status).filter(Boolean);
  const names = await namesById(session ? [session.takenBy, session.updatedBy] : []);
  const counts = attendanceCounts(statuses);

  return {
    batch: { _id: batch._id, name: batch.name },
    date,
    canEdit: canEditDate(date, actor.role),
    rows,
    session: session ? {
      takenBy: names.get(String(session.takenBy)),
      takenAt: session.takenAt,
      updatedBy: names.get(String(session.updatedBy)),
      updatedAt: session.updatedAt,
      editCount: session.editCount,
    } : null,
    summary: {
      ...counts,
      sessions: session ? 1 : 0,
      total: rows.length,
      marked: statuses.length,
    },
  };
}

async function loadView(actor, batch, date) {
  const [roster, session] = await Promise.all([
    rosterFor(batch, date),
    AttendanceSession.findOne({ batchId: batch._id, date }).lean(),
  ]);
  return buildView(actor, batch, date, roster, session);
}

async function getAttendance(actor, { batchId, date }) {
  assertNotFutureDate(date);
  const batch = await loadTeachingBatch(actor, batchId);
  return loadView(actor, batch, date);
}

async function saveAttendance(actor, input) {
  const batch = await loadTeachingBatch(actor, input.batchId);
  assertTeachingDate(input.date, actor.role);
  const sent = new Map();
  for (const r of input.records) {
    if (sent.has(r.studentId)) throw new HttpError(422, 'DUPLICATE_STUDENT', 'A student appears twice');
    sent.set(r.studentId, r.status);
  }
  const [roster, existing] = await Promise.all([
    rosterFor(batch, input.date),
    AttendanceSession.findOne({ batchId: batch._id, date: input.date }).lean(),
  ]);
  const previous = existing ? existing.records : [];
  const allowed = new Set([...roster.map((s) => String(s._id)), ...previous.map((r) => String(r.studentId))]);
  for (const id of sent.keys()) {
    if (!allowed.has(id)) throw new HttpError(422, 'STUDENT_NOT_IN_BATCH', 'A student is not in this batch on this date');
  }
  const missing = roster.filter((s) => !sent.has(String(s._id)));
  if (missing.length) {
    throw new HttpError(422, 'ATTENDANCE_INCOMPLETE', 'Mark every student before saving',
      missing.map((s) => ({ path: 'records', message: `${s.name} is not marked` })));
  }
  const records = [
    ...[...sent].map(([studentId, status]) => ({ studentId, status })),
    ...previous.filter((r) => !sent.has(String(r.studentId))), // left the batch since; keep as saved
  ];
  const update = {
    $set: { records, updatedBy: actor.id, centreId: batch.centreId, academicYear: batch.academicYear },
    $setOnInsert: { takenBy: actor.id, takenAt: clock.now() },
    ...(existing ? { $inc: { editCount: 1 } } : {}),
  };
  const filter = { batchId: batch._id, date: input.date };
  const opts = { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true, includeResultMetadata: true };
  try {
    const { lastErrorObject } = await AttendanceSession.findOneAndUpdate(filter, update, opts);
    // A concurrent first save may have created the session after our read: this save is then an edit.
    if (!existing && lastErrorObject.updatedExisting) await AttendanceSession.updateOne(filter, { $inc: { editCount: 1 } });
  } catch (err) {
    if (err.code !== 11000) throw err;
    // Two first saves at the same moment: the other one created the session; apply ours as an edit.
    await AttendanceSession.findOneAndUpdate({ batchId: batch._id, date: input.date },
      { $set: update.$set, $inc: { editCount: 1 } }, { returnDocument: 'after', runValidators: true });
  }
  return loadView(actor, batch, input.date);
}

async function listSessions(actor, { batchId, from, to }) {
  const { from: start, to: end } = resolveRange({ from, to }, DEFAULT_RANGE_DAYS);
  const batch = await loadTeachingBatch(actor, batchId);
  const found = await AttendanceSession.find({ batchId: batch._id, date: { $gte: start, $lte: end } })
    .sort({ date: -1 }).lean();
  const names = await namesById(found.map((s) => s.takenBy));
  return {
    sessions: found.map((s) => {
      const statuses = s.records.map((r) => r.status);
      const c = attendanceCounts(statuses);
      return {
        date: s.date, total: statuses.length, present: c.present, absent: c.absent, late: c.late, percent: c.percent,
        takenBy: names.get(String(s.takenBy)), editCount: s.editCount,
      };
    }),
  };
}

async function studentAttendance(actor, studentId, academicYear) {
  const student = await loadScopedStudent(actor, studentId);
  const fee = academicYear ? null : await Fee.findById(student.currentFeeId).select('academicYear').lean();
  const year = academicYear ?? (fee ? fee.academicYear : null);
  const id = new mongoose.Types.ObjectId(String(student._id));
  const rows = await AttendanceSession.aggregate([
    { $match: { academicYear: year, 'records.studentId': id } },
    { $unwind: '$records' },
    { $match: { 'records.studentId': id } },
    { $group: { _id: { $substrCP: ['$date', 0, 7] }, statuses: { $push: '$records.status' } } },
    { $sort: { _id: 1 } },
  ]);
  const summary = attendanceCounts(rows.flatMap((r) => r.statuses));
  return {
    academicYear: year,
    summary,
    months: rows.map((r) => {
      const c = attendanceCounts(r.statuses);
      return { month: r._id, sessions: c.sessions, attended: c.attended, percent: c.percent };
    }),
  };
}

module.exports = { getAttendance, saveAttendance, listSessions, studentAttendance };
