const express = require('express');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const User = require('../models/User');
const { globalSearch } = require('../services/osSearch');
const { getStorageUsage, getUserHomeDir, initUserStorage } = require('../services/storage');
const { getContainerMetrics, getGuiApps, getSoberDiagnostics, getContainerInfo } = require('../services/container');
const { listInstalls } = require('../services/installManager');
const { listNotifications, listActivity, markNotificationRead, clearNotifications, setClipboard, getClipboard, addNotification, addActivity } = require('../services/osEvents');
const { buildFileIndex, readFileIndex } = require('../services/fileIndexer');
const { resolveLaunch } = require('../services/launchService');
const { getDoctorReport } = require('../services/debugDoctor');
const { getProxyRuntimeStatus } = require('../services/proxyTools');
const { getNodeStatus } = require('../services/nodeCapacity');

const router = express.Router();
router.use(authenticate);

router.get('/search', async (req, res) => {
  try {
    res.json(await globalSearch(req.user, req.query.q || ''));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Search failed' });
  }
});

router.post('/launch', async (req, res) => {
  try {
    const launch = await resolveLaunch(req.user, req.body || {});
    await addActivity(req.user._id.toString(), { category: 'launch', title: `Launch ${launch.title || launch.appType}`, data: launch });
    res.json({ launch });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Launch failed' });
  }
});

router.get('/profile', async (req, res) => {
  try {
    const usage = await getStorageUsage(req.user._id.toString());
    const user = await User.findById(req.user._id).select('-password');
    res.json({ profile: user.toSafeObject(), storage: usage });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load profile' });
  }
});

router.patch('/profile', async (req, res) => {
  try {
    const allowed = ['displayName', 'avatar', 'status', 'privacy'];
    const update = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) update[`preferences.profile.${key}`] = req.body[key];
    }
    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('-password');
    res.json({ profile: user.toSafeObject() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update profile' });
  }
});

router.get('/permissions', async (req, res) => {
  res.json({ permissions: req.user.appPermissions || [] });
});

router.get('/notifications', async (req, res) => {
  res.json({ notifications: await listNotifications(req.user._id.toString()) });
});

router.post('/notifications', async (req, res) => {
  res.status(201).json({ notification: await addNotification(req.user._id.toString(), req.body || {}) });
});

router.post('/notifications/:id/read', async (req, res) => {
  res.json({ notifications: await markNotificationRead(req.user._id.toString(), req.params.id) });
});

router.delete('/notifications', async (req, res) => {
  res.json({ notifications: await clearNotifications(req.user._id.toString()) });
});

router.get('/activity', async (req, res) => {
  res.json({ activity: await listActivity(req.user._id.toString()) });
});

router.get('/clipboard', async (req, res) => {
  res.json({ clipboard: await getClipboard(req.user._id.toString()) });
});

router.post('/clipboard', async (req, res) => {
  res.status(201).json({ item: await setClipboard(req.user._id.toString(), req.body || {}) });
});

router.get('/index', async (req, res) => {
  res.json({ index: await readFileIndex(req.user._id.toString()) });
});

router.post('/index/rebuild', async (req, res) => {
  const index = await buildFileIndex(req.user._id.toString());
  await addActivity(req.user._id.toString(), { category: 'files', title: 'File index rebuilt', body: `${index.count} items indexed` });
  res.json({ index });
});

router.get('/disk', async (req, res) => {
  const usage = await getStorageUsage(req.user._id.toString());
  const downloads = path.join(getUserHomeDir(req.user._id.toString()), 'Downloads');
  const trash = path.join(getUserHomeDir(req.user._id.toString()), '.Trash');
  const folderSize = async (dir) => {
    let total = 0;
    const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += await folderSize(full);
      else total += (await fs.promises.stat(full).catch(() => ({ size: 0 }))).size;
    }
    return total;
  };
  res.json({
    usage,
    cleanup: {
      downloads: await folderSize(downloads),
      trash: await folderSize(trash),
    },
    quota: req.user.storageQuota,
  });
});

router.post('/disk/cleanup', async (req, res) => {
  const target = req.body?.target;
  if (target === 'trash') await fs.promises.rm(path.join(getUserHomeDir(req.user._id.toString()), '.Trash'), { recursive: true, force: true });
  else if (target === 'downloads') await fs.promises.rm(path.join(getUserHomeDir(req.user._id.toString()), 'Downloads'), { recursive: true, force: true });
  else return res.status(400).json({ error: 'Unknown cleanup target' });
  await initUserStorage(req.user._id.toString());
  await addActivity(req.user._id.toString(), { category: 'disk', title: `Cleaned ${target}` });
  res.json({ success: true, disk: await getStorageUsage(req.user._id.toString()) });
});

router.get('/security', async (req, res) => {
  const [container, doctor, notifications] = await Promise.allSettled([
    getContainerInfo(req.user._id.toString()),
    getDoctorReport(req.user._id.toString()),
    listNotifications(req.user._id.toString()),
  ]);
  res.json({
    session: { user: req.user.username, role: req.user.role },
    permissions: req.user.appPermissions || [],
    browserRoute: process.env.BROWSER_PROXY || '',
    container: container.status === 'fulfilled' ? container.value : { status: 'unknown' },
    doctor: doctor.status === 'fulfilled' ? doctor.value : null,
    unreadNotifications: notifications.status === 'fulfilled' ? notifications.value.filter(n => !n.read).length : 0,
  });
});

router.get('/health-center', async (req, res) => {
  const userId = req.user._id.toString();
  const started = Date.now();
  const [storage, container, doctor, installs, notifications, activity, index] = await Promise.allSettled([
    getStorageUsage(userId),
    getContainerInfo(userId),
    getDoctorReport(userId),
    listInstalls(userId),
    listNotifications(userId),
    listActivity(userId),
    readFileIndex(userId),
  ]);

  const mem = process.memoryUsage();
  const installItems = installs.status === 'fulfilled' ? installs.value : [];
  const notificationItems = notifications.status === 'fulfilled' ? notifications.value : [];
  const storageValue = storage.status === 'fulfilled' ? storage.value : null;
  const quota = req.user.storageQuota || 1;
  const storageRatio = storageValue ? storageValue.total / quota : 0;
  const doctorChecks = doctor.status === 'fulfilled' ? doctor.value.checks || [] : [];
  const proxy = getProxyRuntimeStatus();

  const checks = [
    {
      id: 'api',
      label: 'CloudOS API',
      status: 'ok',
      detail: `Responded in ${Date.now() - started}ms`,
    },
    {
      id: 'database',
      label: 'MongoDB',
      status: mongoose.connection.readyState === 1 ? 'ok' : 'warning',
      detail: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown',
    },
    {
      id: 'storage',
      label: 'User Storage',
      status: storage.status === 'fulfilled' && storageRatio < 0.9 ? 'ok' : storageRatio >= 1 ? 'critical' : 'warning',
      detail: storageValue ? `${storageValue.files || 0} files, ${Math.round(storageRatio * 100)}% of quota` : 'Storage scan failed',
    },
    {
      id: 'workspace',
      label: 'Linux Workspace',
      status: container.status === 'fulfilled' && ['running', 'stopped'].includes(container.value.status) ? 'ok' : 'warning',
      detail: container.status === 'fulfilled' ? container.value.status || 'unknown' : 'Workspace status unavailable',
    },
    {
      id: 'proxy',
      label: 'Browser Proxy',
      status: proxy.enabled && proxy.failures <= Math.max(3, proxy.requests * 0.25) ? 'ok' : proxy.enabled ? 'warning' : 'critical',
      detail: proxy.enabled ? `${proxy.avgMs || 0}ms avg, ${proxy.cacheHits} cache hits` : 'Proxy disabled',
    },
    {
      id: 'installs',
      label: 'Install Queue',
      status: installItems.some((job) => job.status === 'failed') ? 'warning' : 'ok',
      detail: `${installItems.filter((job) => ['queued', 'running'].includes(job.status)).length} active, ${installItems.filter((job) => job.status === 'failed').length} failed`,
    },
    ...doctorChecks.map((check) => ({
      id: `doctor-${check.id}`,
      label: check.label,
      status: check.ok ? 'ok' : 'warning',
      detail: check.detail,
      fix: check.fix,
    })),
  ];

  const counts = checks.reduce((acc, check) => {
    acc[check.status] = (acc[check.status] || 0) + 1;
    return acc;
  }, {});
  const overall = counts.critical ? 'critical' : counts.warning ? 'warning' : 'ok';

  res.json({
    overall,
    checkedAt: new Date().toISOString(),
    checks,
    system: {
      uptime: process.uptime(),
      latencyMode: process.env.LATENCY_MODE || 'balanced',
      memory: { rss: mem.rss, heapUsed: mem.heapUsed, heapTotal: mem.heapTotal },
      node: getNodeStatus(),
      database: { readyState: mongoose.connection.readyState },
    },
    storage: storageValue ? { usage: storageValue, quota, ratio: storageRatio } : null,
    workspace: container.status === 'fulfilled' ? container.value : { status: 'unknown' },
    proxy,
    installs: {
      active: installItems.filter((job) => ['queued', 'running'].includes(job.status)),
      failed: installItems.filter((job) => job.status === 'failed').slice(0, 6),
      recent: installItems.slice(0, 6),
    },
    notifications: {
      unread: notificationItems.filter((item) => !item.read).length,
      recent: notificationItems.slice(0, 5),
    },
    activity: activity.status === 'fulfilled' ? activity.value.slice(0, 8) : [],
    index: index.status === 'fulfilled' ? index.value : null,
  });
});

router.post('/permissions/grant', async (req, res) => {
  try {
    const { appId, permissions = [] } = req.body || {};
    if (!appId || !Array.isArray(permissions)) return res.status(400).json({ error: 'appId and permissions are required' });
    const user = await User.findById(req.user._id);
    const existing = user.appPermissions.find((item) => item.appId === appId);
    if (existing) {
      existing.permissions = Array.from(new Set([...existing.permissions, ...permissions]));
      existing.grantedAt = new Date();
    } else {
      user.appPermissions.push({ appId, permissions });
    }
    await user.save();
    res.json({ permissions: user.appPermissions });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to grant permissions' });
  }
});

router.delete('/permissions/:appId', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    user.appPermissions = user.appPermissions.filter((item) => item.appId !== req.params.appId);
    await user.save();
    res.json({ permissions: user.appPermissions });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to revoke permissions' });
  }
});

router.patch('/settings', async (req, res) => {
  try {
    const allowed = ['displayResolution', 'defaultApps', 'developerMode', 'startupApps', 'firstRunComplete'];
    const update = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) update[`preferences.${key}`] = req.body[key];
    }
    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('-password');
    res.json({ user: user.toSafeObject() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update settings' });
  }
});

router.get('/processes', async (req, res) => {
  const userId = req.user._id.toString();
  const [container, guiApps, installs] = await Promise.allSettled([
    getContainerMetrics(userId),
    getGuiApps(userId),
    listInstalls(userId),
  ]);
  res.json({
    container: container.status === 'fulfilled' ? container.value : { status: 'stopped' },
    linuxApps: guiApps.status === 'fulfilled' ? guiApps.value : [],
    installs: installs.status === 'fulfilled' ? installs.value.filter((job) => ['queued', 'running'].includes(job.status)) : [],
  });
});

router.get('/admin-ops', async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin required' });
  const [users, installs, sober] = await Promise.allSettled([
    User.find().select('username isActive lastLogin storageUsed storageQuota'),
    Promise.all((await User.find().select('_id')).map((user) => listInstalls(user._id.toString()).catch(() => []))),
    getSoberDiagnostics(req.user._id.toString()).catch((err) => ({ ready: false, error: err.message })),
  ]);
  const flatInstalls = installs.status === 'fulfilled' ? installs.value.flat() : [];
  res.json({
    activeUsers: users.status === 'fulfilled' ? users.value.filter((user) => user.isActive).length : 0,
    failedInstalls: flatInstalls.filter((job) => job.status === 'failed').length,
    runningInstalls: flatInstalls.filter((job) => ['queued', 'running'].includes(job.status)).length,
    sober: sober.status === 'fulfilled' ? sober.value : null,
    users: users.status === 'fulfilled' ? users.value : [],
  });
});

router.get('/backup', async (req, res) => {
  try {
    await initUserStorage(req.user._id.toString());
    const root = getUserHomeDir(req.user._id.toString());
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="cloudos-backup-manifest.json"');
    const files = [];
    const walk = async (dir, rel = '/') => {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (entry.name === '.cloudos') continue;
        const full = path.join(dir, entry.name);
        const child = path.posix.join(rel, entry.name);
        const stat = await fs.promises.stat(full).catch(() => null);
        files.push({ path: child, type: entry.isDirectory() ? 'directory' : 'file', size: stat?.size || 0 });
        if (entry.isDirectory()) await walk(full, child);
      }
    };
    await walk(root);
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), user: req.user.username, files }, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Backup failed' });
  }
});

module.exports = router;
