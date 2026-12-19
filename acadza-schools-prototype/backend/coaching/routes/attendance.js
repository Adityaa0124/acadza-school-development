const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/attendance');
const c = require('../controllers/attendanceController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF, ROLES.TEACHER));
  router.get('/sessions', validate({ query: v.sessionsQuery }), c.listSessions);
  router.get('/', validate({ query: v.getQuery }), c.get);
  router.put('/', validate({ body: v.putBody }), c.save);
  return router;
};
