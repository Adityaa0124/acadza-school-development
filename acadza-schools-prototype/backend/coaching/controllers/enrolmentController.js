const service = require('../services/enrolmentService');
const { ok } = require('../utils/respond');

const createContinuation = async (req, res) => ok(res, await service.createContinuation(req.user, req.valid.params.studentId, req.valid.body), 201);
const restartAdmission = async (req, res) => ok(res, await service.createContinuation(req.user, req.valid.params.studentId, req.valid.body, true), 201);
const changeBatch = async (req, res) => ok(res, await service.changeBatch(req.user, req.valid.params.studentId, req.valid.body));

module.exports = { createContinuation, restartAdmission, changeBatch };
