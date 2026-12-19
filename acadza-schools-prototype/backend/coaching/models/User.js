const mongoose = require('mongoose');
const { Schema } = mongoose;

const UserSchema = new Schema({
  name: { type: String, trim: true },
  username: { type: String, trim: true, lowercase: true },
  phone: { type: String },
  password: { type: String, select: false }, // bcrypt hash
  // Which product owns this account. Lets coaching and school users share one collection later without mixing up roles.
  orgType: { type: String, default: 'coaching', immutable: true },
  role: { type: String, default: 'student' }, // superadmin | staff | teacher (parent, student, coaching reserved)
  email: { type: String, trim: true, lowercase: true },
  city: { type: String },
  language: { type: String },
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  planType: { type: String, default: 'silver' },
  course: { type: String, default: 'JEE' },
  programme: { type: String },
  signupMode: { type: String },
  signupCoupon: { type: String },
  referralCode: { type: String },
  orionClass: { type: Number },
  reference: { type: String, default: '' },
  isBlocked: { type: Boolean, default: false },
  deviceId: { type: String },
  deviceType: { type: String },
  lastActive: { type: Date },
  meta: {},
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', default: null },
  tokenVersion: { type: Number, default: 0 },
}, { timestamps: true });
UserSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });
UserSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
UserSchema.set('toJSON', {
  transform: (doc, ret) => { delete ret.password; delete ret.tokenVersion; delete ret.__v; return ret; },
});

module.exports = mongoose.model('CoachingUser', UserSchema, 'coaching_users');
