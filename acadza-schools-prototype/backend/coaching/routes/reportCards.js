const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/reportCards');
const c = require('../controllers/reportCardController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.get('/', validate({ query: v.listQuery }), c.list);
  router.get('/:studentId/pdf', validate({ params: v.studentParam, query: v.monthQuery }), c.pdf);
  router.get('/:studentId', validate({ params: v.studentParam, query: v.monthQuery }), c.get);
  return router;
};
