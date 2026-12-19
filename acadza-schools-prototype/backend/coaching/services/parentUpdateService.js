const { Student, Centre, User, AttendanceSession, SyllabusEntry, Test, MessageLog } = require('../models');
const { loadTeachingBatch, rosterFor } = require('./teachingScope');
const { attendanceCounts } = require('./teachingMath');
const { buildWeeklyText } = require('./messageText');
const { getSender, parentNumber } = require('./messaging');
const { getSettings } = require('./settingsService');
const { todayIST, mondayOf, weekRange, assertTeachingWeek } = require('../utils/dates');
const { ROLES } = require('../constants');

async function buildWeeklyItems(batch, week, students) {
  const ids = students.map(s => s._id);
  const [sessions, syllabus, tests, settings] = await Promise.all([
    AttendanceSession.find({ 'records.studentId': { $in: ids }, date: { $gte: week.start, $lte: week.end } }).lean(),
    SyllabusEntry.findOne({ batchId: batch._id, weekStart: week.start }).lean(),
    Test.find({ 'marks.studentId': { $in: ids }, date: { $gte: week.start, $lte: week.end } }).lean(),
    getSettings(),
  ]);
  return students.map(student => {
    const id = String(student._id);
    const statuses = sessions.flatMap(s => s.records.filter(r => String(r.studentId) === id).map(r => r.status));
    const results = tests.flatMap(t => t.marks.filter(m => String(m.studentId) === id).map(m => ({ name: t.name, subject: t.subject, date: t.date, maxMarks: t.maxMarks, marks: m.marks })));
    const text = buildWeeklyText({ coachingName: settings.coachingName, studentName: student.name, batchName: batch.name, week, attendance: attendanceCounts(statuses), syllabus, tests: results });
    const { to, link } = getSender().prepare({ to: parentNumber(student), text });
    return { studentId: String(student._id), regNo: student.regNo, name: student.name, parentName: student.parentName, to, link, text };
  });
}
async function weekly(actor, { batchId, weekStart }) {
  const batch = await loadTeachingBatch(actor, batchId);
  const start = weekStart === undefined ? mondayOf(todayIST()) : weekStart;
  assertTeachingWeek(start, ROLES.OWNER);
  const week = weekRange(start);
  const roster = await rosterFor(batch, week.end < todayIST() ? week.end : todayIST());
  const ids = roster.map(s => s._id);
  const [students, centre, logs] = await Promise.all([
    Student.find({ _id: { $in: ids }, batchId: batch._id }).select('_id regNo name parentName parentPhone parentWhatsapp').lean(),
    Centre.findById(batch.centreId).select('name').lean(),
    MessageLog.aggregate([{ $match: { kind: 'weekly', period: start, batchId: batch._id, centreId: batch.centreId, studentId: { $in: ids } } }, { $sort: { at: -1, _id: -1 } }, { $group: { _id: '$studentId', log: { $first: '$$ROOT' } } }]),
  ]);
  const byStudent = new Map(students.map(s => [String(s._id), s]));
  const ordered = roster.map(s => byStudent.get(String(s._id))).filter(Boolean);
  const [items, users] = await Promise.all([buildWeeklyItems(batch, week, ordered), User.find({ _id: { $in: logs.map(x => x.log.actor).filter(Boolean) } }).select('name').lean()]);
  const names = new Map(users.map(u => [String(u._id), u.name]));
  const latest = new Map(logs.map(x => [String(x._id), x.log]));
  const counts = { total: items.length, sent: 0, failed: 0, notSent: 0 };
  for (const item of items) {
    const log = latest.get(item.studentId);
    item.lastLog = log ? { status: log.status, at: log.at, by: log.actor ? { name: names.get(String(log.actor)) || '' } : null, note: log.note } : null;
    if (log && (log.status === 'sent' || log.status === 'failed')) counts[log.status] += 1; else counts.notSent += 1;
  }
  return { week, batch: { _id: String(batch._id), name: batch.name, centre: { _id: String(centre._id), name: centre.name } }, counts, items };
}
module.exports = { weekly, buildWeeklyItems };
