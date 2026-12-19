const { Batch, Centre, AttendanceSession, Test, MonthlyRemark, MessageLog } = require('../models');
const { centreFilter } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');
const { todayIST, monthRange, monthLabel, assertNotFutureMonth } = require('../utils/dates');
const { attendanceCounts, testPercent, subjectAverages, overallAverage } = require('./teachingMath');
const { loadScopedStudent, rosterFor } = require('./teachingScope');
const { getSettings } = require('./settingsService');
const { getSender, parentNumber } = require('./messaging');
const { buildReportCardText } = require('./messageText');
const { renderReportCardPdf } = require('./reportCardPdf');

// One query per collection for all the given students in the month.
async function monthData(studentIds, month) {
  const { start, end } = monthRange(month);
  const [sessions, tests, remarks, logs] = await Promise.all([
    AttendanceSession.find({ 'records.studentId': { $in: studentIds }, date: { $gte: start, $lte: end } }).select('records batchId date').lean(),
    Test.find({ 'marks.studentId': { $in: studentIds }, date: { $gte: start, $lte: end } }).select('name subject date maxMarks marks').sort({ date: 1, name: 1 }).lean(),
    MonthlyRemark.find({ studentId: { $in: studentIds }, month }).populate('updatedBy', 'name').lean(),
    MessageLog.find({ kind: 'report_card', period: month, studentId: { $in: studentIds } }).sort({ at: -1 }).populate('actor', 'name').lean(),
  ]);
  return { sessions, tests, remarks, logs };
}

// The month's figures for one student, from the data loaded by monthData.
function summarise(studentId, data) {
  const key = String(studentId);
  const statuses = [];
  let lastSession = null; // the batch the student last attended in the month
  for (const s of data.sessions) {
    for (const r of s.records) {
      if (String(r.studentId) !== key) continue;
      statuses.push(r.status);
      if (!lastSession || s.date > lastSession.date) lastSession = s;
    }
  }

  const tests = [];
  for (const t of data.tests) {
    const mark = t.marks.find((m) => String(m.studentId) === key);
    if (mark) tests.push({ name: t.name, subject: t.subject, date: t.date, maxMarks: t.maxMarks, marks: mark.marks, percent: testPercent(mark.marks, t.maxMarks) });
  }

  const remark = data.remarks.find((r) => String(r.studentId) === key);
  const log = data.logs.find((l) => String(l.studentId) === key);
  return {
    attendedBatchId: lastSession && lastSession.batchId,
    attendance: attendanceCounts(statuses),
    tests,
    subjects: subjectAverages(tests),
    overall: overallAverage(tests),
    remark: remark ? { text: remark.text, by: { name: remark.updatedBy?.name ?? null } } : null,
    lastLog: log ? { status: log.status, at: log.at, by: { name: log.actor?.name ?? null }, note: log.note } : null,
  };
}

// ReportCardView, built fresh every time (not stored), plus the WhatsApp message for the parent.
async function buildReportCard(actor, studentId, month) {
  assertNotFutureMonth(month);
  const student = await loadScopedStudent(actor, studentId);
  if (!student.admittedAt) throw new HttpError(422, 'NOT_ADMITTED', 'This student is not admitted yet');
  const [settings, data] = await Promise.all([getSettings(), monthData([student._id], month)]);
  const m = summarise(student._id, data);
  // A past month names the batch the student attended then; with no sessions it falls back to the current batch.
  const batch = await Batch.findById(m.attendedBatchId || student.batchId).lean();
  const centre = await Centre.findById(batch.centreId).lean();
  const reportCard = {
    month, monthLabel: monthLabel(month), generatedOn: todayIST(),
    coachingName: settings.coachingName, logo: settings.logo,
    student: { _id: String(student._id), name: student.name, regNo: student.regNo, grade: student.grade, photo: student.photo },
    batch: { _id: String(batch._id), name: batch.name, academicYear: batch.academicYear },
    centre: { name: centre.name },
    attendance: m.attendance,
    tests: m.tests,
    subjects: m.subjects,
    overall: m.overall,
    remark: m.remark,
  };
  const text = buildReportCardText({ coachingName: settings.coachingName, studentName: student.name, month });
  const { to, link } = getSender().prepare({ to: parentNumber(student), text });
  return { reportCard, message: { to, link, text }, lastLog: m.lastLog };
}

// One batch, one month: each admitted student on the roster with a short summary.
async function listReportCards(actor, batchId, month) {
  assertNotFutureMonth(month);
  const batch = await Batch.findOne({ _id: batchId, ...centreFilter(actor) }).lean();
  if (!batch) throw new HttpError(404, 'NOT_FOUND', 'Batch not found');
  const { end } = monthRange(month);
  const today = todayIST();
  const students = await rosterFor(batch, end < today ? end : today);
  const data = await monthData(students.map((s) => s._id), month);

  const rows = students.map((s) => {
    const m = summarise(s._id, data);
    return {
      studentId: String(s._id), regNo: s.regNo, name: s.name,
      attendancePercent: m.attendance.percent, testsSat: m.overall.sat, testsTotal: m.tests.length,
      hasRemark: Boolean(m.remark), lastLog: m.lastLog,
    };
  });
  const sent = rows.filter((r) => r.lastLog?.status === 'sent').length;
  const failed = rows.filter((r) => r.lastLog?.status === 'failed').length;
  return {
    batch: { _id: String(batch._id), name: batch.name, academicYear: batch.academicYear },
    month,
    counts: { total: rows.length, sent, failed, notSent: rows.length - sent - failed },
    students: rows,
  };
}

async function getReportCardPdf(actor, studentId, month) {
  const { reportCard } = await buildReportCard(actor, studentId, month);
  const safeRegNo = reportCard.student.regNo.replace(/[^\w-]/g, '_');
  return { buffer: await renderReportCardPdf(reportCard), fileName: `report-card-${safeRegNo}-${reportCard.month}.pdf` };
}

module.exports = { buildReportCard, listReportCards, getReportCardPdf };
