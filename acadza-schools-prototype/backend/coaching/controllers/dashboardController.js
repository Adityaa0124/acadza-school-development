const service = require('../services/dashboardService');
const { ok } = require('../utils/respond');
const get = async (req, res) => ok(res, await service.getDashboard(req.user, req.valid.query));
module.exports = { get };
