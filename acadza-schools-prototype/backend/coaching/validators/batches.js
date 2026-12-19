const { z } = require('zod');
const { objectId } = require('../middlewares/validate');
const { COURSES, DAYS } = require('../constants');
const { MAX_RUPEES } = require('../utils/money');
const { isAcademicYear } = require('../utils/academicYear');

const name = z.string().trim().min(1).max(80);
const grade = z.string().trim().min(1).max(20);
const academicYear = z.string().refine(isAcademicYear, 'Academic year must look like 2026-27');
const course = z.enum(COURSES);
const standardFee = z.number().int().min(1).max(MAX_RUPEES);
const schedule = z.object({
  days: z.array(z.enum(DAYS)).max(7).refine((days) => new Set(days).size === days.length, 'Days must not repeat'),
  time: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM')]),
}).strict();

const createBody = z.object({
  centreId: objectId,
  name,
  academicYear,
  course,
  grade,
  coachingTeacherId: objectId,
  schedule: schedule.optional(),
  standardFee,
}).strict();

const patchBody = z.object({
  name: name.optional(),
  course: course.optional(),
  grade: grade.optional(),
  coachingTeacherId: objectId.optional(),
  schedule: schedule.optional(),
  standardFee: standardFee.optional(),
  isActive: z.boolean().optional(),
}).strict().refine((body) => Object.keys(body).length > 0, 'Nothing to change');

const listQuery = z.object({
  centreId: objectId.optional(),
  academicYear: academicYear.optional(),
  course: course.optional(),
  isActive: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
}).strict();

module.exports = { createBody, patchBody, listQuery };
