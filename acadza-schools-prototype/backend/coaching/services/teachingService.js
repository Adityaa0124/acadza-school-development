const { Batch, Centre, User, Student, AttendanceSession, SyllabusEntry, Test } = require('../models');
const { ROLES } = require('../constants');
const { todayIST, assertNotFutureDate, weekdayOf, mondayOf, weekRange, canEditDate } = require('../utils/dates');
const byId = require('../utils/byId');
const { teachingBatchFilter, loadTeachingBatch, inBatchOn, rosterFor } = require('./teachingScope');

// Batch cards for the teacher home. Two queries for names, one for counts, one for today's sessions.
async function toTeachingCards(batches, today) {
  if (batches.length === 0) return [];
  const ids = batches.map((b) => b._id);
  const centreIds = [...new Set(batches.map((b) => String(b.centreId)))];
  const teacherIds = [...new Set(batches.filter((b) => b.coachingTeacherId).map((b) => String(b.coachingTeacherId)))];
  const [centres, teachers, counts, sessions] = await Promise.all([
    Centre.find({ _id: { $in: centreIds } }).select('name').lean(),
    User.find({ _id: { $in: teacherIds } }).select('name').lean(),
    Student.aggregate([
      { $match: { batchId: { $in: ids }, ...inBatchOn(today) } },
      { $group: { _id: '$batchId', n: { $sum: 1 } } },
    ]),
    AttendanceSession.find({ batchId: { $in: ids }, date: today }).select('batchId').lean(),
  ]);
  const centreById = byId(centres);
  const teacherById = byId(teachers);
  const countById = new Map(counts.map((c) => [String(c._id), c.n]));
  const takenIds = new Set(sessions.map((s) => String(s.batchId)));
  const classDay = weekdayOf(today);

  return batches.map((b) => {
    const centre = centreById.get(String(b.centreId));
    const teacher = b.coachingTeacherId ? teacherById.get(String(b.coachingTeacherId)) : null;
    return {
      _id: b._id,
      name: b.name,
      course: b.course,
      grade: b.grade,
      academicYear: b.academicYear,
      centre: { _id: b.centreId, name: centre ? centre.name : null },
      teacher: teacher ? { _id: teacher._id, name: teacher.name } : null,
      schedule: { days: b.schedule.days, time: b.schedule.time },
      isActive: b.isActive,
      studentCount: countById.get(String(b._id)) || 0,
      classToday: b.schedule.days.includes(classDay),
      attendanceTakenToday: takenIds.has(String(b._id)),
    };
  });
}

const sortViews = (a, b) => (Number(b.classToday) - Number(a.classToday))
  || (Number(b.isActive) - Number(a.isActive))
  || b.academicYear.localeCompare(a.academicYear)
  || a.name.localeCompare(b.name);

async function listTeachingBatches(actor, query) {
  const today = todayIST();
  const filter = {
    ...teachingBatchFilter(actor),
    ...(actor.role === ROLES.OWNER && query.centreId ? { centreId: query.centreId } : {}),
  };
  const batches = await Batch.find(filter).lean();
  const views = (await toTeachingCards(batches, today)).sort(sortViews);
  return { today, weekday: weekdayOf(today), batches: views.slice(0, 100), truncated: views.length > 100 };
}

async function getTeachingBatch(actor, batchId, date) {
  const today = todayIST();
  const day = date === undefined ? today : date;
  assertNotFutureDate(day);

  const batch = await loadTeachingBatch(actor, batchId);
  const monday = mondayOf(day);
  const [[view], students, session, syllabus, recentTests] = await Promise.all([
    toTeachingCards([batch], today),
    rosterFor(batch, day),
    AttendanceSession.findOne({ batchId: batch._id, date: day }).lean(),
    SyllabusEntry.exists({ batchId: batch._id, weekStart: monday }),
    Test.find({ batchId: batch._id }).sort({ date: -1, _id: -1 }).limit(5).select('name subject date maxMarks').lean(),
  ]);
  const count = (status) => (session ? session.records.filter((r) => r.status === status).length : 0);

  return {
    batch: view,
    date: day,
    canEdit: canEditDate(day, actor.role),
    students,
    attendance: {
      taken: Boolean(session),
      present: count('P'),
      absent: count('A'),
      late: count('L'),
    },
    week: { ...weekRange(monday), syllabusEntered: Boolean(syllabus) },
    recentTests,
  };
}

module.exports = { listTeachingBatches, getTeachingBatch };
