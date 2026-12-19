const mongoose = require('mongoose');
const { Schema } = mongoose;

const MessageLogSchema = new Schema({
  kind: { type: String, required: true, enum: ['weekly', 'report_card'] },
  studentId: { type: Schema.Types.ObjectId, ref: 'CoachingStudent', required: true },
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true },
  period: { type: String, required: true, match: /^\d{4}-\d{2}(-\d{2})?$/ }, // weekly: Monday 'YYYY-MM-DD'; report_card: 'YYYY-MM'
  channel: { type: String, required: true, enum: ['whatsapp_manual', 'whatsapp_cloud'] },
  to: { type: String, required: true },          // 10-digit number the message went to
  text: { type: String, required: true, maxlength: 4000 },
  status: { type: String, required: true, enum: ['sent', 'failed', 'queued', 'delivered', 'read'] },
  note: { type: String, trim: true, default: '', maxlength: 200 },
  actor: { type: Schema.Types.ObjectId, ref: 'CoachingUser', default: null }, // null only for a future automatic sender
  at: { type: Date, required: true },
  providerMessageId: { type: String, default: null }, // for the Meta Cloud API later
  error: { type: String, default: null },
  requestId: { type: String, default: null },
}, { timestamps: true });
MessageLogSchema.index({ kind: 1, period: 1, studentId: 1, at: -1 });
MessageLogSchema.index({ requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });

module.exports = mongoose.model('CoachingMessageLog', MessageLogSchema, 'coaching_messagelogs');
