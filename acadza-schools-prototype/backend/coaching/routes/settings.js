const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { imageUpload } = require('../middlewares/upload');
const { ROLES } = require('../constants');
const v = require('../validators/settings');
const c = require('../controllers/settingsController');

module.exports = function buildSettingsRouter() {
  const router = express.Router({ mergeParams: true });
  router.get('/public', c.getPublic);
  router.get('/logo', c.getLogo);
  router.put('/', requireAuth, requireRole(ROLES.OWNER), validate({ body: v.updateBody }), c.update);
  // requireAuth runs before multer so anonymous uploads are rejected without reading the file.
  router.post('/logo', requireAuth, requireRole(ROLES.OWNER), imageUpload('logo'), c.uploadLogo);
  return router;
};
