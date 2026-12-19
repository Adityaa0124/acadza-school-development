const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { ROLES } = require('../constants');
const v = require('../validators/reports');
const c = require('../controllers/dashboardController');
module.exports = function buildDashboardRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER));
  router.get('/', validate({ query: v.dashboardQuery }), c.get);
  return router;
};
