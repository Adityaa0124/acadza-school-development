const service = require('../services/duesService');
const { ok } = require('../utils/respond');
const list = async (req, res) => ok(res, { dues: await service.listDues(req.user, req.valid.query) });
module.exports = { list };
