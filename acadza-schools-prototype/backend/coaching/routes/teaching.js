const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/teaching');
const c = require('../controllers/teachingController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF, ROLES.TEACHER));
  router.get('/batches', validate({ query: v.listQuery }), c.list);
  router.get('/batches/:batchId', validate({ params: v.batchParam, query: v.dateQuery }), c.get);
  return router;
};
