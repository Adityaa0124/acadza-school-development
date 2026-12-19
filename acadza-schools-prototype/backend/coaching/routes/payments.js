const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { ROLES } = require('../constants');
const v = require('../validators/payments');
const c = require('../controllers/paymentController');
module.exports = function buildPaymentsRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.get('/', validate({ params: v.feeParam }), c.list);
  router.post('/', validate({ params: v.feeParam, body: v.paymentBody }), c.create);
  return router;
};
