const mongoose = require('mongoose');
const { Payment } = require('../models');

async function paidTotals(feeIds, { session } = {}) {
  const ids = feeIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const rows = await Payment.aggregate([
    { $match: { feeId: { $in: ids }, status: 'valid' } },
    { $group: { _id: '$feeId', paid: { $sum: '$amount' } } },
  ]).session(session || null);
  return new Map(rows.map((r) => [String(r._id), r.paid]));
}

async function paidForFee(feeId, opts = {}) {
  return (await paidTotals([feeId], opts)).get(String(feeId)) || 0;
}

module.exports = { paidTotals, paidForFee };
