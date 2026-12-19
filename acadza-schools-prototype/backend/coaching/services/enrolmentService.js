const { Student, Fee, Batch, Centre } = require('../models');
const { centreFilter } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');
const { todayIST, formatDMY } = require('../utils/dates');
const { compareAcademicYears, academicYearStartYear } = require('../utils/academicYear');
const { inTransaction } = require('../utils/transaction');
const clock = require('../utils/clock');
const { validateDiscount, validateInstalments, summarizeFee, payableOf, buildDiscount } = require('./feeMath');
const { formatINR } = require('../utils/money');
const { paidForFee } = require('./paymentQueries');
const { toEnrolmentView, studentView } = require('./studentService');

async function studentResult(studentId) {
  return studentView(await Student.findById(studentId).lean());
}

// Next academic year for the same student. Not a new admission: no admission form, not counted.
async function createContinuation(actor, studentId, input, restart = false) {
  const student = await Student.findOne({ _id: studentId, ...centreFilter(actor) }).lean();
  if (!student) throw new HttpError(404, 'NOT_FOUND', 'Student not found');
  const batch = await Batch.findOne({ _id: input.batchId, ...centreFilter(actor) }).lean();
  if (!batch) throw new HttpError(404, 'NOT_FOUND', 'Batch not found');
  if (!batch.isActive) throw new HttpError(422, 'BATCH_INACTIVE', 'This batch is closed for admissions');
  // Planner decision (part-3-review-fixes): the student stays on this year's roster until the new year starts.
  const opensOn = `${academicYearStartYear(batch.academicYear)}-04-01`;
  if (todayIST() < opensOn) throw new HttpError(422, 'NEXT_YEAR_NOT_OPEN', `Next year opens on ${formatDMY(opensOn)}.`);
  const courseFee = batch.standardFee;
  let discount = null;
  if (input.discount) {
    validateDiscount({ courseFee, amount: input.discount.amount, paid: 0 });
    discount = buildDiscount(actor, input.discount, clock.now());
  }
  const instalments = validateInstalments(input.instalments, payableOf({ courseFee, discount }));
  const centre = await Centre.findById(batch.centreId).lean();
  const now = clock.now();
  const text = restart ? `Unpaid admission closed; new admission in ${batch.academicYear}: ${batch.name} (${centre.name}).` : `Continuing in ${batch.academicYear}: ${batch.name} (${centre.name}). Not a new admission.`;
  let fee;
  try {
    await inTransaction(async (session) => {
      const currentStudent = await Student.findOne({ _id: studentId, ...centreFilter(actor) }).session(session).lean();
      if (!currentStudent) throw new HttpError(404, 'NOT_FOUND', 'Student not found');
      const current = await Fee.findOne({ _id: currentStudent.currentFeeId, ...centreFilter(actor) }).session(session).lean();
      if (!current) throw new HttpError(404, 'NOT_FOUND', 'Fee not found');
      if (restart) {
        if (currentStudent.admittedAt || current.admittedAt || current.kind !== 'admission' || current.closedNeverPaid) throw new HttpError(422, 'ALREADY_ADMITTED', 'Only a never admitted student can start a new admission');
        await Fee.updateOne({ _id: current._id }, { $inc: { paymentSeq: 1 } }, { session });
        if (await paidForFee(current._id, { session })) throw new HttpError(422, 'REFUND_OR_CARRY_OVER_REQUIRED', "This case needs the owner's refund or carry-over rule");
      } else {
        if (!currentStudent.admittedAt || (current.kind === 'admission' && !current.admittedAt)) throw new HttpError(422, 'NOT_ADMITTED', 'The student must be admitted before continuing');
        const earlier = await Fee.find({ studentId: currentStudent._id, academicYear: { $lt: batch.academicYear }, closedNeverPaid: { $ne: true } }).sort({ academicYear: 1 }).session(session).lean();
        for (const old of earlier) {
          await Fee.updateOne({ _id: old._id }, { $inc: { paymentSeq: 1 } }, { session, timestamps: false });
          const pending = payableOf(old) - await paidForFee(old._id, { session });
          if (pending > 0) throw new HttpError(422, 'EARLIER_FEE_PENDING', `${formatINR(pending)} pending from ${old.academicYear}. Collect it first.`);
        }
      }
      if (await Fee.exists({ studentId: currentStudent._id, academicYear: batch.academicYear }).session(session)) {
        if (batch.academicYear !== current.academicYear || current.kind === 'continuation') throw new HttpError(409, 'ENROLMENT_EXISTS', `This student already has a fee for ${batch.academicYear}`);
      }
      if (compareAcademicYears(batch.academicYear, current.academicYear) <= 0) throw new HttpError(422, 'ACADEMIC_YEAR_NOT_LATER', 'The new batch must be in a later academic year than the current one');
      if (restart) await Fee.updateOne({ _id: current._id }, { $set: { closedNeverPaid: true } }, { session });
      fee = (await Fee.create([{ studentId: student._id, batchId: batch._id, centreId: batch.centreId, academicYear: batch.academicYear, kind: restart ? 'admission' : 'continuation', courseFee, discount, instalments }], { session }))[0];
      const updated = await Student.updateOne({ _id: student._id, currentFeeId: currentStudent.currentFeeId, centreId: currentStudent.centreId }, { $set: { batchId: batch._id, batchFrom: todayIST(), previousBatchId: currentStudent.batchId, centreId: batch.centreId, grade: batch.grade, currentFeeId: fee._id }, $push: { history: { actor: actor.id, at: now, text } } }, { session });
      if (updated.matchedCount !== 1) throw new HttpError(409, 'ENROLMENT_CHANGED', 'Student enrolment changed');
    });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'ENROLMENT_EXISTS', `This student already has a fee for ${batch.academicYear}`);
    throw err;
  }
  return { student: await studentResult(student._id), enrolment: toEnrolmentView(fee, summarizeFee(fee, 0, todayIST()), batch, centre) };
}

// Same academic year only. Fee math, instalments, payments and the admission stay as they were.
async function changeBatch(actor, studentId, { batchId, reason }) {
  let student, batch, fee, newCentre;
  await inTransaction(async (session) => {
    student = await Student.findOne({ _id: studentId, ...centreFilter(actor) }).session(session).lean();
    if (!student) throw new HttpError(404, 'NOT_FOUND', 'Student not found');
    batch = await Batch.findOne({ _id: batchId, ...centreFilter(actor) }).session(session).lean();
    if (!batch) throw new HttpError(404, 'NOT_FOUND', 'Batch not found');
    if (!batch.isActive) throw new HttpError(422, 'BATCH_INACTIVE', 'This batch is closed for admissions');
    if (String(student.batchId) === String(batch._id)) throw new HttpError(422, 'BATCH_SAME', 'The student is already in this batch');
    fee = await Fee.findOne({ _id: student.currentFeeId, centreId: student.centreId, ...centreFilter(actor) }).session(session).lean();
    if (!fee) throw new HttpError(404, 'NOT_FOUND', 'Fee not found');
    if (batch.academicYear !== fee.academicYear) throw new HttpError(422, 'ACADEMIC_YEAR_MISMATCH', `Use the next-year continuation for ${batch.academicYear}`);
    const oldBatch = await Batch.findById(student.batchId).session(session).lean();
    const oldCentre = await Centre.findById(student.centreId).session(session).lean();
    newCentre = await Centre.findById(batch.centreId).session(session).lean();
    const text = `Batch changed from ${oldBatch.name} (${oldCentre.name}) to ${batch.name} (${newCentre.name})${reason ? `: ${reason}` : ''}`;
    const updatedFee = await Fee.updateOne({ _id: fee._id, centreId: student.centreId, batchId: student.batchId }, { $set: { batchId: batch._id, centreId: batch.centreId }, $inc: { paymentSeq: 1 } }, { session });
    const updatedStudent = await Student.updateOne({ _id: student._id, currentFeeId: fee._id, centreId: student.centreId, batchId: student.batchId }, { $set: { batchId: batch._id, batchFrom: todayIST(), previousBatchId: student.batchId, centreId: batch.centreId, grade: batch.grade }, $push: { history: { actor: actor.id, at: clock.now(), text } } }, { session });
    if (updatedFee.matchedCount !== 1 || updatedStudent.matchedCount !== 1) throw new HttpError(409, 'ENROLMENT_CHANGED', 'Student enrolment changed');
  });
  const moved = await Fee.findById(fee._id).lean();
  const summary = summarizeFee(moved, await paidForFee(moved._id), todayIST());
  return { student: await studentResult(student._id), enrolment: toEnrolmentView(moved, summary, batch, newCentre) };
}

module.exports = { createContinuation, changeBatch };
