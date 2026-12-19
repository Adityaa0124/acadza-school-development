const { z } = require('zod');
const { HttpError } = require('../utils/httpError');
const { isValidISODate, isValidMonth } = require('../utils/dates');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const isoDate = z.string().refine(isValidISODate, 'Date must be a real date (YYYY-MM-DD)');
const month = z.string().refine(isValidMonth, 'Month must be YYYY-MM');
const objectIdParam = z.object({ id: objectId }).strict();

function validate(schemas) {
  return (req, res, next) => {
    req.valid = req.valid || {};
    for (const key of ['params', 'query', 'body']) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        return next(new HttpError(400, 'VALIDATION_ERROR', 'Some fields are not valid',
          result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))));
      }
      req.valid[key] = result.data;
    }
    return next();
  };
}
module.exports = { validate, objectId, objectIdParam, isoDate, month };
