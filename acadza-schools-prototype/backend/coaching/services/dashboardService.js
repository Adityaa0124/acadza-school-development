const { Fee, Payment, Batch, Centre, Target } = require('../models');
const { effectiveCentreFilter, asAggregateMatch } = require('../middlewares/scope');
const { todayIST, monthOf, monthRange } = require('../utils/dates');
const { summarizeFee } = require('./feeMath');
const { paidTotals } = require('./paymentQueries');
const { sumOrNull } = require('../utils/money');

const remainingOf = (target, admitted) => (target === null ? null : Math.max(target - admitted, 0));

async function getDashboard(actor, { month, centreId }) {
  const today = todayIST();
  const m = month || monthOf(today);
  const { start, end } = monthRange(m);
  const scope = effectiveCentreFilter(actor, centreId);
  const aggScope = asAggregateMatch(scope);
  // Admissions are counted where they were admitted (frozen fields), never by current batch/centre.
  const admittedScope = aggScope.centreId ? { admittedCentreId: aggScope.centreId } : {};

  const admittedRows = await Fee.aggregate([
    { $match: { ...admittedScope, kind: 'admission', admittedAt: { $gte: start, $lte: end } } },
    { $group: { _id: '$admittedBatchId', n: { $sum: 1 } } },
  ]);
  const admittedByBatch = new Map(admittedRows.map((r) => [String(r._id), r.n]));

  const scopedBatches = await Batch.find(scope).lean();
  const targets = await Target.find({ month: m, batchId: { $in: scopedBatches.map((b) => b._id) } }).lean();
  const targetByBatch = new Map(targets.map((t) => [String(t.batchId), t.target]));

  const shown = scopedBatches.filter((b) => b.isActive || admittedByBatch.has(String(b._id)) || targetByBatch.has(String(b._id)));
  const centres = await Centre.find(scope.centreId ? { _id: scope.centreId } : {}).sort({ name: 1 }).lean();
  const centreName = new Map(centres.map((c) => [String(c._id), c.name]));

  const byBatch = shown.map((b) => {
    const admitted = admittedByBatch.get(String(b._id)) || 0;
    const target = targetByBatch.has(String(b._id)) ? targetByBatch.get(String(b._id)) : null;
    return { batchId: String(b._id), name: b.name, centreId: String(b.centreId), centreName: centreName.get(String(b.centreId)) || '',
      academicYear: b.academicYear, admitted, target, remaining: remainingOf(target, admitted) };
  }).sort((a, b) => a.centreName.localeCompare(b.centreName) || a.name.localeCompare(b.name));

  const byCentre = centres
    .filter((c) => c.isActive || byBatch.some((r) => r.centreId === String(c._id)))
    .map((c) => {
      const rows = byBatch.filter((r) => r.centreId === String(c._id));
      const admitted = rows.reduce((s, r) => s + r.admitted, 0);
      const target = sumOrNull(rows.map((r) => r.target));
      return { centreId: String(c._id), name: c.name, admitted, target, remaining: remainingOf(target, admitted) };
    });

  const admitted = byCentre.reduce((s, c) => s + c.admitted, 0);
  const target = sumOrNull(byCentre.map((c) => c.target));

  // One query covers both "this month" and "today": the range spans from the earlier to the later of the two.
  const lo = start <= today ? start : today;
  const hi = end >= today ? end : today;
  const [collected] = await Payment.aggregate([
    { $match: { ...aggScope, status: 'valid', paidOn: { $gte: lo, $lte: hi } } },
    { $group: { _id: null,
      month: { $sum: { $cond: [{ $and: [{ $gte: ['$paidOn', start] }, { $lte: ['$paidOn', end] }] }, '$amount', 0] } },
      today: { $sum: { $cond: [{ $eq: ['$paidOn', today] }, '$amount', 0] } } } },
  ]);

  const openFees = await Fee.find({ ...scope, $or: [{ admittedAt: { $ne: null } }, { kind: 'continuation' }] })
    .select('courseFee discount instalments admittedAt kind').lean();
  const paid = await paidTotals(openFees.map((f) => f._id));
  let pendingTotal = 0; let overdueTotal = 0;
  for (const f of openFees) {
    const s = summarizeFee(f, paid.get(String(f._id)) || 0, today);
    pendingTotal += s.pending; overdueTotal += s.overdueAmount;
  }
  const unadmitted = await Fee.find({ ...scope, kind: 'admission', admittedAt: null, closedNeverPaid: { $ne: true } }).select('_id').lean();
  const unadmittedPaid = await paidTotals(unadmitted.map((f) => f._id));
  const partPaidCount = unadmittedPaid.size; // paidTotals only has fees with a valid payment
  const awaitingPaymentCount = unadmitted.length - partPaidCount;

  return {
    month: m, today,
    admissions: { admitted, target, remaining: remainingOf(target, admitted) },
    byCentre, byBatch,
    fees: {
      collectedToday: collected ? collected.today : 0,
      collectedThisMonth: collected ? collected.month : 0,
      pendingTotal, overdueTotal, awaitingPaymentCount, partPaidCount,
    },
  };
}

module.exports = { getDashboard };
