const service = require('../services/messageLogService');
const { ok } = require('../utils/respond');
const create = async (req, res) => ok(res, await service.create(req.user, req.valid.body), 201);
module.exports = { create };
