const { z } = require('zod');
const { objectId, month } = require('../middlewares/validate');

const getQuery = z.object({
  batchId: objectId,
  month,
}).strict();

const saveBody = z.object({
  batchId: objectId,
  month,
  remarks: z.array(z.object({
    studentId: objectId,
    text: z.string().trim().max(500),
  }).strict()).min(1).max(300),
}).strict();

module.exports = { getQuery, saveBody };
