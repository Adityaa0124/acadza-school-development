const { z } = require('zod');
const { objectId, isoDate } = require('../middlewares/validate');

const STATUS = z.enum(['P', 'A', 'L']);

const getQuery = z.object({ batchId: objectId, date: isoDate }).strict();
const putBody = z.object({
  batchId: objectId,
  date: isoDate,
  records: z.array(z.object({ studentId: objectId, status: STATUS }).strict()).min(1, 'There are no students to mark in this batch').max(300),
}).strict();
const sessionsQuery = z.object({ batchId: objectId, from: isoDate.optional(), to: isoDate.optional() }).strict();
const studentParam = z.object({ studentId: objectId }).strict();
const studentQuery = z.object({ academicYear: z.string().regex(/^\d{4}-\d{2}$/, 'Academic year must be YYYY-YY').optional() }).strict();

module.exports = { getQuery, putBody, sessionsQuery, studentParam, studentQuery };
