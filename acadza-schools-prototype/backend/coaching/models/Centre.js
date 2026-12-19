const mongoose = require('mongoose');
const { Schema } = mongoose;

const CentreSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  address: { type: String, trim: true, default: '', maxlength: 300 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
CentreSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

module.exports = mongoose.model('CoachingCentre', CentreSchema, 'coaching_centres');
