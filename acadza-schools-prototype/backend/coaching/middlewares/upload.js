const multer = require('multer');
const { HttpError } = require('../utils/httpError');
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
function imageUpload(field) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 },
    fileFilter: (req, file, cb) => {
      if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/png') return cb(null, true);
      return cb(new HttpError(415, 'UNSUPPORTED_FILE', 'Upload a JPEG or PNG image'));
    },
  }).single(field);
}
module.exports = { imageUpload, MAX_IMAGE_BYTES };
