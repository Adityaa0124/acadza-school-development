const mongoose = require('mongoose');
const { Student, Fee, Payment, Batch, Centre } = require('../models');
const { centreFilter, effectiveCentreFilter, asAggregateMatch, isOwner } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');
const { todayIST } = require('../utils/dates');
const { academicYearStartYear } = require('../utils/academicYear');
const { formatINR } = require('../utils/money');
const { escapeRegex } = require('../utils/escapeRegex');
const clock = require('../utils/clock');
const { validateDiscount, validateInstalments, summarizeFee, payableOf, buildDiscount } = require('./feeMath');
const { paidTotals } = require('./paymentQueries');
const { ensureCounter, nextRegNo } = require('./regNoService');
const { saveImage } = require('./fileService');
const byId = require('../utils/byId');
const { inTransaction } = require('../utils/transaction');
const keys = ['name', 'dob', 'grade', 'school', 'phone', 'email', 'parentName', 'parentRelation', 'parentPhone', 'parentWhatsapp'];
const viewKeys = ['_id', 'regNo', 'name', 'photo', 'dob', 'grade', 'school', 'phone', 'email', 'parentName', 'parentRelation', 'parentPhone', 'parentWhatsapp', 'centreId', 'batchId', 'currentFeeId', 'admittedAt', 'history', 'createdAt', 'updatedAt'];
const studentView = (student) => {
  const s = student.toObject ? student.toObject() : student;
  return Object.fromEntries(viewKeys.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
};
const studentFields = (input) => Object.fromEntries(keys.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));
const phoneMatch = (p) => ({ $or: [{ parentPhone: p }, { phone: p }, { parentWhatsapp: p }] });
async function phoneWarnings(actor, p) {
  const count = await Student.countDocuments({ ...phoneMatch(p), ...centreFilter(actor) });
  if (!count) return [];
  return [{ code: 'PHONE_IN_USE', count, message: `This mobile number is already used by ${count} other student${count === 1 ? '' : 's'}. Siblings are allowed.` }];
}
function toEnrolmentView(fee, summary, batch, centre) {
  const f = fee.toObject ? fee.toObject() : fee;
  const { admissionForm, paymentSeq, __v, ...safe } = f;
  return {
    fee: { ...safe, hasAdmissionForm: Boolean(admissionForm?.generatedAt) },
    summary,
    batch: batch && { _id: batch._id, name: batch.name, course: batch.course, grade: batch.grade, academicYear: batch.academicYear },
    centre: centre && { _id: centre._id, name: centre.name },
  };
}
async function registerStudent(actor, input) {
  const batch = await Batch.findOne({ _id: input.batchId, ...centreFilter(actor) }).lean();
  if (!batch) throw new HttpError(404, 'NOT_FOUND', 'Batch not found');
  if (!batch.isActive) throw new HttpError(422, 'BATCH_INACTIVE', 'This batch is closed for admissions');
  const courseFee = batch.standardFee;
  let discount = null;
  if (input.discount) { validateDiscount({ courseFee, amount: input.discount.amount, paid: 0 }); discount = buildDiscount(actor, input.discount, clock.now()); }
  const instalments = validateInstalments(input.instalments, payableOf({ courseFee, discount }));
  const warnings = await phoneWarnings(actor, input.parentPhone);
  const year = academicYearStartYear(batch.academicYear);
  await ensureCounter(year);
  let student;
  let fee;
  try {
    await inTransaction(async (session) => {
      const regNo = await nextRegNo(year, session);
      const now = clock.now();
      const history = [{ actor: actor.id, at: now, text: `Registered in ${batch.name} (${batch.academicYear})` }];
      if (discount) history.push({ actor: actor.id, at: now, text: `Discount ${formatINR(discount.amount)} ${discount.status}: ${discount.reason}` });
      [student] = await Student.create([{
        ...studentFields(input), regNo, requestId: input.requestId, centreId: batch.centreId, batchId: batch._id, history,
      }], { session });
      [fee] = await Fee.create([{
        studentId: student._id, batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear, courseFee, discount, instalments,
      }], { session });
      student.currentFeeId = fee._id;
      await student.save({ session });
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern && err.keyPattern.requestId) throw new HttpError(409, 'ALREADY_SAVED', 'This registration was already saved');
    throw err;
  }
  const centre = await Centre.findById(batch.centreId).lean();
  return { student: studentView(student), enrolment: toEnrolmentView(fee, summarizeFee(fee, 0, todayIST()), batch, centre), warnings };
}
async function listStudents(actor, query) {
  const match = asAggregateMatch(effectiveCentreFilter(actor, query.centreId));
  if (query.batchId) match.batchId = new mongoose.Types.ObjectId(query.batchId);
  if (query.status) match.admittedAt = query.status === 'admitted' ? { $ne: null } : null;
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    match.$or = [{ name: rx }, { regNo: rx }];
    const digits = query.q.replace(/\D/g, '');
    if (digits.length >= 4) {
      for (const field of ['parentPhone', 'phone', 'parentWhatsapp']) match.$or.push({ [field]: { $regex: escapeRegex(digits) } });
    }
  }
  const pipeline = [
    { $match: match },
    { $lookup: { from: Fee.collection.name, localField: 'currentFeeId', foreignField: '_id', as: 'fee' } },
    { $unwind: '$fee' },
  ];
  if (query.academicYear) pipeline.push({ $match: { 'fee.academicYear': query.academicYear } });
  if (query.status && query.status !== 'admitted') {
    pipeline.push(
      { $lookup: { from: Payment.collection.name, let: { feeId: '$fee._id' }, pipeline: [{ $match: { $expr: { $eq: ['$feeId', '$$feeId'] }, status: 'valid' } }, { $limit: 1 }], as: 'validPayment' } },
      { $match: { validPayment: query.status === 'awaiting_payment' ? { $size: 0 } : { $ne: [] } } },
    );
  }
  pipeline.push(
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { rows: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], total: [{ $count: 'count' }] } },
  );
  const [result] = await Student.aggregate(pipeline);
  const { rows } = result;
  const [totals, centres, batches] = await Promise.all([
    paidTotals(rows.map((r) => r.fee._id)),
    Centre.find({ _id: { $in: rows.map((r) => r.centreId) } }).lean(),
    Batch.find({ _id: { $in: rows.map((r) => r.batchId) } }).lean(),
  ]);
  const centreById = byId(centres);
  const batchById = byId(batches);
  const students = rows.map((r) => {
    const summary = summarizeFee(r.fee, totals.get(String(r.fee._id)) || 0, todayIST());
    const centre = centreById.get(String(r.centreId));
    const batch = batchById.get(String(r.batchId));
    return {
      _id: r._id, regNo: r.regNo, name: r.name, parentName: r.parentName, parentPhone: r.parentPhone, phone: r.phone, hasPhoto: Boolean(r.photo),
      centre: centre && { _id: centre._id, name: centre.name },
      batch: batch && { _id: batch._id, name: batch.name, academicYear: batch.academicYear },
      status: summary.status, admissionRemaining: summary.admissionRemaining, admissionMessage: summary.admissionMessage,
      pending: summary.pending, isOverdue: summary.isOverdue,
    };
  });
  return { students, total: result.total[0]?.count || 0, page: query.page, limit: query.limit };
}

async function phoneCheck(actor, phone) {
  const students = await Student.find({ ...phoneMatch(phone), ...centreFilter(actor) }).limit(10).lean();
  const [batches, centres] = await Promise.all([
    Batch.find({ _id: { $in: students.map((s) => s.batchId) } }).lean(),
    Centre.find({ _id: { $in: students.map((s) => s.centreId) } }).lean(),
  ]);
  const batchById = byId(batches);
  const centreById = byId(centres);
  return {
    matches: students.map((s) => ({
      _id: s._id, regNo: s.regNo, name: s.name, parentName: s.parentName,
      batchName: batchById.get(String(s.batchId))?.name, centreName: centreById.get(String(s.centreId))?.name,
    })),
    ...(isOwner(actor) ? { otherCentreCount: 0 } : {}),
  };
}

async function scopedStudent(actor, id) {
  const student = await Student.findOne({ _id: id, ...centreFilter(actor) });
  if (!student) throw new HttpError(404, 'NOT_FOUND', 'Student not found');
  return student;
}

async function getStudentProfile(actor, id) {
  const student = await scopedStudent(actor, id);
  const fees = await Fee.find({ studentId: student._id, ...centreFilter(actor) }).sort({ academicYear: -1 }).lean();
  const [totals, batches, centres] = await Promise.all([
    paidTotals(fees.map((f) => f._id)),
    Batch.find({ _id: { $in: fees.map((f) => f.batchId) } }).lean(),
    Centre.find({ _id: { $in: fees.map((f) => f.centreId) } }).lean(),
  ]);
  const batchById = byId(batches);
  const centreById = byId(centres);
  return {
    student: studentView(student),
    enrolments: fees.map((f) => toEnrolmentView(
      f, summarizeFee(f, totals.get(String(f._id)) || 0, todayIST()), batchById.get(String(f.batchId)), centreById.get(String(f.centreId)),
    )),
    currentFeeId: student.currentFeeId,
  };
}

async function updateStudent(actor, id, patch) {
  const student = await scopedStudent(actor, id);
  Object.assign(student, studentFields(patch));
  student.history.push({ actor: actor.id, at: clock.now(), text: `Edited: ${Object.keys(patch).join(', ')}` });
  await student.save();
  return { student: studentView(student) };
}

async function setPhoto(actor, id, buffer) {
  const student = await scopedStudent(actor, id);
  student.photo = await saveImage(buffer, 'photo');
  student.history.push({ actor: actor.id, at: clock.now(), text: 'Photo changed' });
  await student.save();
  return { student: studentView(student) };
}

async function getPhotoFile(actor, id) {
  const student = await scopedStudent(actor, id);
  if (!student.photo) throw new HttpError(404, 'NOT_FOUND', 'Image not found');
  return { fileName: student.photo };
}

module.exports = { registerStudent, listStudents, phoneCheck, getStudentProfile, updateStudent, setPhoto, getPhotoFile, toEnrolmentView, studentView };
