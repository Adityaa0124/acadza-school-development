const { z } = require('zod');
const { objectId, isoDate } = require('../middlewares/validate');

const listQuery = z.object({
  batchId: objectId,
  from: isoDate.optional(),
  to: isoDate.optional(),
}).strict();

const testFields = {
  name: z.string().trim().min(1).max(80),
  subject: z.string().trim().min(1).max(40),
  date: isoDate,
  maxMarks: z.number().int().min(1).max(1000),
  remark: z.string().trim().max(300).default(''),
  marks: z.array(z.object({
    studentId: objectId,
    marks: z.number().finite().nullable(),
  }).strict()).max(300),
};

const createBody = z.object({ batchId: objectId, ...testFields, requestId: z.string().uuid() }).strict();
const updateBody = z.object(testFields).strict();

module.exports = { listQuery, createBody, updateBody };
