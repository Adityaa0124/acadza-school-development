const service = require('../services/targetService');
const { ok } = require('../utils/respond');
const get = async (req, res) => ok(res, await service.getTargets(req.valid.query.month));
const put = async (req, res) => ok(res, await service.putTargets(req.user, req.valid.body));
module.exports = { get, put };
