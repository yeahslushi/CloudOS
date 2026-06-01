const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/auth');
const { queueInstall, getInstallStatus, listInstalls } = require('../services/installManager');

const router = express.Router();

const installLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.INSTALL_RATE_LIMIT_PER_MIN || 8),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many install requests. Please wait and retry.' },
});

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    res.json({ installs: await listInstalls(req.user._id.toString()) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list installs', detail: err.message });
  }
});

router.post('/', installLimiter, async (req, res) => {
  try {
    const { appId } = req.body || {};
    if (!appId) return res.status(400).json({ error: 'appId is required' });
    const job = await queueInstall(req.user, appId);
    res.status(202).json({ job });
  } catch (err) {
    res.status(400).json({
      error: 'Install request rejected',
      detail: err.message,
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const job = await getInstallStatus(req.user._id.toString(), req.params.id);
    if (!job) return res.status(404).json({ error: 'Install job not found' });
    res.json({ job });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load install status', detail: err.message });
  }
});

module.exports = router;
