const service = require('../services/feeService');
const { ok } = require('../utils/respond');
const listDiscountRequests = async (req, res) => ok(res, { requests: await service.listDiscountRequests() });
const get = async (req, res) => ok(res, { enrolment: await service.getFeeView(req.user, req.valid.params.feeId) });
const updateInstalments = async (req, res) => ok(res, { enrolment: await service.updateInstalments(req.user, req.valid.params.feeId, req.valid.body.instalments) });
const setDiscount = async (req, res) => ok(res, { enrolment: await service.setDiscount(req.user, req.valid.params.feeId, req.valid.body) });
const approve = async (req, res) => ok(res, { enrolment: await service.decideDiscount(req.user, req.valid.params.feeId, 'approve') });
const reject = async (req, res) => ok(res, { enrolment: await service.decideDiscount(req.user, req.valid.params.feeId, 'reject') });
module.exports = { listDiscountRequests, get, updateInstalments, setDiscount, approve, reject };
