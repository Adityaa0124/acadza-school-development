const { Fee, Student, Batch, Centre, User } = require('../models');
const { centreFilter, isOwner } = require('../middlewares/scope');
const { HttpError } = require('../utils/httpError');
const { todayIST, formatDMY } = require('../utils/dates');
const { formatINR } = require('../utils/money');
const clock = require('../utils/clock');
const byId = require('../utils/byId');
const { inTransaction } = require('../utils/transaction');
const { validateDiscount, validateInstalments, summarizeFee, payableOf, buildDiscount } = require('./feeMath');
const { paidForFee } = require('./paymentQueries');
const { admitIfCovered } = require('./admissionService');
const { toEnrolmentView } = require('./studentService');

async function loadScopedFee(actor, feeId, { session } = {}) {
  const fee = await Fee.findOne({ _id: feeId, ...centreFilter(actor) }).session(session || null);
  if (!fee) throw new HttpError(404, 'NOT_FOUND', 'Fee record not found');
  return fee;
}

async function enrolmentOf(fee, { session } = {}) {
  const paid = await paidForFee(fee._id, { session });
  const [batch, centre] = await Promise.all([Batch.findById(fee.batchId).lean(), Centre.findById(fee.centreId).lean()]);
  return toEnrolmentView(fee, summarizeFee(fee, paid, todayIST()), batch, centre);
}

const pushHistory = (studentId, actor, text, session) => Student.updateOne(
  { _id: studentId },
  { $push: { history: { actor: actor.id, at: clock.now(), text } } },
  { session },
);

async function getFeeView(actor, feeId) {
  return enrolmentOf(await loadScopedFee(actor, feeId));
}

async function updateInstalments(actor, feeId, instalments) {
  return inTransaction(async (session) => {
    const fee = await loadScopedFee(actor, feeId, { session });
    if (fee.closedNeverPaid) throw new HttpError(422, 'FEE_CLOSED', 'This fee is closed');
    await Fee.updateOne({ _id: fee._id }, { $inc: { paymentSeq: 1 } }, { session });
    const clean = validateInstalments(instalments, payableOf(fee));
    fee.instalments = clean;
    await fee.save({ session });
    await admitIfCovered(fee, session);
    const text = `Instalments changed: ${clean.map((i) => `${formatINR(i.amount)} due ${formatDMY(i.dueDate)}`).join('; ')}`;
    await pushHistory(fee.studentId, actor, text, session);
    return enrolmentOf(fee, { session });
  });
}

async function setDiscount(actor, feeId, { amount, reason }) {
  return inTransaction(async (session) => {
    const fee = await loadScopedFee(actor, feeId, { session });
    if (fee.closedNeverPaid) throw new HttpError(422, 'FEE_CLOSED', 'This fee is closed');
    if (!isOwner(actor) && fee.discount && fee.discount.status === 'approved') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the owner can change an approved discount');
    }
    const paid = await paidForFee(fee._id, { session });
    validateDiscount({ courseFee: fee.courseFee, amount, paid });
    fee.discount = buildDiscount(actor, { amount, reason }, clock.now());
    await fee.save({ session });
    await admitIfCovered(fee, session);
    const text = `Discount ${formatINR(amount)} ${isOwner(actor) ? 'given' : 'requested'}: ${reason}`;
    await pushHistory(fee.studentId, actor, text, session);
    return enrolmentOf(fee, { session });
  });
}

async function decideDiscount(actor, feeId, decision) {
  return inTransaction(async (session) => {
    const fee = await loadScopedFee(actor, feeId, { session });
    if (fee.closedNeverPaid) throw new HttpError(422, 'FEE_CLOSED', 'This fee is closed');
    if (!fee.discount || fee.discount.status !== 'pending') {
      throw new HttpError(422, 'DISCOUNT_NOT_PENDING', 'There is no discount waiting for approval');
    }
    const { amount, reason } = fee.discount;
    const now = clock.now();
    if (decision === 'approve') {
      const paid = await paidForFee(fee._id, { session });
      validateDiscount({ courseFee: fee.courseFee, amount, paid });
      fee.discount.status = 'approved';
      fee.discount.approvedBy = actor.id;
    } else {
      fee.discount.status = 'rejected';
    }
    fee.discount.decidedBy = actor.id;
    fee.discount.decidedAt = now;
    await fee.save({ session });
    await admitIfCovered(fee, session);
    const text = `Discount ${formatINR(amount)} ${decision === 'approve' ? 'approved' : 'rejected'}`;
    await pushHistory(fee.studentId, actor, text, session);
    return enrolmentOf(fee, { session });
  });
}

async function listDiscountRequests() {
  const fees = await Fee.find({ 'discount.status': 'pending', closedNeverPaid: { $ne: true } }).sort({ 'discount.requestedAt': 1 }).lean();
  const ids = (key) => fees.map((f) => f[key]);
  const [students, centres, batches, users] = await Promise.all([
    Student.find({ _id: { $in: ids('studentId') } }).select('regNo name').lean(),
    Centre.find({ _id: { $in: ids('centreId') } }).select('name').lean(),
    Batch.find({ _id: { $in: ids('batchId') } }).select('name').lean(),
    User.find({ _id: { $in: fees.map((f) => f.discount.requestedBy) } }).select('name').lean(),
  ]);
  const sm = byId(students); const cm = byId(centres); const bm = byId(batches); const um = byId(users);
  return fees.map((f) => {
    const s = sm.get(String(f.studentId)); const c = cm.get(String(f.centreId)); const b = bm.get(String(f.batchId));
    const u = um.get(String(f.discount.requestedBy));
    return {
      feeId: f._id,
      student: s && { _id: s._id, regNo: s.regNo, name: s.name },
      centre: c && { _id: c._id, name: c.name },
      batch: b && { _id: b._id, name: b.name },
      academicYear: f.academicYear,
      courseFee: f.courseFee,
      discount: {
        amount: f.discount.amount, reason: f.discount.reason, requestedAt: f.discount.requestedAt,
        requestedBy: u && { _id: u._id, name: u.name },
      },
    };
  });
}

module.exports = { loadScopedFee, getFeeView, updateInstalments, setDiscount, decideDiscount, listDiscountRequests };
