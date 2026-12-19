const { z } = require('zod');
const { objectId, isoDate, month } = require('../middlewares/validate');
const { isAcademicYear } = require('../utils/academicYear');

const optionalObjectId = objectId.optional();
const overdueOnly = z.enum(['true', 'false']).optional().transform((v) => v === 'true');
const dueBy = isoDate.optional();

const targetsQuery = z.object({ month }).strict();
const targetItem = z.object({ batchId: objectId, target: z.number().int().min(0).max(10000).nullable() }).strict();
const targetsBody = z.object({ month, targets: z.array(targetItem).max(200) }).strict();
const dashboardQuery = z.object({ month: month.optional(), centreId: optionalObjectId }).strict();
const duesQuery = z.object({
  centreId: optionalObjectId,
  batchId: optionalObjectId,
  academicYear: z.string().refine(isAcademicYear, 'Academic year must be YYYY-YY').optional(),
  overdueOnly,
  dueBy,
}).strict();

module.exports = { targetsQuery, targetsBody, dashboardQuery, duesQuery };
