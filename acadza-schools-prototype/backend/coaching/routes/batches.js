const express = require('express');
const { validate, objectIdParam } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/batches');
const c = require('../controllers/batchController');
module.exports = function buildBatchesRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth);
  router.get('/', requireRole(ROLES.OWNER, ROLES.STAFF), validate({ query: v.listQuery }), c.list);
  router.get('/:id', requireRole(ROLES.OWNER, ROLES.STAFF), validate({ params: objectIdParam }), c.get);
  router.post('/', requireRole(ROLES.OWNER), validate({ body: v.createBody }), c.create);
  router.patch('/:id', requireRole(ROLES.OWNER), validate({ params: objectIdParam, body: v.patchBody }), c.update);
  router.delete('/:id', requireRole(ROLES.OWNER), validate({ params: objectIdParam }), c.remove);
  return router;
};
