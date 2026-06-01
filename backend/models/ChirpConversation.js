const mongoose = require('mongoose');

const chirpConversationSchema = new mongoose.Schema({
  type: { type: String, enum: ['direct', 'group'], required: true },
  title: { type: String, trim: true, maxlength: 80 },
  members: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['owner', 'member'], default: 'member' },
    joinedAt: { type: Date, default: Date.now },
    lastReadAt: Date,
    muted: { type: Boolean, default: false },
  }],
  blockedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

chirpConversationSchema.index({ 'members.user': 1, updatedAt: -1 });

module.exports = mongoose.model('ChirpConversation', chirpConversationSchema);
