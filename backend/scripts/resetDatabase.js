#!/usr/bin/env node
require('dotenv').config();
const mongoose = require('mongoose');

const MONGO = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cloudos';
const yes = process.env.CONFIRM_RESET === 'YES' || process.argv.includes('--yes');
const dryRun = process.argv.includes('--dry-run');

const main = async () => {
  await mongoose.connect(MONGO);
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const names = collections.map(collection => collection.name).sort();

  if (dryRun) {
    console.log('[RESET] Dry run. Collections that would be dropped:');
    console.log(names.length ? names.join('\n') : '(none)');
    await mongoose.disconnect();
    return;
  }

  if (!yes) {
    throw new Error('Refusing to reset database without CONFIRM_RESET=YES or --yes');
  }

  console.log(`[RESET] Dropping Mongo database: ${db.databaseName}`);
  await db.dropDatabase();
  await mongoose.disconnect();
  console.log('[RESET] Database reset complete. Run ./oxideos seed to recreate default apps/admin.');
};

main().catch(async (err) => {
  console.error('[RESET] Failed:', err.message);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
