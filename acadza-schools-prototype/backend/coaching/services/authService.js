const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, LoginTrack } = require('../models');
const { getConfig } = require('../config/env');
const { HttpError } = require('../utils/httpError');
const { normalizePhone } = require('../utils/phone');
const clock = require('../utils/clock');

const hashPassword = (plain) => bcrypt.hash(plain, getConfig().bcryptRounds);
const verifyPassword = (plain, hash) => (hash ? bcrypt.compare(plain, hash) : Promise.resolve(false));
// Compared against when the user does not exist, so both paths take similar time.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', getConfig().bcryptRounds);

function signToken(user) {
  const cfg = getConfig();
  return jwt.sign({ sub: String(user._id), tv: user.tokenVersion || 0, orgType: 'coaching' }, cfg.jwtSecret, { algorithm: 'HS256', expiresIn: cfg.jwtExpiresIn });
}

const BAD_LOGIN = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Wrong username or password');

async function login({ username, password }) {
  // A username match wins over a phone match, so the same input always reaches the same account.
  const phone = normalizePhone(username);
  const user = await User.findOne({ username: username.trim().toLowerCase() }).select('+password')
    || (phone && await User.findOne({ phone }).select('+password'));
  if (!user) { await bcrypt.compare(password, DUMMY_HASH); throw BAD_LOGIN(); }
  if (!(await verifyPassword(password, user.password))) throw BAD_LOGIN();
  if (user.isBlocked) throw new HttpError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Please contact the owner.');
  user.lastActive = clock.now();
  await user.save();
  await LoginTrack.findOneAndUpdate({ user: user._id }, { user: user._id, email: user.email }, { upsert: true });
  return { token: signToken(user), user: user.toJSON() };
}

async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
  return { user: user.toJSON() };
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+password');
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
  if (!(await verifyPassword(currentPassword, user.password))) {
    throw new HttpError(422, 'WRONG_PASSWORD', 'Current password is wrong');
  }
  const version = user.tokenVersion || 0;
  const hash = await hashPassword(newPassword);
  // Compare-and-set: applies only if the version is still the one we checked against.
  const { matchedCount } = await User.updateOne(
    { _id: user._id, tokenVersion: version },
    { $set: { password: hash }, $inc: { tokenVersion: 1 } },
  );
  if (matchedCount !== 1) {
    throw new HttpError(409, 'PASSWORD_CHANGED_CONCURRENTLY', 'Password was changed elsewhere. Sign in again and retry.');
  }
  return { token: signToken({ _id: user._id, tokenVersion: version + 1 }) };
}

module.exports = { hashPassword, verifyPassword, login, getMe, changePassword };
