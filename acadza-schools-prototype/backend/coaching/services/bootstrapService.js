const { User } = require('../models');
const { ROLES } = require('../constants');
const { hashPassword } = require('./authService');
const { passwordSchema } = require('../validators/auth');
const { normalizePhone } = require('../utils/phone');

async function createOwner({ username, name, password, phone, reset = false }) {
  const pw = passwordSchema.safeParse(password);
  if (!pw.success) throw new Error(pw.error.issues[0].message);
  const uname = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(uname)) throw new Error('Username: 3-40 letters, digits, dot, dash or underscore');

  if (reset) {
    const owner = await User.findOne({ username: uname, role: ROLES.OWNER });
    if (!owner) throw new Error(`No owner account named "${uname}"`);
    owner.password = await hashPassword(password);
    owner.tokenVersion = (owner.tokenVersion || 0) + 1;
    owner.isBlocked = false;
    await owner.save();
    return owner;
  }
  if (await User.exists({ role: ROLES.OWNER })) {
    throw new Error('An owner account already exists. Use --reset to change its password.');
  }
  return User.create({
    name: String(name || 'Owner').trim(), username: uname, role: ROLES.OWNER, centreId: null,
    phone: phone ? normalizePhone(phone) : undefined, password: await hashPassword(password),
  });
}
module.exports = { createOwner };
