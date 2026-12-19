const userService = require('../services/userService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await userService.listUsers(req.valid.query));
const create = async (req, res) => ok(res, await userService.createUser(req.valid.body), 201);
const update = async (req, res) => ok(res, await userService.updateUser(req.user, req.valid.params.id, req.valid.body));
const resetPassword = async (req, res) => ok(res, await userService.resetPassword(req.user, req.valid.params.id, req.valid.body.newPassword));

module.exports = { list, create, update, resetPassword };
