const { HttpError } = require('../utils/httpError');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let e = err;
  if (err instanceof HttpError) {
    // already shaped
  } else if (err.type === 'entity.parse.failed') {
    e = new HttpError(400, 'INVALID_JSON', 'The request body is not valid JSON');
  } else if (err.type === 'entity.too.large') {
    e = new HttpError(413, 'FILE_TOO_LARGE', 'The request is too large');
  } else if (err.name === 'MulterError' && err.code === 'LIMIT_FILE_SIZE') {
    e = new HttpError(413, 'FILE_TOO_LARGE', 'File is larger than 2 MB');
  } else if (err.name === 'MulterError') {
    e = new HttpError(400, 'VALIDATION_ERROR', 'Upload one file in the expected field');
  } else if (err.code === 11000) {
    e = new HttpError(409, 'DUPLICATE', 'This record already exists');
  } else if (err.name === 'CastError') {
    e = new HttpError(400, 'VALIDATION_ERROR', 'Invalid value');
  } else if (err.name === 'ValidationError' && err.errors) {
    e = new HttpError(400, 'VALIDATION_ERROR', 'Some fields are not valid',
      Object.values(err.errors).map((x) => ({ path: x.path, message: x.message })));
  } else {
    console.error(err);
    e = new HttpError(500, 'INTERNAL', 'Something went wrong');
  }
  const body = { isSuccessful: false, code: e.code, message: e.message };
  if (e.details) body.details = e.details;
  res.status(e.status).json(body);
}
module.exports = { errorHandler };
