const jwt = require('jsonwebtoken');
const tokenFor = (user) => jwt.sign({ sub: String(user._id), tv: user.tokenVersion || 0, orgType: 'coaching' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
const authHeader = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
module.exports = { tokenFor, authHeader };
