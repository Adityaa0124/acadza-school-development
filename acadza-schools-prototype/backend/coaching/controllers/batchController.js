const batchService = require('../services/batchService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await batchService.listBatches(req.user, req.valid.query));
const get = async (req, res) => ok(res, await batchService.getBatch(req.user, req.valid.params.id));
const create = async (req, res) => ok(res, await batchService.createBatch(req.valid.body), 201);
const update = async (req, res) => ok(res, await batchService.updateBatch(req.valid.params.id, req.valid.body));
const remove = async (req, res) => {
  await batchService.deleteBatch(req.valid.params.id);
  res.status(204).end();
};

module.exports = { list, get, create, update, remove };
