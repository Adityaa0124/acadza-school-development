const { z } = require('zod');

const name = z.string().trim().min(1).max(80);
const address = z.string().trim().max(300);

const createBody = z.object({ name, address: address.optional() }).strict();
const patchBody = z.object({
  name: name.optional(),
  address: address.optional(),
  isActive: z.boolean().optional(),
}).strict();

module.exports = { createBody, patchBody };
