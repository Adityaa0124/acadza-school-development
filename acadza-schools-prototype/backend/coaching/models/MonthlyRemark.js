const mongoose = require('mongoose');
const { Schema } = mongoose;

const MonthlyRemarkSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'CoachingStudent', required: true },
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  text: { type: String, required: true, trim: true, maxlength: 500 },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
}, { timestamps: true });
MonthlyRemarkSchema.index({ studentId: 1, month: 1 }, { unique: true });
MonthlyRemarkSchema.index({ batchId: 1, month: 1 });

module.exports = mongoose.model('CoachingMonthlyRemark', MonthlyRemarkSchema, 'coaching_monthlyremarks');
