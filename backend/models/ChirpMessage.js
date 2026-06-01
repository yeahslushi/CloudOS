const mongoose = require('mongoose');

const chirpMessageSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'ChirpConversation', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, trim: true, maxlength: 4000 },
  readBy: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    readAt: { type: Date, default: Date.now },
  }],
  editedAt: Date,
  deletedAt: Date,
  reportCount: { type: Number, default: 0 },
}, { timestamps: true });

chirpMessageSchema.index({ conversation: 1, createdAt: -1 });

module.exports = mongoose.model('ChirpMessage', chirpMessageSchema);
