const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { ROLES } = require('../constants');
const v = require('../validators/parentUpdates');
const c = require('../controllers/parentUpdateController');
module.exports = function buildRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.get('/weekly', validate({ query: v.weeklyQuery }), c.weekly);
  return router;
};
