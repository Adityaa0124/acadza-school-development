const { Test, Student, User } = require('../models');
const { HttpError } = require('../utils/httpError');
const { assertTeachingDate, canEditDate, resolveRange } = require('../utils/dates');
const { overallAverage, testPercent } = require('./teachingMath');
const { loadTeachingBatch, rosterFor } = require('./teachingScope');

const DEFAULT_RANGE_DAYS = 91;
const notFound = () => new HttpError(404, 'NOT_FOUND', 'Test not found');

// Average and counts from stored marks.
function statsOf(entries, maxMarks) {
  const { sat, percent } = overallAverage(entries.map((e) => ({ marks: e.marks, maxMarks })));
  return { entered: sat, absent: entries.length - sat, average: percent };
}

async function nameMap(ids) {
  const users = await User.find({ _id: { $in: ids } }).select('name').lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}

// Loads only the batch id first, checks the batch scope, and only then loads the test.
async function loadScopedTest(actor, id) {
  const ref = await Test.findById(id).select('batchId').lean();
  if (!ref) throw notFound();
  const batch = await loadTeachingBatch(actor, ref.batchId); // 404 for other teacher / centre
  const test = await Test.findById(id).lean();
  return { batch, test };
}

async function buildView(batch, test, role) {
  const saved = new Map(test.marks.map((m) => [String(m.studentId), m.marks]));
  const roster = await rosterFor(batch, test.date);
  const rosterIds = new Set(roster.map((s) => String(s._id)));
  const leftIds = test.marks.map((m) => m.studentId).filter((id) => !rosterIds.has(String(id)));
  const [left, names] = await Promise.all([
    Student.find({ _id: { $in: leftIds } }).select('regNo name').lean(),
    nameMap([test.createdBy, test.updatedBy]),
  ]);
  const rows = [
    ...roster.map((s) => ({ studentId: s._id, regNo: s.regNo, name: s.name, marks: saved.get(String(s._id)) ?? null, leftBatch: false })),
    ...left.map((s) => ({ studentId: s._id, regNo: s.regNo, name: s.name, marks: saved.get(String(s._id)), leftBatch: true })),
  ]
    .map((r) => ({ ...r, percent: testPercent(r.marks, test.maxMarks) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.regNo.localeCompare(b.regNo));

  return {
    _id: test._id,
    batch: { _id: batch._id, name: batch.name },
    name: test.name,
    subject: test.subject,
    date: test.date,
    maxMarks: test.maxMarks,
    remark: test.remark,
    rows,
    stats: { students: rows.length, ...statsOf(rows, test.maxMarks) },
    createdBy: { name: names.get(String(test.createdBy)) ?? null },
    updatedBy: { name: names.get(String(test.updatedBy)) ?? null },
    updatedAt: test.updatedAt,
    canEdit: canEditDate(test.date, role),
  };
}

// Checks the marks sent against the roster and returns the marks to store.
// `saved` (Map studentId -> marks) is the stored record on update; students who left keep their mark when not sent.
async function checkMarks(batch, date, sent, maxMarks, saved = new Map()) {
  const sentIds = sent.map((m) => String(m.studentId));
  if (new Set(sentIds).size !== sentIds.length) {
    throw new HttpError(422, 'DUPLICATE_STUDENT', 'A student is listed twice');
  }
  const roster = await rosterFor(batch, date);
  const rosterIds = new Set(roster.map((s) => String(s._id)));
  if (sentIds.some((id) => !rosterIds.has(id) && !saved.has(id))) {
    throw new HttpError(422, 'STUDENT_NOT_IN_BATCH', 'A student is not in this batch');
  }
  const sentSet = new Set(sentIds);
  const missing = roster.filter((s) => !sentSet.has(String(s._id)));
  if (missing.length) {
    throw new HttpError(422, 'MARKS_INCOMPLETE', 'Some students have no marks',
      missing.map((s) => ({ message: `${s.name} has no marks. Leave the box empty to mark absent.` })));
  }
  const kept = [...saved].filter(([id]) => !sentSet.has(id)).map(([id, marks]) => ({ studentId: id, marks }));
  const all = [...sent.map((m) => ({ studentId: m.studentId, marks: m.marks })), ...kept];
  // The kept marks are checked too: lowering the maximum must not leave a saved mark above it.
  const nameById = new Map((await Student.find({ _id: { $in: all.map((m) => m.studentId) } }).select('name').lean())
    .map((s) => [String(s._id), s.name]));
  const bad = all
    .filter((m) => m.marks !== null && m.marks !== undefined)
    .filter((m) => m.marks < -maxMarks || m.marks > maxMarks || Math.abs(Math.round(m.marks * 100) - m.marks * 100) > 1e-6)
    .map((m) => ({ message: `${nameById.get(String(m.studentId))}: marks must be between -${maxMarks} and ${maxMarks}, with at most 2 decimals` }));
  if (bad.length) throw new HttpError(422, 'MARKS_OUT_OF_RANGE', 'Some marks are out of range', bad);

  if (roster.length && all.every((m) => m.marks === null)) {
    throw new HttpError(422, 'NO_MARKS', 'Enter at least one mark, or add the test when marks are ready');
  }
  return all;
}

async function listTests(actor, query) {
  const batch = await loadTeachingBatch(actor, query.batchId);
  const { from, to } = resolveRange(query, DEFAULT_RANGE_DAYS);

  const tests = await Test.find({ batchId: batch._id, date: { $gte: from, $lte: to } })
    .sort({ date: -1, _id: -1 }).limit(100).lean();
  return {
    batch: { _id: batch._id, name: batch.name },
    tests: tests.map((t) => ({
      _id: t._id, name: t.name, subject: t.subject, date: t.date, maxMarks: t.maxMarks,
      ...statsOf(t.marks, t.maxMarks),
    })),
  };
}

async function getTest(actor, id) {
  const { batch, test } = await loadScopedTest(actor, id);
  return buildView(batch, test, actor.role);
}

async function createTest(actor, input) {
  const batch = await loadTeachingBatch(actor, input.batchId);
  assertTeachingDate(input.date, actor.role);
  const marks = await checkMarks(batch, input.date, input.marks, input.maxMarks);
  let test;
  try {
    test = await Test.create({
      batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear,
      name: input.name, subject: input.subject, date: input.date, maxMarks: input.maxMarks, remark: input.remark,
      marks, createdBy: actor.id, updatedBy: actor.id, requestId: input.requestId,
    });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'ALREADY_SAVED', 'This test was already saved');
    throw err;
  }
  return buildView(batch, test.toObject(), actor.role);
}

async function updateTest(actor, id, input) {
  const { batch, test } = await loadScopedTest(actor, id);
  assertTeachingDate(test.date, actor.role);
  assertTeachingDate(input.date, actor.role);
  const saved = new Map(test.marks.map((m) => [String(m.studentId), m.marks]));
  const marks = await checkMarks(batch, input.date, input.marks, input.maxMarks, saved);
  const updated = await Test.findByIdAndUpdate(id, {
    $set: {
      name: input.name, subject: input.subject, date: input.date, maxMarks: input.maxMarks, remark: input.remark,
      marks, updatedBy: actor.id,
    },
  }, { returnDocument: 'after', runValidators: true }).lean();
  return buildView(batch, updated, actor.role);
}

async function deleteTest(actor, id) {
  const { test } = await loadScopedTest(actor, id);
  assertTeachingDate(test.date, actor.role);
  await Test.deleteOne({ _id: id });
}

module.exports = { listTests, getTest, createTest, updateTest, deleteTest };
