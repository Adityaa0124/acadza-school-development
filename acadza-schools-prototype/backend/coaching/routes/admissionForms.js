const express = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { ROLES } = require('../constants');
const v = require('../validators/fees');
const c = require('../controllers/admissionFormController');
module.exports = function buildAdmissionFormsRouter() {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth, requireRole(ROLES.OWNER, ROLES.STAFF));
  router.get('/', validate({ params: v.feeParam }), c.download);
  return router;
};
