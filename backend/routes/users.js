const express = require('express');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/users/me
router.get('/me', (req, res) => {
  res.json({ user: req.user.toSafeObject() });
});

// PATCH /api/users/preferences
router.patch('/preferences', async (req, res) => {
  try {
    const { theme, wallpaper, language, defaultApps, displayResolution, developerMode, startupApps, firstRunComplete } = req.body;
    const update = {};
    if (theme) update['preferences.theme'] = theme;
    if (wallpaper) update['preferences.wallpaper'] = wallpaper;
    if (language) update['preferences.language'] = language;
    if (defaultApps) update['preferences.defaultApps'] = defaultApps;
    if (displayResolution) update['preferences.displayResolution'] = displayResolution;
    if (typeof developerMode === 'boolean') update['preferences.developerMode'] = developerMode;
    if (Array.isArray(startupApps)) update['preferences.startupApps'] = startupApps;
    if (typeof firstRunComplete === 'boolean') update['preferences.firstRunComplete'] = firstRunComplete;

    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('-password');
    res.json({ user: user.toSafeObject() });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

// PATCH /api/users/password
router.patch('/password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    user.password = newPassword;
    await user.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// GET /api/users/apps
router.get('/apps', async (req, res) => {
  const user = await User.findById(req.user._id);
  res.json({ apps: user.installedApps });
});


// POST /api/users/apps/install — install a public web/custom app into the user's launcher
router.post('/apps/install', async (req, res) => {
  try {
    const { appId } = req.body || {};
    const App = require('../models/App');
    const app = await App.findOne({ appId, isPublic: true }).select('-jsCode');
    if (!app) return res.status(404).json({ error: 'App not found' });

    const user = await User.findById(req.user._id);
    const exists = user.installedApps.some(a => a.appId === app.appId);
    if (!exists) {
      user.installedApps.push({ appId: app.appId, name: app.name, icon: app.icon, url: app.url, type: app.type });
      await user.save();
    }
    res.json({ success: true, apps: user.installedApps });
  } catch (err) {
    res.status(500).json({ error: 'Failed to install app' });
  }
});

// POST /api/users/apps/:appId/pin
router.post('/apps/:appId/pin', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const app = user.installedApps.find(a => a.appId === req.params.appId);
    if (app) {
      app.pinnedToTaskbar = !app.pinnedToTaskbar;
      await user.save();
    }
    res.json({ success: true, pinned: app?.pinnedToTaskbar });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle pin' });
  }
});

module.exports = router;
