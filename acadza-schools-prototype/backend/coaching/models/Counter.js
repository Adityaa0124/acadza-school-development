const mongoose = require('mongoose');
const { Schema } = mongoose;

const CounterSchema = new Schema({ _id: { type: String }, seq: { type: Number, default: 0 } }, { versionKey: false });

module.exports = mongoose.model('CoachingCounter', CounterSchema, 'coaching_counters');
