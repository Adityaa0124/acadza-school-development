const { z } = require('zod');
const { passwordSchema } = require('./auth');
const { objectId } = require('../middlewares/validate');
const { normalizePhone } = require('../utils/phone');
const { ROLES } = require('../constants');

const name = z.string().trim().min(1).max(100);
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, 'Username: 3-40 letters, digits, . _ -');
const phone = z.string().refine((s) => normalizePhone(s) !== null, 'Invalid phone number').transform((s) => normalizePhone(s));

const listQuery = z.object({
  role: z.enum(Object.values(ROLES)).optional(),
  centreId: objectId.optional(),
}).strict();

const createBody = z.object({
  name,
  username,
  password: passwordSchema,
  role: z.enum([ROLES.STAFF, ROLES.TEACHER]),
  centreId: objectId.nullish(),
  phone: phone.optional(),
}).strict().superRefine((body, ctx) => {
  if (body.role === 'staff' && !body.centreId) {
    ctx.addIssue({ code: 'custom', path: ['centreId'], message: 'Staff need a centre' });
  }
});

const patchBody = z.object({
  name: name.optional(),
  phone: phone.nullable().optional(),
  centreId: objectId.optional(),
  isBlocked: z.boolean().optional(),
}).strict().refine((body) => Object.keys(body).length > 0, 'Nothing to change');

const resetBody = z.object({ newPassword: passwordSchema }).strict();

module.exports = { listQuery, createBody, patchBody, resetBody };
