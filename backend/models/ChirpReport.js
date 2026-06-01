const mongoose = require('mongoose');

const chirpReportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  targetUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'ChirpConversation' },
  message: { type: mongoose.Schema.Types.ObjectId, ref: 'ChirpMessage' },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  status: { type: String, enum: ['open', 'reviewed', 'closed'], default: 'open' },
}, { timestamps: true });

module.exports = mongoose.model('ChirpReport', chirpReportSchema);
