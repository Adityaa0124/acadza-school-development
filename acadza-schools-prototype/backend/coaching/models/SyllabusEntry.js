const mongoose = require('mongoose');
const { Schema } = mongoose;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const SyllabusEntrySchema = new Schema({
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  academicYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
  weekStart: { type: String, required: true, match: ISO_DATE }, // Monday
  topics: { type: String, required: true, trim: true, maxlength: 1000 },
  remarks: { type: String, trim: true, default: '', maxlength: 500 },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
}, { timestamps: true });
SyllabusEntrySchema.index({ batchId: 1, weekStart: 1 }, { unique: true });

module.exports = mongoose.model('CoachingSyllabusEntry', SyllabusEntrySchema, 'coaching_syllabusentries');
