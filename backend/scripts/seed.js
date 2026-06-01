#!/usr/bin/env node
/**
 * CloudOS — Database seed script
 * Run: node backend/scripts/seed.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const App = require('../models/App');
const { initUserStorage } = require('../services/storage');

const SYSTEM_APPS = [
  { appId: 'terminal',   name: 'Terminal',     icon: '🖥️', type: 'builtin', category: 'System',    description: 'Full shell access via node-pty', isSystem: true, isPublic: true },
  { appId: 'browser',    name: 'Browser',      icon: '🌐', type: 'builtin', category: 'Internet',  description: 'Persistent server-side Chromium browser via Puppeteer', isSystem: true, isPublic: true },
  { appId: 'chirp',      name: 'Chirp',        icon: '💬', type: 'builtin', category: 'Messaging', description: 'CloudOS direct and group messaging', isSystem: true, isPublic: true },
  { appId: 'games',      name: 'Oxide Games',  icon: '🎮', type: 'builtin', category: 'Gaming',    description: 'HTML games marketplace and player', isSystem: true, isPublic: true },
  { appId: 'files',      name: 'File Manager', icon: '📁', type: 'builtin', category: 'System',    description: 'Per-user sandboxed filesystem', isSystem: true, isPublic: true },
  { appId: 'editor',     name: 'Text Editor',  icon: '📝', type: 'builtin', category: 'Office',    description: 'Monaco editor with syntax highlighting', isSystem: true, isPublic: true },
  { appId: 'calculator', name: 'Calculator',   icon: '🧮', type: 'builtin', category: 'Utilities', description: 'Scientific calculator', isSystem: true, isPublic: true },
  { appId: 'settings',   name: 'Settings',     icon: '⚙️', type: 'builtin', category: 'System',    description: 'Theme and account settings', isSystem: true, isPublic: true },
  { appId: 'appstore',   name: 'App Store',    icon: '🏪', type: 'builtin', category: 'System',    description: 'Browse and install applications', isSystem: true, isPublic: true },
  { appId: 'packages',   name: 'Package Center', icon: '📦', type: 'builtin', category: 'System',  description: 'Search and install APT, Flatpak, and gaming bundles', isSystem: true, isPublic: true },
  { appId: 'container',  name: 'Container',    icon: '🐳', type: 'builtin', category: 'System',    description: 'Containerized Linux workspace with GUI apps', isSystem: true, isPublic: true },
  { appId: 'notes',      name: 'Notes',        icon: '🗒️', type: 'builtin', category: 'Office',    description: 'Fast local notes for CloudOS', isSystem: true, isPublic: true },
  { appId: 'monitor',    name: 'System Monitor', icon: '📈', type: 'builtin', category: 'System',  description: 'Live CloudOS and container telemetry', isSystem: true, isPublic: true },
];

async function seed() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cloudos';
  console.log('[SEED] Connecting to:', uri);
  await mongoose.connect(uri);
  console.log('[SEED] Connected');

  // Seed system apps
  let appCount = 0;
  for (const appData of SYSTEM_APPS) {
    const exists = await App.findOne({ appId: appData.appId });
    if (!exists) {
      await App.create(appData);
      appCount++;
      console.log(`[SEED] Created app: ${appData.name}`);
    }
  }
  console.log(`[SEED] Apps: ${appCount} created, ${SYSTEM_APPS.length - appCount} already existed`);

  // Seed admin user if none exists
  const adminExists = await User.findOne({ role: 'admin' });
  if (!adminExists) {
    const adminUser = process.env.ADMIN_USERNAME || 'admin';
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@cloudos.local';
    const adminPass = process.env.ADMIN_PASSWORD || 'admin123';

    const user = await User.create({
      username: adminUser,
      email: adminEmail,
      password: adminPass,
      role: 'admin',
    });
    await initUserStorage(user._id.toString());
    console.log(`[SEED] Created admin user: ${adminUser} / ${adminPass}`);
    console.log('[SEED] ⚠️  CHANGE THE ADMIN PASSWORD IMMEDIATELY!');
  } else {
    console.log(`[SEED] Admin user already exists: ${adminExists.username}`);
  }

  await mongoose.disconnect();
  console.log('[SEED] Done!');
}

seed().catch(err => {
  console.error('[SEED] Error:', err);
  process.exit(1);
});
