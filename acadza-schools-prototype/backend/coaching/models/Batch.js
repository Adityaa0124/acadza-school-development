const mongoose = require('mongoose');
const { Schema } = mongoose;

const rupees = { validator: Number.isSafeInteger, message: '{PATH} must be whole rupees' };

const BatchSchema = new Schema({
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  academicYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
  course: { type: String, required: true, enum: ['JEE', 'NEET', 'Foundation'] },
  grade: { type: String, required: true, trim: true, maxlength: 20 },
  coachingTeacherId: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
  schedule: {
    days: [{ type: String, enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }],
    time: { type: String, default: '' }, // 'HH:MM' 24h or ''
  },
  standardFee: { type: Number, required: true, min: 1, validate: rupees },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
BatchSchema.index({ centreId: 1, academicYear: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
BatchSchema.index({ coachingTeacherId: 1 });

module.exports = mongoose.model('CoachingBatch', BatchSchema, 'coaching_batches');
