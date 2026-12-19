const { z } = require('zod');
const { objectId } = require('../middlewares/validate');
const { normalizePhone } = require('../utils/phone');
const { isValidISODate, todayIST } = require('../utils/dates');
const { isAcademicYear } = require('../utils/academicYear');
const { MAX_RUPEES } = require('../utils/money');
const phone = z.string().transform((v, ctx) => { const p = normalizePhone(v); if (!p) { ctx.addIssue({ code: 'custom', message: 'Enter a 10-digit mobile number' }); return z.NEVER; } return p; });
const fields = {
  name: z.string().trim().min(1).max(100), dob: z.string().refine(v => isValidISODate(v) && v <= todayIST(), 'Enter a valid date of birth').nullable().optional(),
  grade: z.string().trim().min(1).max(20), school: z.string().trim().max(120).optional(), phone: phone.nullable().optional(),
  email: z.union([z.literal(''), z.string().trim().email()]).optional(), parentName: z.string().trim().min(1).max(100),
  parentRelation: z.string().trim().min(1).max(30), parentPhone: phone, parentWhatsapp: phone.nullable().optional(),
};
const instalmentsSchema = z.array(z.object({ amount: z.number().int().min(1).max(MAX_RUPEES), dueDate: z.string().refine(isValidISODate, 'Enter a valid date') }).strict());
const discountInputSchema = z.object({ amount: z.number().int().min(1).max(MAX_RUPEES), reason: z.string().trim().min(1).max(200) }).strict();
const createBody = z.object({ ...fields, batchId: objectId, instalments: instalmentsSchema, discount: discountInputSchema.optional(), requestId: z.string().uuid() }).strict();
const patchBody = z.object(fields).partial().strict().refine(v => Object.keys(v).length > 0, 'Nothing to change');
const positive = z.string().regex(/^[1-9]\d*$/).transform(Number);
const listQuery = z.object({ q: z.string().trim().max(50).optional(), centreId: objectId.optional(), batchId: objectId.optional(), academicYear: z.string().refine(isAcademicYear).optional(), status: z.enum(['admitted', 'awaiting_payment', 'part_paid_not_admitted']).optional(), page: positive.refine(v => v <= 10000).default(1), limit: positive.refine(v => v <= 100).default(50) }).strict();
const phoneQuery = z.object({ phone }).strict();
module.exports = { createBody, patchBody, listQuery, phoneQuery, instalmentsSchema, discountInputSchema };
