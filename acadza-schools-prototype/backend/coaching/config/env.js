const path = require('node:path');
let loaded = false;

function loadDotenv() {
  if (loaded || process.env.NODE_ENV === 'test') return;
  loaded = true;
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
}

// Read lazily on every call so tests can change process.env.
function getConfig() {
  loadDotenv();
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 5000),
    // Inside the school app the database is the school's MONGO_DEV_URI (one connection, shared).
    mongoUri: process.env.MONGO_URI || process.env.MONGO_DEV_URI,
    // Falls back to the school's TOKEN_SECRET. Safe because both sides check the token's orgType
    // (and use different claims and user collections); a separate JWT_SECRET is still preferred.
    jwtSecret: process.env.JWT_SECRET || process.env.TOKEN_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    uploadDir: path.resolve(__dirname, '../..', process.env.UPLOAD_DIR || 'uploads'),
    bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
    // Set to 1 behind one reverse proxy (Render, Vercel), so rate limits count each visitor, not the proxy.
    trustProxy: Number(process.env.TRUST_PROXY || 0),
  };
}

function assertConfig(cfg) {
  if (!cfg.mongoUri) throw new Error('MONGO_URI (or MONGO_DEV_URI) is missing in backend/.env');
  if (!cfg.jwtSecret || cfg.jwtSecret.length < 32 || cfg.jwtSecret.startsWith('replace-with')) {
    throw new Error('JWT_SECRET (or TOKEN_SECRET) in backend/.env must be a random string of at least 32 characters');
  }
}

module.exports = { getConfig, assertConfig };
