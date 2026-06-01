const express = require('express');
const App = require('../models/App');
const { authenticate } = require('../middleware/auth');
const { CATEGORIES, getAppCatalog } = require('../services/appCatalog');
const { listInstalls } = require('../services/installManager');

const router = express.Router();
router.use(authenticate);

// GET /api/apps/catalog - canonical system/linux/web catalog with install state
router.get('/catalog', async (req, res) => {
  try {
    const installs = await listInstalls(req.user._id.toString());
    const installedIds = new Set([
      ...(req.user.installedApps || []).map((app) => app.appId),
      ...installs.filter((item) => item.status === 'installed').map((item) => item.appId),
    ]);
    const installByApp = new Map(installs.map((item) => [item.appId, item]));
    const catalog = getAppCatalog().map((app) => ({
      ...app,
      installed: app.installProvider === 'builtin' || installedIds.has(app.appId),
      installStatus: installByApp.get(app.appId)?.status || (app.installProvider === 'builtin' ? 'installed' : 'available'),
    }));
    res.json({ categories: CATEGORIES, apps: catalog });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load app catalog', detail: err.message });
  }
});

// GET /api/apps - list all available apps
router.get('/', async (req, res) => {
  try {
    const apps = await App.find({ isPublic: true }).select('-jsCode');
    res.json({ apps });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list apps' });
  }
});

// GET /api/apps/:appId
router.get('/:appId', async (req, res) => {
  try {
    const app = await App.findOne({ appId: req.params.appId });
    if (!app) return res.status(404).json({ error: 'App not found' });
    res.json({ app });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get app' });
  }
});

module.exports = router;
