const { z } = require('zod');
const passwordSchema = z.string().min(8, 'At least 8 characters')
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 72, 'At most 72 bytes');
// Existing passwords are checked against the same 72-byte limit bcrypt enforces.
const currentPasswordSchema = z.string().min(1).refine((s) => Buffer.byteLength(s, 'utf8') <= 72, 'At most 72 bytes');
const loginBody = z.object({
  username: z.string().trim().min(1).max(100),
  password: currentPasswordSchema,
}).strict();
const changePasswordBody = z.object({ currentPassword: currentPasswordSchema, newPassword: passwordSchema }).strict();
module.exports = { passwordSchema, loginBody, changePasswordBody };
