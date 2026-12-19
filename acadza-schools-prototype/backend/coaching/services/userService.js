const { User, Centre, Batch, USER_PUBLIC_PROJECTION } = require('../models');
const { ROLES } = require('../constants');
const { HttpError } = require('../utils/httpError');
const { hashPassword } = require('./authService');
const { normalizePhone } = require('../utils/phone');

const userNotFound = () => new HttpError(404, 'NOT_FOUND', 'User not found');
const centreNotFound = () => new HttpError(404, 'NOT_FOUND', 'Centre not found');
const cannotChangeSelf = () => new HttpError(422, 'CANNOT_CHANGE_SELF', 'You cannot change this on your own account');
const ownerLocked = () => new HttpError(422, 'OWNER_ACCOUNT_LOCKED', 'Owner accounts cannot be changed here');

// Maps a unique-index violation to a 409; anything else is rethrown unchanged.
function rethrowDuplicate(err) {
  if (err.code === 11000 && err.keyPattern && err.keyPattern.username) {
    throw new HttpError(409, 'USERNAME_TAKEN', 'That username is already taken');
  }
  if (err.code === 11000 && err.keyPattern && err.keyPattern.phone) {
    throw new HttpError(409, 'PHONE_TAKEN', 'That phone number is already registered');
  }
  throw err;
}

// Login accepts a username or a phone, so neither may equal another account's other identifier.
async function assertLoginFree({ username, phone }, selfId = null) {
  const others = selfId ? { _id: { $ne: selfId } } : {};
  const asPhone = username && normalizePhone(username);
  if (asPhone && await User.exists({ ...others, phone: asPhone })) {
    throw new HttpError(409, 'USERNAME_TAKEN', 'That username is another user\'s phone number');
  }
  if (phone) {
    const numeric = await User.find({ ...others, username: /^[0-9._-]+$/ }).select('username').lean();
    if (numeric.some((u) => normalizePhone(u.username) === phone)) {
      throw new HttpError(409, 'PHONE_TAKEN', 'That phone number is another user\'s username');
    }
  }
}

async function listUsers({ role, centreId }) {
  const filter = {};
  if (role) filter.role = role;
  if (centreId) filter.centreId = centreId;
  const users = await User.find(filter).select(USER_PUBLIC_PROJECTION).sort({ role: 1, name: 1 }).lean();
  return { users };
}

async function createUser(input) {
  const { password, ...fields } = input;
  if (fields.centreId && !(await Centre.exists({ _id: fields.centreId }))) throw centreNotFound();
  await assertLoginFree(fields);
  try {
    const user = await User.create({ ...fields, password: await hashPassword(password) });
    return { user: user.toJSON() };
  } catch (err) {
    return rethrowDuplicate(err);
  }
}

async function updateUser(actor, id, patch) {
  const target = await User.findById(id).select('role').lean();
  if (!target) throw userNotFound();
  const isSelf = String(target._id) === actor.id;
  if (target.role === ROLES.OWNER && !isSelf) throw ownerLocked();
  if (isSelf && (patch.isBlocked !== undefined || patch.centreId !== undefined)) throw cannotChangeSelf();

  const $set = {};
  const $unset = {};
  let endSessions = false;
  if (patch.name !== undefined) $set.name = patch.name;
  if (patch.phone === null) $unset.phone = 1;
  else if (patch.phone !== undefined) {
    await assertLoginFree({ phone: patch.phone }, id);
    $set.phone = patch.phone;
  }
  if (patch.centreId !== undefined) {
    if (!(await Centre.exists({ _id: patch.centreId }))) throw centreNotFound();
    $set.centreId = patch.centreId;
    endSessions = true;
  }
  if (patch.isBlocked === true && target.role === ROLES.TEACHER) {
    const batch = await Batch.findOne({ coachingTeacherId: id, isActive: true }).select('name').lean();
    if (batch) throw new HttpError(409, 'TEACHER_HAS_BATCHES', `Move ${batch.name} to another teacher first`);
  }
  if (patch.isBlocked !== undefined) {
    $set.isBlocked = patch.isBlocked;
    endSessions = true;
  }
  const update = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  if (endSessions) update.$inc = { tokenVersion: 1 };

  try {
    const user = await User.findByIdAndUpdate(id, update, { returnDocument: 'after' })
      .select(USER_PUBLIC_PROJECTION).lean();
    return { user };
  } catch (err) {
    return rethrowDuplicate(err);
  }
}

async function resetPassword(actor, id, newPassword) {
  const target = await User.findById(id).select('role').lean();
  if (!target) throw userNotFound();
  if (String(target._id) === actor.id) throw cannotChangeSelf();
  if (target.role === ROLES.OWNER) throw ownerLocked();
  const hash = await hashPassword(newPassword);
  const user = await User.findByIdAndUpdate(
    id,
    { $set: { password: hash }, $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' },
  ).select(USER_PUBLIC_PROJECTION).lean();
  return { user };
}

module.exports = { listUsers, createUser, updateUser, resetPassword };
