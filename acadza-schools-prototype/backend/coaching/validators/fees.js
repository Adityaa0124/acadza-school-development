const { z } = require('zod');
const { objectId } = require('../middlewares/validate');
const { instalmentsSchema, discountInputSchema } = require('./students');
const feeParam = z.object({ feeId: objectId }).strict();
const instalmentsBody = z.object({ instalments: instalmentsSchema.max(3) }).strict();
module.exports = { feeParam, instalmentsBody, discountBody: discountInputSchema };
