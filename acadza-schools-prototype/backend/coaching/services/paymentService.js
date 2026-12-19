const { Fee, Payment, Student, Batch, Centre, Setting, User } = require('../models');
const { loadScopedFee, getFeeView } = require('./feeService');
const { payableOf, summarizeFee } = require('./feeMath');
const { paidForFee } = require('./paymentQueries');
const { admitIfCovered } = require('./admissionService');
const { assertPaidOnAllowed, todayIST, formatDMY } = require('../utils/dates');
const { formatINR } = require('../utils/money');
const { HttpError } = require('../utils/httpError');
const clock = require('../utils/clock');
const { inTransaction } = require('../utils/transaction');

async function toPaymentView(payment) {
  const user = await User.findById(payment.recordedBy).select('name').lean();
  return { _id: payment._id, amount: payment.amount, paidOn: payment.paidOn, method: payment.method, reference: payment.reference, status: payment.status, recordedBy: user && { _id: user._id, name: user.name }, createdAt: payment.createdAt };
}
async function listPayments(actor, feeId) {
  const fee = await loadScopedFee(actor, feeId);
  const payments = await Payment.find({ feeId: fee._id }).sort({ paidOn: -1, createdAt: -1 }).lean();
  return Promise.all(payments.map(toPaymentView));
}
async function recordPayment(actor, feeId, input) {
  assertPaidOnAllowed(input.paidOn, actor.role);
  let outcome;
  try {
    await inTransaction(async (session) => {
      const fee = await loadScopedFee(actor, feeId, { session });
      if (fee.closedNeverPaid) throw new HttpError(422, 'FEE_CLOSED', 'This fee is closed');
      await Fee.updateOne({ _id: fee._id }, { $inc: { paymentSeq: 1 } }, { session });
      if (await Payment.exists({ requestId: input.requestId }).session(session)) throw new HttpError(409, 'ALREADY_SAVED', 'This payment was already saved');
      const paidBefore = await paidForFee(fee._id, { session });
      const pendingBefore = payableOf(fee) - paidBefore;
      if (input.amount > pendingBefore) throw new HttpError(422, 'AMOUNT_EXCEEDS_PENDING', `Amount is more than the pending ${formatINR(pendingBefore)}`);
      const [payment] = await Payment.create([{ studentId: fee.studentId, feeId: fee._id, centreId: fee.centreId, amount: input.amount, paidOn: input.paidOn, method: input.method, reference: input.reference || '', recordedBy: actor.id, requestId: input.requestId }], { session });
      const now = clock.now();
      const student = await Student.findById(fee.studentId).session(session);
      const becameAdmitted = await admitIfCovered(fee, session);
      if (becameAdmitted) student.admittedAt = fee.admittedAt;
      student.history.push({ actor: actor.id, at: now, text: `Payment ${formatINR(input.amount)} by ${input.method}, dated ${formatDMY(input.paidOn)}${becameAdmitted ? ' (admitted)' : ''}` });
      await student.save({ session });
      outcome = { paymentId: payment._id, admitted: becameAdmitted };
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern && err.keyPattern.requestId) throw new HttpError(409, 'ALREADY_SAVED', 'This payment was already saved');
    throw err;
  }
  const payment = await toPaymentView(await Payment.findById(outcome.paymentId).lean());
  const enrolment = await getFeeView(actor, feeId);
  return { payment, admitted: outcome.admitted, enrolment };
}
module.exports = { recordPayment, listPayments };
