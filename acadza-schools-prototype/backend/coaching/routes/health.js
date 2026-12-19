const express = require('express');
const { ok } = require('../utils/respond');
module.exports = function buildHealthRouter() {
  const router = express.Router({ mergeParams: true });
  router.get('/', (req, res) => ok(res, { ok: true }));
  return router;
};
