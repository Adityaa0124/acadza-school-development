const mongoose = require('mongoose');
const { Schema } = mongoose;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const RecordSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'CoachingStudent', required: true },
  status: { type: String, required: true, enum: ['P', 'A', 'L'] },
}, { _id: false });

const AttendanceSessionSchema = new Schema({
  batchId: { type: Schema.Types.ObjectId, ref: 'CoachingBatch', required: true },
  centreId: { type: Schema.Types.ObjectId, ref: 'CoachingCentre', required: true }, // copied from the batch
  academicYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ },  // copied from the batch
  date: { type: String, required: true, match: ISO_DATE },
  records: { type: [RecordSchema], default: [] },
  takenBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
  takenAt: { type: Date, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'CoachingUser', required: true },
  editCount: { type: Number, default: 0 },
}, { timestamps: true });
AttendanceSessionSchema.index({ batchId: 1, date: 1 }, { unique: true });
AttendanceSessionSchema.index({ 'records.studentId': 1, date: 1 });
AttendanceSessionSchema.index({ centreId: 1, date: 1 });

module.exports = mongoose.model('CoachingAttendanceSession', AttendanceSessionSchema, 'coaching_attendancesessions');
