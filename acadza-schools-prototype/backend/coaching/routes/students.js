const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate, objectIdParam } = require('../middlewares/validate');
const { imageUpload } = require('../middlewares/upload');
const { ROLES } = require('../constants');
const v = require('../validators/students');
const c = require('../controllers/studentController');
module.exports = function buildStudentsRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.get('/', validate({ query: v.listQuery }), c.list);
  router.post('/', validate({ body: v.createBody }), c.register);
  router.get('/phone-check', validate({ query: v.phoneQuery }), c.phoneCheck);
  router.get('/:id', validate({ params: objectIdParam }), c.get);
  router.patch('/:id', validate({ params: objectIdParam, body: v.patchBody }), c.update);
  router.get('/:id/photo', validate({ params: objectIdParam }), c.getPhoto);
  router.post('/:id/photo', validate({ params: objectIdParam }), imageUpload('photo'), c.setPhoto);
  return router;
};
