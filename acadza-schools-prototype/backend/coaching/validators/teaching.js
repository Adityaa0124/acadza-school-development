const { z } = require('zod');
const { objectId, isoDate } = require('../middlewares/validate');

const listQuery = z.object({ centreId: objectId.optional() }).strict();
const batchParam = z.object({ batchId: objectId }).strict();
const dateQuery = z.object({ date: isoDate.optional() }).strict();

module.exports = { listQuery, batchParam, dateQuery };
