const service = require('../services/paymentService');
const { ok } = require('../utils/respond');
const list = async (req, res) => ok(res, { payments: await service.listPayments(req.user, req.valid.params.feeId) });
const create = async (req, res) => ok(res, await service.recordPayment(req.user, req.valid.params.feeId, req.valid.body), 201);
module.exports = { list, create };
