const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { getConfig } = require('./config/env');
const buildApiRouter = require('./routes');
const { notFound } = require('./middlewares/notFound');
const { errorHandler } = require('./middlewares/errorHandler');

// The whole coaching API as one mountable sub-app: its own security headers, CORS, 100 kb body
// limit, 404 and error shape, so nothing of the school app's middleware leaks in or out.
// Mounted by ../app.js at /coaching/api/v1.
function createCoachingModule() {
  const cfg = getConfig();
  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', cfg.trustProxy);
  // cross-origin resource policy relaxed so the web app can show the logo served by the API
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: cfg.corsOrigin, exposedHeaders: ['Content-Disposition'] }));
  app.use(express.json({ limit: '100kb' }));
  app.use(buildApiRouter());
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
module.exports = createCoachingModule;
