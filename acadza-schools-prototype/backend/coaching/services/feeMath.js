const { HttpError } = require('../utils/httpError');
const { isRupees, sumRupees, formatINR } = require('../utils/money');
const { isValidISODate } = require('../utils/dates');
const { ROLES } = require('../constants');

const FEE_STATUS = Object.freeze({ AWAITING: 'awaiting_payment', PART_PAID: 'part_paid_not_admitted', ADMITTED: 'admitted', CONTINUING: 'continuing', CLOSED: 'closed_never_paid' });

function statusOf(fee, paid = 0) {
  if (fee.closedNeverPaid) return FEE_STATUS.CLOSED;
  if (fee.kind === 'continuation') return FEE_STATUS.CONTINUING;
  return fee.admittedAt ? FEE_STATUS.ADMITTED : (paid > 0 ? FEE_STATUS.PART_PAID : FEE_STATUS.AWAITING);
}

const approvedDiscount = (fee) => (fee.discount && fee.discount.status === 'approved' ? fee.discount.amount : 0);
const pendingDiscount = (fee) => (fee.discount && fee.discount.status === 'pending' ? fee.discount.amount : 0);
const payableOf = (fee) => fee.courseFee - approvedDiscount(fee);
// The full first instalment admits; capped at the payable so a large approved discount cannot make admission impossible.
const admissionThreshold = (fee) => Math.min(fee.instalments?.[0]?.amount || 0, payableOf(fee));
const coversAdmission = (fee, paid) => paid >= admissionThreshold(fee);

// The owner's discount is approved at once; staff only request one.
function buildDiscount(actor, { amount, reason }, now) {
  const owner = actor.role === ROLES.OWNER;
  return {
    amount, reason, status: owner ? 'approved' : 'pending', requestedBy: actor.id, requestedAt: now,
    approvedBy: owner ? actor.id : null, decidedBy: owner ? actor.id : null, decidedAt: owner ? now : null,
  };
}

function validateInstalments(instalments, planned) {
  if (!Array.isArray(instalments) || instalments.length < 1 || instalments.length > 3) {
    throw new HttpError(422, 'INSTALMENT_COUNT', 'Enter 1 to 3 instalments');
  }
  const clean = instalments.map((i) => ({ amount: i.amount, dueDate: i.dueDate }));
  for (const i of clean) {
    if (!isRupees(i.amount) || i.amount < 1) throw new HttpError(400, 'VALIDATION_ERROR', 'Instalment amounts must be whole rupees');
    if (!isValidISODate(i.dueDate)) throw new HttpError(400, 'VALIDATION_ERROR', 'Instalment dates must be real dates');
  }
  for (let k = 1; k < clean.length; k += 1) {
    if (clean[k].dueDate <= clean[k - 1].dueDate) {
      throw new HttpError(422, 'INSTALMENT_DATES_ORDER', 'Each instalment date must be after the previous one');
    }
  }
  const total = sumRupees(clean.map((i) => i.amount));
  if (total !== planned) {
    throw new HttpError(422, 'INSTALMENT_SUM_MISMATCH', `Instalments add up to ${formatINR(total)} but the fee to plan is ${formatINR(planned)}`);
  }
  return clean;
}

function validateDiscount({ courseFee, amount, paid }) {
  if (!isRupees(amount) || amount < 1 || amount >= courseFee) {
    throw new HttpError(422, 'DISCOUNT_TOO_LARGE', 'Discount must be less than the course fee');
  }
  if (courseFee - amount < paid) {
    throw new HttpError(422, 'DISCOUNT_BELOW_PAID', `After this discount the fee would be less than the ${formatINR(paid)} already paid`);
  }
}

function summarizeFee(fee, paid, today) {
  const payable = payableOf(fee);
  const pending = fee.closedNeverPaid ? 0 : payable - paid;
  const status = statusOf(fee, paid);
  const list = fee.instalments || [];
  let before = 0; // sum of earlier instalment amounts
  const instalments = list.map((inst, k) => {
    const covered = pending <= 0 ? inst.amount : Math.max(0, Math.min(inst.amount, paid - before));
    before += inst.amount;
    let state;
    if (covered >= inst.amount) state = 'paid';
    else if (inst.dueDate < today) state = 'overdue';
    else if (covered > 0) state = 'part_paid';
    else state = 'due';
    return { index: k + 1, amount: inst.amount, dueDate: inst.dueDate, covered, state };
  });
  const rawOverdue = instalments.filter((i) => i.state === 'overdue').reduce((s, i) => s + (i.amount - i.covered), 0);
  const overdueAmount = status !== FEE_STATUS.AWAITING && status !== FEE_STATUS.PART_PAID && pending > 0 ? Math.min(rawOverdue, pending) : 0;
  const open = pending > 0 ? instalments.find((i) => i.covered < i.amount) : undefined;
  const plannedTotal = list.reduce((s, i) => s + i.amount, 0);
  const admissionRemaining = fee.kind !== 'continuation' && !fee.admittedAt && !fee.closedNeverPaid ? Math.max(0, admissionThreshold(fee) - paid) : 0;
  return {
    courseFee: fee.courseFee,
    discountApproved: approvedDiscount(fee),
    discountPending: pendingDiscount(fee),
    discountNote: pendingDiscount(fee) ? 'discount waiting for approval' : null,
    payable, paid, pending, status,
    admissionRemaining, admissionMessage: status === FEE_STATUS.PART_PAID ? `${formatINR(admissionRemaining)} more to complete admission` : null,
    isOverdue: overdueAmount > 0,
    overdueAmount,
    nextDue: open ? { index: open.index, amount: Math.min(open.amount - open.covered, pending), dueDate: open.dueDate } : null,
    instalments,
    plannedTotal,
    planMismatch: plannedTotal !== payable,
  };
}

module.exports = { FEE_STATUS, statusOf, approvedDiscount, payableOf, admissionThreshold, coversAdmission, buildDiscount, validateInstalments, validateDiscount, summarizeFee };
