const { coversAdmission, summarizeFee } = require('./feeMath');
const { Payment, Student, Batch, Centre } = require('../models');
const { getSettings } = require('./settingsService');
const { buildAdmissionSnapshot } = require('./admissionFormService');
const clock = require('../utils/clock');
const { todayIST } = require('../utils/dates');

// Admits the student when valid payments cover the first instalment. The completing payment's date is the admission date.
async function admitIfCovered(fee, session) {
  if (fee.kind !== 'admission' || fee.admittedAt || fee.closedNeverPaid) return false;
  const payments = await Payment.find({ feeId: fee._id, status: 'valid' }).sort({ paidOn: 1, createdAt: 1, _id: 1 }).session(session).lean();
  let paid = 0; let completing;
  for (const payment of payments) { paid += payment.amount; if (coversAdmission(fee, paid)) { completing = payment; break; } }
  if (!completing) return false;
  const student = await Student.findById(fee.studentId).session(session);
  const batch = await Batch.findById(fee.batchId).session(session).lean();
  const centre = await Centre.findById(fee.centreId).session(session).lean();
  const settings = await getSettings();
  const now = clock.now();
  fee.admittedAt = completing.paidOn;
  fee.admittedBatchId = fee.batchId; fee.admittedCentreId = fee.centreId;
  fee.admissionForm = { snapshot: buildAdmissionSnapshot({ settings, student, centre, batch, fee, summary: summarizeFee(fee, paid, todayIST(now)), payment: completing, generatedAt: now }), generatedAt: now };
  await fee.save({ session });
  if (!student.admittedAt) { student.admittedAt = completing.paidOn; await student.save({ session }); }
  return true;
}

module.exports = { admitIfCovered };
