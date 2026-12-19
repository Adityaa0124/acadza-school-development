const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { ROLES } = require('../constants');
const v = require('../validators/enrolments');
const c = require('../controllers/enrolmentController');
module.exports = function buildEnrolmentsRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.post('/restart-admission', validate({ params: v.studentParam, body: v.continuationBody }), c.restartAdmission);
  router.post('/', validate({ params: v.studentParam, body: v.continuationBody }), c.createContinuation);
  return router;
};
