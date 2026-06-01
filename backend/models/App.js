const mongoose = require('mongoose');

const appSchema = new mongoose.Schema({
  appId: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: String,
  icon: { type: String, default: '📦' },
  type: { type: String, enum: ['builtin', 'iframe', 'js'], required: true },
  url: String,         // For iframe apps
  jsCode: String,      // For JS apps
  category: { type: String, default: 'utilities' },
  version: { type: String, default: '1.0.0' },
  author: String,
  isPublic: { type: Boolean, default: true },
  isSystem: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('App', appSchema);
