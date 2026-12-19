const remarkService = require('../services/remarkService');
const { ok } = require('../utils/respond');

const get = async (req, res) => ok(res, await remarkService.getRemarks(req.user, req.valid.query.batchId, req.valid.query.month));
const save = async (req, res) => ok(res, await remarkService.saveRemarks(req.user, req.valid.body));

module.exports = { get, save };
