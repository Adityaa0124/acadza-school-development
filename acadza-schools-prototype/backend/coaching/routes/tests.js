const express = require('express');
const { validate, objectIdParam } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/tests');
const c = require('../controllers/testController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF, ROLES.TEACHER));
  router.get('/', validate({ query: v.listQuery }), c.list);
  router.post('/', validate({ body: v.createBody }), c.create);
  router.get('/:id', validate({ params: objectIdParam }), c.get);
  router.put('/:id', validate({ params: objectIdParam, body: v.updateBody }), c.update);
  router.delete('/:id', validate({ params: objectIdParam }), c.remove);
  return router;
};
