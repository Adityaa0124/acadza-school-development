const mongoose = require('mongoose');
const { Schema } = mongoose;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const rupees = { validator: Number.isSafeInteger, message: '{PATH} must be whole rupees' };

const InstalmentSchema = new Schema({
  amount: { type: Number, required: true, min: 1, validate: rupees },
  dueDate: { type: String, required: true, match: ISO_DATE },
}, { _id: false });

const DiscountSchema = new Schema({
  amount: { type: Number, required: true, min: 1, validate: rupees },
  reason: { type: String, required: true, trim: true, maxlength: 200 },
  status: { type: String, required: true, enum: ['pending', 'approved', 'rejected'] },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', default: null },
  requestedAt: { type: Date, default: null },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', default: null },
  decidedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', default: null },
  decidedAt: { type: Date, default: null },
}, { _id: false });

const FeeSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'CoachingStudent', required: true },
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  academicYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
  courseFee: { type: Number, required: true, min: 1, validate: rupees }, // copied from batch.standardFee, never re-read
  discount: { type: DiscountSchema, default: null },
  instalments: {
    type: [InstalmentSchema],
    validate: { validator: (a) => a.length >= 1 && a.length <= 3, message: 'Between 1 and 3 instalments' },
  },
  admittedAt: { type: String, default: null, match: ISO_DATE }, // paidOn of the payment that made valid payments cover the full first instalment; set once
  admissionForm: {
    snapshot: { type: Schema.Types.Mixed, default: null }, // written once, never changed
    generatedAt: { type: Date, default: null },
  },
  closedNeverPaid: { type: Boolean, default: false },
  paymentSeq: { type: Number, default: 0 },
  kind: { type: String, enum: ['admission', 'continuation'], default: 'admission' },
  admittedBatchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', default: null },   // frozen at admission
  admittedCentreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', default: null }, // frozen at admission
}, { timestamps: true, minimize: false });
FeeSchema.index({ studentId: 1, academicYear: 1 }, { unique: true });
FeeSchema.index({ centreId: 1, admittedAt: 1 });
FeeSchema.index({ admittedCentreId: 1, admittedAt: 1 });
FeeSchema.index({ admittedBatchId: 1, admittedAt: 1 });
FeeSchema.index({ batchId: 1 });
FeeSchema.index({ 'discount.status': 1 });

module.exports = mongoose.model('CoachingFee', FeeSchema, 'coaching_fees');
