const mongoose = require('mongoose');
const { Schema } = mongoose;
const { PAYMENT_METHODS } = require('../constants');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const rupees = { validator: Number.isSafeInteger, message: '{PATH} must be whole rupees' };

const PaymentSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'CoachingStudent', required: true },
  feeId: { type: Schema.Types.ObjectId, ref: 'CoachingFee', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  amount: { type: Number, required: true, min: 1, validate: rupees },
  paidOn: { type: String, required: true, match: ISO_DATE },
  method: { type: String, required: true, enum: PAYMENT_METHODS },
  reference: { type: String, trim: true, default: '', maxlength: 100 },
  recordedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
  status: { type: String, enum: ['valid', 'cancelled'], default: 'valid' }, // cancelling is parked (docs/decisions/part-1.md): no route may set 'cancelled' until decided
  cancelReason: { type: String, default: null }, // cancelling is parked; field kept for later
  requestId: { type: String, default: null }, // idempotency key from the payment form
}, { timestamps: true });
PaymentSchema.index({ feeId: 1, status: 1 });
PaymentSchema.index({ requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });
PaymentSchema.index({ centreId: 1, paidOn: 1 });

module.exports = mongoose.model('CoachingPayment', PaymentSchema, 'coaching_payments');
