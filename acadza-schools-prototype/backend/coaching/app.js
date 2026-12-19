const express = require('express');
const { getConfig } = require('./config/env');
const createCoachingModule = require('./index');
const { notFound } = require('./middlewares/notFound');
const { errorHandler } = require('./middlewares/errorHandler');

// The coaching module on its own, at /api/v1, for the coaching tests (tests/coaching).
// In the running server it is mounted inside the school app (../app.js) at /coaching/api/v1.
function createApp() {
  const cfg = getConfig();
  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', cfg.trustProxy);
  app.use('/api/v1', createCoachingModule());
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
module.exports = { createApp };
