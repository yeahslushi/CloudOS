const express = require('express');
const { authenticate } = require('../middleware/auth');
const { ensureUserContainer, getWorkspaceStatus, installAptPackages } = require('../services/container');

const router = express.Router();
router.use(authenticate);

router.get('/status', async (req, res) => {
  try {
    const status = await getWorkspaceStatus(req.user);
    res.json(status);
  } catch (error) {
    console.error('[WORKSPACE] Status error:', error);
    res.status(500).json({ error: error.message || 'Failed to get workspace status' });
  }
});

router.post('/ensure', async (req, res) => {
  try {
    const info = await ensureUserContainer(req.user);
    res.json(info);
  } catch (error) {
    console.error('[WORKSPACE] Ensure error:', error);
    res.status(500).json({ error: error.message || 'Failed to prepare workspace container' });
  }
});

router.post('/apt-install', async (req, res) => {
  try {
    const result = await installAptPackages(req.user, req.body?.packages || []);
    res.json(result);
  } catch (error) {
    console.error('[WORKSPACE] APT install error:', error);
    res.status(400).json({ error: error.message || 'Failed to install packages' });
  }
});

module.exports = router;
