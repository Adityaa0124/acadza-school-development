const { Fee, Student, Batch, Centre } = require('../models');
const { effectiveCentreFilter, centreFilter } = require('../middlewares/scope');
const { todayIST } = require('../utils/dates');
const byId = require('../utils/byId');
const { summarizeFee, FEE_STATUS } = require('./feeMath');
const { paidTotals } = require('./paymentQueries');

// Fees that owe money and have had a payment or an admission: admitted, part paid (not admitted yet) and continuation fees.
async function listDues(actor, query) {
  const today = todayIST();
  const filter = { ...effectiveCentreFilter(actor, query.centreId), closedNeverPaid: { $ne: true } };
  if (query.batchId) filter.batchId = query.batchId;
  if (query.academicYear) filter.academicYear = query.academicYear;

  const fees = await Fee.find(filter).lean();
  const paid = await paidTotals(fees.map((f) => f._id));
  const rows = [];
  for (const fee of fees) {
    const s = summarizeFee(fee, paid.get(String(fee._id)) || 0, today);
    if (s.pending <= 0 || s.status === FEE_STATUS.AWAITING) continue;
    if (query.overdueOnly && !s.isOverdue) continue;
    if (query.dueBy && (!s.nextDue || s.nextDue.dueDate > query.dueBy)) continue;
    rows.push({ fee, s });
  }

  const studentIds = rows.map((r) => r.fee.studentId);
  const batchIds = rows.map((r) => r.fee.batchId);
  const centreIds = rows.map((r) => r.fee.centreId);
  const [students, batches, centres] = await Promise.all([
    Student.find({ _id: { $in: studentIds }, ...centreFilter(actor) }).select('regNo name parentName parentPhone').lean(),
    Batch.find({ _id: { $in: batchIds } }).select('name').lean(),
    Centre.find({ _id: { $in: centreIds } }).select('name').lean(),
  ]);
  const studentById = byId(students);
  const batchById = byId(batches);
  const centreById = byId(centres);

  const dues = rows.filter(({ fee }) => studentById.has(String(fee.studentId))).map(({ fee, s }) => ({
    feeId: fee._id,
    student: studentById.get(String(fee.studentId)),
    centre: centreById.get(String(fee.centreId)),
    batch: batchById.get(String(fee.batchId)),
    academicYear: fee.academicYear,
    status: s.status,
    admissionRemaining: s.admissionRemaining,
    payable: s.payable,
    paid: s.paid,
    pending: s.pending,
    isOverdue: s.isOverdue,
    overdueAmount: s.overdueAmount,
    nextDue: s.nextDue,
  }));
  // Overdue first, then the larger overdue amount, then the earliest next due date.
  dues.sort((a, b) => (b.isOverdue - a.isOverdue)
    || (b.overdueAmount - a.overdueAmount)
    || String(a.nextDue ? a.nextDue.dueDate : '9999').localeCompare(String(b.nextDue ? b.nextDue.dueDate : '9999')));
  return dues;
}

module.exports = { listDues };
