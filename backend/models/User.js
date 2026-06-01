const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 32,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
  },
  preferences: {
    theme: { type: String, default: 'dark' },
    wallpaper: { type: String, default: 'default' },
    language: { type: String, default: 'en' },
    displayResolution: { type: String, default: '1366x768' },
    defaultApps: {
      text: { type: String, default: 'editor' },
      code: { type: String, default: 'code' },
      image: { type: String, default: 'preview' },
      link: { type: String, default: 'browser' },
      package: { type: String, default: 'package-installer' },
      unknown: { type: String, default: 'file-inspector' },
    },
    developerMode: { type: Boolean, default: false },
    startupApps: [{ type: String }],
    firstRunComplete: { type: Boolean, default: false },
    profile: {
      displayName: String,
      avatar: String,
      status: { type: String, default: 'Available' },
      privacy: { type: String, enum: ['public', 'contacts', 'private'], default: 'contacts' },
    },
  },
  appPermissions: [{
    appId: String,
    permissions: [String],
    grantedAt: { type: Date, default: Date.now },
  }],
  installedApps: [{
    appId: String,
    name: String,
    icon: String,
    url: String,
    type: { type: String, enum: ['builtin', 'iframe', 'js'] },
    pinnedToTaskbar: { type: Boolean, default: false },
  }],
  installedGames: [{
    gameId: String,
    title: String,
    icon: String,
    category: String,
    source: { type: String, enum: ['iframe', 'builtin'] },
    url: String,
    installedAt: { type: Date, default: Date.now },
  }],
  storageQuota: { type: Number, default: 1073741824 }, // 1GB default
  storageUsed: { type: Number, default: 0 },
  lastLogin: Date,
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

userSchema.pre('save', async function (next) {
  this.updatedAt = new Date();
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
