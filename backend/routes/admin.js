const express = require('express');
const User = require('../models/User');
const App = require('../models/App');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');
const {
  startContainer,
  stopContainer,
  removeContainer,
  resetUserWorkspace,
  listWorkspaceContainers,
  getWorkspaceImageStatus,
  rebuildWorkspaceImage,
  getContainerInfo,
} = require('../services/container');

const router = express.Router();
router.use(authenticate, requireAdmin);

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list users' });
  }
});

// PATCH /api/admin/users/:id
router.patch('/users/:id', async (req, res) => {
  try {
    const { role, isActive } = req.body;
    const update = {};
    if (role) update.role = role;
    if (typeof isActive === 'boolean') update.isActive = isActive;

    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true }).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ error: 'Cannot delete yourself' });
    }
    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

// POST /api/admin/apps - publish a new custom app
router.post('/apps', async (req, res) => {
  try {
    const { name, description, icon, type, url, jsCode, category } = req.body;
    const appId = uuidv4();

    const app = await App.create({
      appId,
      name,
      description,
      icon: icon || '📦',
      type,
      url,
      jsCode,
      category: category || 'utilities',
      createdBy: req.user._id,
    });

    res.status(201).json({ app });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create app' });
  }
});

// DELETE /api/admin/apps/:appId
router.delete('/apps/:appId', async (req, res) => {
  try {
    const app = await App.findOne({ appId: req.params.appId });
    if (!app) return res.status(404).json({ error: 'App not found' });
    if (app.isSystem) return res.status(400).json({ error: 'Cannot delete system apps' });
    await app.deleteOne();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete app' });
  }
});

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const [userCount, appCount] = await Promise.all([
      User.countDocuments(),
      App.countDocuments(),
    ]);
    res.json({ userCount, appCount });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// GET /api/admin/containers - admin workspace control center
router.get('/containers', async (req, res) => {
  try {
    const [users, containers, image] = await Promise.all([
      User.find().select('username email role isActive createdAt lastLogin').sort({ createdAt: -1 }),
      listWorkspaceContainers(),
      getWorkspaceImageStatus(),
    ]);
    const byUserId = new Map(containers.map(container => [container.userId, container]));
    res.json({
      image,
      users: users.map(user => ({
        ...user.toObject(),
        workspace: byUserId.get(user._id.toString()) || { userId: user._id.toString(), status: 'not created' },
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list containers' });
  }
});

router.post('/containers/:userId/:action', async (req, res) => {
  try {
    const target = await User.findById(req.params.userId).select('-password');
    if (!target) return res.status(404).json({ error: 'User not found' });

    let result;
    if (req.params.action === 'start') result = await startContainer(target._id.toString());
    else if (req.params.action === 'stop') { await stopContainer(target._id.toString()); result = await getContainerInfo(target._id.toString()); }
    else if (req.params.action === 'remove') { await removeContainer(target._id.toString()); result = await getContainerInfo(target._id.toString()); }
    else if (req.params.action === 'reset-home') result = await resetUserWorkspace(target._id.toString());
    else return res.status(400).json({ error: 'Unknown container action' });

    res.json({ success: true, user: target, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/workspace-image/rebuild', async (req, res) => {
  try {
    res.json({ success: true, image: await rebuildWorkspaceImage() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
