const mongoose = require('mongoose');
const { Schema } = mongoose;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const HistorySchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'CoachingUser' },
  at: { type: Date, required: true },
  text: { type: String, required: true },
}, { _id: false });

const StudentSchema = new Schema({
  regNo: { type: String, required: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  photo: { type: String, default: null }, // file name in uploads/photos, never overwritten
  dob: { type: String, default: null, match: ISO_DATE },
  grade: { type: String, required: true, trim: true, maxlength: 20 },
  school: { type: String, trim: true, default: '', maxlength: 120 },
  phone: { type: String, default: null },
  email: { type: String, trim: true, lowercase: true, default: '' },
  parentName: { type: String, required: true, trim: true, maxlength: 100 },
  parentRelation: { type: String, required: true, trim: true, maxlength: 30 },
  parentPhone: { type: String, required: true },
  parentWhatsapp: { type: String, default: null },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true }, // current enrolment's centre
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },   // current enrolment's batch
  batchFrom: { type: String, default: null, match: ISO_DATE }, // day the student moved into batchId; null = never moved
  previousBatchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', default: null }, // batch before the last move; its roster keeps the student before batchFrom
  currentFeeId: { type: Schema.Types.ObjectId, ref: 'CoachingFee', default: null },
  admittedAt: { type: String, default: null, match: ISO_DATE }, // paidOn of the first admitting payment ever; set once
  history: { type: [HistorySchema], default: [] },
  requestId: { type: String, default: null }, // idempotency key from the registration form
}, { timestamps: true });
StudentSchema.index({ regNo: 1 }, { unique: true });
StudentSchema.index({ requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });
StudentSchema.index({ parentPhone: 1 });
StudentSchema.index({ phone: 1 });
StudentSchema.index({ parentWhatsapp: 1 });
StudentSchema.index({ centreId: 1, batchId: 1 });

module.exports = mongoose.model('CoachingStudent', StudentSchema, 'coaching_students');
