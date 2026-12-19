const { MessageLog } = require('../models');
const { loadScopedStudent, loadTeachingBatch, rosterFor } = require('./teachingScope');
const { buildWeeklyItems } = require('./parentUpdateService');
const { buildReportCardText } = require('./messageText');
const { getSender, parentNumber } = require('./messaging');
const { getSettings } = require('./settingsService');
const { assertTeachingWeek, assertRemarkMonth, weekRange, todayIST } = require('../utils/dates');
const { ROLES } = require('../constants');
const { HttpError } = require('../utils/httpError');
const clock = require('../utils/clock');
async function create(actor, input) {
  const student = await loadScopedStudent(actor, input.studentId);
  if (!student.admittedAt) throw new HttpError(422, 'NOT_ADMITTED', 'This student is not admitted yet');
  const batch = await loadTeachingBatch(actor, input.batchId);
  if (String(student.batchId) !== String(batch._id)) throw new HttpError(422, 'STUDENT_NOT_IN_BATCH', 'Student is not in this batch');
  let text;
  if (input.kind === 'weekly') {
    assertTeachingWeek(input.period, ROLES.OWNER);
    const week = weekRange(input.period);
    const roster = await rosterFor(batch, week.end < todayIST() ? week.end : todayIST()); // same list as the weekly screen
    if (!roster.some((s) => String(s._id) === String(student._id))) throw new HttpError(422, 'STUDENT_NOT_IN_BATCH', 'Student was not in this batch that week');
    text = (await buildWeeklyItems(batch, week, [student]))[0].text;
  } else {
    assertRemarkMonth(input.period, ROLES.OWNER);
    const { coachingName } = await getSettings();
    text = buildReportCardText({ coachingName, studentName: student.name, month: input.period });
  }
  const sender = getSender();
  const { to, channel } = sender.prepare({ to: parentNumber(student), text });
  let log;
  try { log = await MessageLog.create({ ...input, centreId: batch.centreId, channel, to, text, actor: actor.id, at: clock.now() }); }
  catch (err) { if (err.code === 11000) throw new HttpError(409, 'ALREADY_SAVED', 'This request was already saved'); throw err; }
  return { log: { _id: String(log._id), kind: log.kind, period: log.period, status: log.status, note: log.note, at: log.at, by: { name: actor.name } } };
}
module.exports = { create };
