const { z } = require('zod');
const { objectId } = require('../middlewares/validate');
const { instalmentsSchema, discountInputSchema } = require('./students');

const studentParam = z.object({ studentId: objectId }).strict();
const continuationBody = z.object({ batchId: objectId, instalments: instalmentsSchema, discount: discountInputSchema.optional() }).strict();
const changeBatchBody = z.object({ batchId: objectId, reason: z.string().trim().min(1).max(200).optional() }).strict();

module.exports = { studentParam, continuationBody, changeBatchBody };
