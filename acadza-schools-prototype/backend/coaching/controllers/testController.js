const testService = require('../services/testService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await testService.listTests(req.user, req.valid.query));
const get = async (req, res) => ok(res, { test: await testService.getTest(req.user, req.valid.params.id) });
const create = async (req, res) => ok(res, { test: await testService.createTest(req.user, req.valid.body) }, 201);
const update = async (req, res) => ok(res, { test: await testService.updateTest(req.user, req.valid.params.id, req.valid.body) });
const remove = async (req, res) => {
  await testService.deleteTest(req.user, req.valid.params.id);
  res.status(204).end();
};

module.exports = { list, get, create, update, remove };
