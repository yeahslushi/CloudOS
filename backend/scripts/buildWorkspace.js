#!/usr/bin/env node
require('dotenv').config();
process.env.CONTAINER_REBUILD_IMAGE = process.env.CONTAINER_REBUILD_IMAGE || '1';
const { ensureImage } = require('../services/container');

ensureImage()
  .then(() => {
    console.log('[WORKSPACE] cloudos-workspace image is ready');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[WORKSPACE] Failed to build workspace image:', err.message);
    process.exit(1);
  });
