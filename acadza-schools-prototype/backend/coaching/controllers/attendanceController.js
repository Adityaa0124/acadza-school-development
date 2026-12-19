const attendanceService = require('../services/attendanceService');
const { ok } = require('../utils/respond');

const get = async (req, res) => ok(res, await attendanceService.getAttendance(req.user, req.valid.query));
const save = async (req, res) => ok(res, await attendanceService.saveAttendance(req.user, req.valid.body));
const listSessions = async (req, res) => ok(res, await attendanceService.listSessions(req.user, req.valid.query));
const studentAttendance = async (req, res) => ok(res, await attendanceService.studentAttendance(
  req.user, req.valid.params.studentId, req.valid.query.academicYear,
));

module.exports = { get, save, listSessions, studentAttendance };
