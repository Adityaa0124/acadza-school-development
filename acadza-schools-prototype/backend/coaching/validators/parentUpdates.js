const { z } = require('zod');
const { objectId, isoDate } = require('../middlewares/validate');
const weeklyQuery = z.object({ batchId: objectId, weekStart: isoDate.optional() }).strict();
const logBody = z.object({ kind: z.enum(['weekly', 'report_card']), studentId: objectId, batchId: objectId, period: z.string(), status: z.enum(['sent', 'failed']), note: z.string().trim().max(200).optional(), requestId: z.string().uuid() }).strict();
module.exports = { weeklyQuery, logBody };
