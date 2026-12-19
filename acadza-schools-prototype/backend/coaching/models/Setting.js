const mongoose = require('mongoose');
const { Schema } = mongoose;

const SettingSchema = new Schema({
  _id: { type: String, default: 'main' },
  coachingName: { type: String, trim: true, default: '' },
  logo: { type: String, default: null }, // file name in uploads/logos, never overwritten
}, { timestamps: true });

module.exports = mongoose.model('CoachingSetting', SettingSchema, 'coaching_settings');
