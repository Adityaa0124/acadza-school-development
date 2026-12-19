const authService = require('../services/authService');
const { ok } = require('../utils/respond');

const login = async (req, res) => ok(res, await authService.login(req.valid.body));
const me = async (req, res) => ok(res, await authService.getMe(req.user.id));
const changePassword = async (req, res) => ok(res, await authService.changePassword(req.user.id, req.valid.body));

module.exports = { login, me, changePassword };
