const centreService = require('../services/centreService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await centreService.listCentres(req.user));
const create = async (req, res) => ok(res, await centreService.createCentre(req.valid.body), 201);
const update = async (req, res) => ok(res, await centreService.updateCentre(req.valid.params.id, req.valid.body));

module.exports = { list, create, update };
