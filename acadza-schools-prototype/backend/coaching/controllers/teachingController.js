const teachingService = require('../services/teachingService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await teachingService.listTeachingBatches(req.user, req.valid.query));
const get = async (req, res) => ok(res, await teachingService.getTeachingBatch(req.user, req.valid.params.batchId, req.valid.query.date));

module.exports = { list, get };
