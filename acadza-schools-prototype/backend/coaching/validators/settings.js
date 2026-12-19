const { z } = require('zod');

const updateBody = z.object({ coachingName: z.string().trim().min(1).max(120) }).strict();

module.exports = { updateBody };
