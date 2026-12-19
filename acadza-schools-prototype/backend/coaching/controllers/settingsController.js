const settingsService = require('../services/settingsService');
const fileService = require('../services/fileService');
const { HttpError } = require('../utils/httpError');
const { ok, sendImageFile } = require('../utils/respond');

const getPublic = async (req, res) => ok(res, await settingsService.publicSettings());
const getLogo = async (req, res) => sendImageFile(res, await fileService.findImage('logo', (await settingsService.getSettings()).logo));
const update = async (req, res) => ok(res, await settingsService.updateSettings(req.valid.body));
const uploadLogo = async (req, res) => {
  if (!req.file) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose an image file');
  return ok(res, await settingsService.replaceLogo(req.file.buffer));
};

module.exports = { getPublic, getLogo, update, uploadLogo };
