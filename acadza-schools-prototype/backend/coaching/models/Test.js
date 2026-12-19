const mongoose = require('mongoose');
const { Schema } = mongoose;

const MarkSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'CoachingStudent', required: true },
  marks: { type: Number, default: null }, // null = absent; range is checked in the service
}, { _id: false });

const TestSchema = new Schema({
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  academicYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  subject: { type: String, required: true, trim: true, maxlength: 40 },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  maxMarks: { type: Number, required: true, min: 1, max: 1000, validate: { validator: Number.isInteger, message: 'Whole number' } },
  remark: { type: String, trim: true, default: '', maxlength: 300 },
  marks: { type: [MarkSchema], default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
  requestId: { type: String, default: null },
}, { timestamps: true });
TestSchema.index({ batchId: 1, date: -1 });
TestSchema.index({ 'marks.studentId': 1, date: 1 });
TestSchema.index({ requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });

module.exports = mongoose.model('CoachingTest', TestSchema, 'coaching_tests');
