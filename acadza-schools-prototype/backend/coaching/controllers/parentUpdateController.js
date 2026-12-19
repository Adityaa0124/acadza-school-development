const service = require('../services/parentUpdateService');
const { ok } = require('../utils/respond');
const weekly = async (req, res) => ok(res, await service.weekly(req.user, req.valid.query));
module.exports = { weekly };
