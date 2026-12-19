const { z } = require('zod');
const { objectId, isoDate } = require('../middlewares/validate');
const { PAYMENT_METHODS } = require('../constants');
const { MAX_RUPEES } = require('../utils/money');
const feeParam = z.object({ feeId: objectId }).strict();
const paymentBody = z.object({ amount: z.number().int().min(1).max(MAX_RUPEES), paidOn: isoDate, method: z.enum(PAYMENT_METHODS), reference: z.string().trim().max(100).optional(), requestId: z.string().uuid().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) }).strict();
module.exports = { feeParam, paymentBody };
