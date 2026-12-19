const mongoose = require('mongoose');
const { Schema } = mongoose;

const TargetSchema = new Schema({
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  target: { type: Number, required: true, min: 0, max: 10000, validate: { validator: Number.isSafeInteger, message: 'Whole number' } },
  setBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
}, { timestamps: true });
TargetSchema.index({ batchId: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('CoachingTarget', TargetSchema, 'coaching_targets');
