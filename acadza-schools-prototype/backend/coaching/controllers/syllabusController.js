const syllabusService = require('../services/syllabusService');
const { ok } = require('../utils/respond');

const list = async (req, res) => ok(res, await syllabusService.listSyllabus(req.user, req.valid.query));
const save = async (req, res) => ok(res, await syllabusService.saveSyllabus(req.user, req.valid.body));

module.exports = { list, save };
