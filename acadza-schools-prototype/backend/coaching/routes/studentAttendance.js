const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/attendance');
const c = require('../controllers/attendanceController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.get('/', validate({ params: v.studentParam, query: v.studentQuery }), c.studentAttendance);
  return router;
};
