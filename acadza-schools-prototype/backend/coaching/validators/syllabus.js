const { z } = require('zod');
const { objectId, isoDate } = require('../middlewares/validate');

const listQuery = z.object({
  batchId: objectId,
  from: isoDate.optional(),
  to: isoDate.optional(),
}).strict();

const saveBody = z.object({
  batchId: objectId,
  weekStart: isoDate,
  topics: z.string().trim().min(1).max(1000),
  remarks: z.string().trim().max(500).optional(),
}).strict();

module.exports = { listQuery, saveBody };
