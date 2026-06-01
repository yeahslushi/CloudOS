const mongoose = require('mongoose');

const chirpContactSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  peer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'accepted', 'blocked'], default: 'pending' },
  direction: { type: String, enum: ['outgoing', 'incoming'], required: true },
}, { timestamps: true });

chirpContactSchema.index({ owner: 1, peer: 1 }, { unique: true });

module.exports = mongoose.model('ChirpContact', chirpContactSchema);
