const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/syllabus');
const c = require('../controllers/syllabusController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF, ROLES.TEACHER));
  router.get('/', validate({ query: v.listQuery }), c.list);
  router.put('/', validate({ body: v.saveBody }), c.save);
  return router;
};
