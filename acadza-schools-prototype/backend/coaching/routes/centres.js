const express = require('express');
const { validate, objectIdParam } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/centres');
const c = require('../controllers/centreController');
module.exports = function buildCentresRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth);
  router.get('/', requireRole(ROLES.OWNER, ROLES.STAFF), c.list);
  router.post('/', requireRole(ROLES.OWNER), validate({ body: v.createBody }), c.create);
  router.patch('/:id', requireRole(ROLES.OWNER), validate({ params: objectIdParam, body: v.patchBody }), c.update);
  return router;
};
