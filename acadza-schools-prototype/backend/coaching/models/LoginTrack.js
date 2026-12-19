const mongoose = require('mongoose');
const { Schema } = mongoose;

const LoginTrackSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'CoachingUser' },
  email: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('CoachingLoginTrack', LoginTrackSchema, 'coaching_logintracks');
