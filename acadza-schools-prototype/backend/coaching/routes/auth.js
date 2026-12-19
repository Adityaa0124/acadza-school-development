const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireAuth } = require('../middlewares/auth');
const { loginLimiter, currentPasswordLimiters } = require('../middlewares/rateLimit');
const v = require('../validators/auth');
const c = require('../controllers/authController');
module.exports = function buildAuthRouter() {
  const router = express.Router({ mergeParams: true });
  router.post('/login', loginLimiter(), validate({ body: v.loginBody }), c.login);
  router.get('/me', requireAuth, c.me);
  router.post('/change-password', requireAuth, currentPasswordLimiters(), validate({ body: v.changePasswordBody }), c.changePassword);
  return router;
};
