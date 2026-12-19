const express = require('express');
const { validate, objectIdParam } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { ROLES } = require('../constants');
const v = require('../validators/users');
const c = require('../controllers/userController');
module.exports = function buildUsersRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER));
  router.get('/', validate({ query: v.listQuery }), c.list);
  router.post('/', validate({ body: v.createBody }), c.create);
  router.patch('/:id', validate({ params: objectIdParam, body: v.patchBody }), c.update);
  router.post('/:id/reset-password', validate({ params: objectIdParam, body: v.resetBody }), c.resetPassword);
  return router;
};
