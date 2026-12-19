const { rateLimit } = require('express-rate-limit');
const { HttpError } = require('../utils/httpError');
// A new limiter per app instance (tests create many apps). Counts only failed requests.
function failedAttemptLimiter(keyGenerator) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (req, res, next) => next(new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many sign-in attempts. Try again in 15 minutes.')),
  });
}
function loginLimiter() {
  return failedAttemptLimiter();
}
// Failed current-password checks: per IP, and per account (req.user comes from requireAuth).
function currentPasswordLimiters() {
  return [failedAttemptLimiter(), failedAttemptLimiter((req) => `account:${req.user.id}`)];
}
module.exports = { loginLimiter, currentPasswordLimiters };
