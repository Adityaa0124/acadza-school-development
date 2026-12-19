const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { ROLES } = require('../constants');
const v = require('../validators/fees');
const c = require('../controllers/feeController');
module.exports = function buildFeesRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth);
  router.get('/discount-requests', requireRole(ROLES.OWNER), c.listDiscountRequests);
  router.get('/:feeId', requireRole(ROLES.OWNER, ROLES.STAFF), validate({ params: v.feeParam }), c.get);
  router.put('/:feeId/instalments', requireRole(ROLES.OWNER, ROLES.STAFF), validate({ params: v.feeParam, body: v.instalmentsBody }), c.updateInstalments);
  router.post('/:feeId/discount', requireRole(ROLES.OWNER, ROLES.STAFF), validate({ params: v.feeParam, body: v.discountBody }), c.setDiscount);
  router.post('/:feeId/discount/approve', requireRole(ROLES.OWNER), validate({ params: v.feeParam }), c.approve);
  router.post('/:feeId/discount/reject', requireRole(ROLES.OWNER), validate({ params: v.feeParam }), c.reject);
  return router;
};
