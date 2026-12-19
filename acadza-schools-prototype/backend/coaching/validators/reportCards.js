const { z } = require('zod');
const { objectId, month: monthField } = require('../middlewares/validate');

const listQuery = z.object({ batchId: objectId, month: monthField }).strict();
const studentParam = z.object({ studentId: objectId }).strict();
const monthQuery = z.object({ month: monthField }).strict();

module.exports = { listQuery, studentParam, monthQuery };
