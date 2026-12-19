const os = require('node:os');
const path = require('node:path');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-1234567890';
process.env.JWT_EXPIRES_IN = '12h';
process.env.BCRYPT_ROUNDS = '4';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `lms-test-uploads-${process.pid}`);
