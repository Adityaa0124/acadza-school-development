const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { getConfig } = require('../config/env');
const { HttpError } = require('../utils/httpError');

const unauth = () => new HttpError(401, 'UNAUTHENTICATED', 'Please sign in again');

async function requireAuth(req, res, next) {
  try {
    const match = /^Bearer ([^\s]+)$/.exec(req.get('authorization') || '');
    if (!match) throw unauth();
    let payload;
    try {
      payload = jwt.verify(match[1], getConfig().jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw unauth();
    }
    // A school token (orgType 'school' or none) never opens a coaching route.
    if (payload.orgType !== 'coaching') throw unauth();
    if (typeof payload.sub !== 'string' || !/^[a-f\d]{24}$/i.test(payload.sub)) throw unauth();
    // Role, centre and blocked flag come from the database on every request.
    const user = await User.findById(payload.sub).select('role centreId name username isBlocked tokenVersion').lean();
    if (!user || user.isBlocked || (user.tokenVersion || 0) !== payload.tv) throw unauth();
    req.user = {
      id: String(user._id),
      role: user.role,
      centreId: user.centreId ? String(user.centreId) : null,
      name: user.name,
      username: user.username,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'FORBIDDEN', 'You do not have access to this'));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
