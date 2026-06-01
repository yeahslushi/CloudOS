const path = require('path');
const fs = require('fs').promises;
const { randomUUID } = require('crypto');
const User = require('../models/User');
const { getUserCloudOSDir, initUserStorage } = require('./storage');
const { findCatalogApp } = require('./appCatalog');
const container = require('./container');

const jobs = new Map();
const VALID_PROVIDERS = new Set(['builtin', 'container-catalog', 'flatpak']);

const emitInstallEvent = (userId, record) => {
  try {
    const { io } = require('../server');
    if (io) {
      io.to(`user:${userId}`).emit('install:progress', {
        job: record,
      });
    }
  } catch {}
};

const notifyInstall = async (userId, record) => {
  try {
    const { addNotification } = require('./osEvents');
    await addNotification(userId, {
      icon: record.status === 'failed' ? '⚠️' : '📦',
      title: record.status === 'failed' ? 'Install failed' : 'Install complete',
      body: `${record.app?.name || record.appId}: ${record.status}`,
      appId: 'appstore',
      data: { appId: record.appId, jobId: record.jobId },
    });
  } catch {}
};

const getInstallDir = async (userId) => {
  await initUserStorage(userId);
  const dir = path.join(getUserCloudOSDir(userId), 'installs');
  await fs.mkdir(dir, { recursive: true });
  return dir;
};

const getLogPath = async (userId, appId) => {
  const dir = await getInstallDir(userId);
  const safeName = String(appId).toLowerCase().replace(/[^a-z0-9_.:-]+/g, '-');
  return path.join(dir, `${safeName}.json`);
};

const readInstallRecord = async (userId, appId) => {
  try {
    return JSON.parse(await fs.readFile(await getLogPath(userId, appId), 'utf8'));
  } catch {
    return null;
  }
};

const writeInstallRecord = async (userId, appId, record) => {
  await fs.writeFile(await getLogPath(userId, appId), JSON.stringify(record, null, 2), 'utf8');
};

const appendLog = async (userId, appId, message, level = 'info') => {
  const record = await readInstallRecord(userId, appId) || {
    appId,
    status: 'queued',
    progress: 0,
    logs: [],
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
  record.logs.push({ at: new Date().toISOString(), level, message });
  record.updatedAt = new Date().toISOString();
  await writeInstallRecord(userId, appId, record);
  emitInstallEvent(userId, record);
  return record;
};

const setRecordStatus = async (userId, appId, patch) => {
  const record = await readInstallRecord(userId, appId) || {
    appId,
    logs: [],
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
  Object.assign(record, patch, { updatedAt: new Date().toISOString() });
  await writeInstallRecord(userId, appId, record);
  emitInstallEvent(userId, record);
  return record;
};

const ensureBuiltinInstall = async (user, app) => {
  const dbUser = await User.findById(user._id);
  const exists = dbUser.installedApps.some((installed) => installed.appId === app.appId);
  if (!exists) {
    dbUser.installedApps.push({
      appId: app.appId,
      name: app.name,
      icon: app.icon,
      type: 'builtin',
      pinnedToTaskbar: ['browser', 'files', 'appstore', 'chirp'].includes(app.appId),
    });
    await dbUser.save();
  }
};

const withTimeout = (promise, timeoutMs, label) => Promise.race([
  promise,
  new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
  }),
]);

const validateInstall = (app) => {
  if (!app) throw new Error('Unknown app');
  if (!VALID_PROVIDERS.has(app.installProvider)) {
    throw new Error(`Install provider is not allowed: ${app.installProvider || 'missing'}`);
  }
  if (app.installProvider === 'flatpak' && !/^[a-zA-Z0-9_.-]+$/.test(app.flatpakId || '')) {
    throw new Error('Flatpak ID failed validation');
  }
};

const runInstall = async (user, app, jobId) => {
  const userId = user._id.toString();
  const timeoutMs = Number(process.env.INSTALL_TIMEOUT_MS || 10 * 60 * 1000);
  const job = jobs.get(jobId);

  try {
    await setRecordStatus(userId, app.appId, {
      jobId,
      status: 'running',
      progress: 15,
      attempts: (await readInstallRecord(userId, app.appId))?.attempts + 1 || 1,
      app,
    });
    await appendLog(userId, app.appId, `Validated ${app.name} using ${app.installProvider} provider.`);

    if (app.installProvider === 'builtin') {
      await setRecordStatus(userId, app.appId, { progress: 55 });
      await ensureBuiltinInstall(user, app);
      await appendLog(userId, app.appId, 'Built-in app linked to this CloudOS account.');
    } else if (app.installProvider === 'container-catalog') {
      const item = container.getAppCatalog().find((candidate) => candidate.id === app.id || candidate.name === app.name);
      if (!item) throw new Error('Linux catalog item is not available on this backend');
      await setRecordStatus(userId, app.appId, { progress: 35 });
      await appendLog(userId, app.appId, 'Starting validated Linux catalog install.');
      await withTimeout(container.installCatalogItem(user, item), timeoutMs, app.name);
      await setRecordStatus(userId, app.appId, { progress: 85 });
      await appendLog(userId, app.appId, 'Linux catalog install completed.');
    } else if (app.installProvider === 'flatpak') {
      await setRecordStatus(userId, app.appId, { progress: 35 });
      await appendLog(userId, app.appId, `Ensuring Flatpak remote and installing ${app.flatpakId}.`);
      await withTimeout(container.installFlatpakApp(user, app.flatpakId), timeoutMs, app.name);
      await setRecordStatus(userId, app.appId, { progress: 85 });
      await appendLog(userId, app.appId, 'Flatpak install completed.');
    }

    const done = await setRecordStatus(userId, app.appId, {
      jobId,
      status: 'installed',
      progress: 100,
      finishedAt: new Date().toISOString(),
      error: null,
    });
    if (job) Object.assign(job, done);
    await notifyInstall(userId, done);
    return done;
  } catch (err) {
    await appendLog(userId, app.appId, err.message, 'error');
    const failed = await setRecordStatus(userId, app.appId, {
      jobId,
      status: 'failed',
      progress: 100,
      error: {
        code: 'INSTALL_FAILED',
        message: err.message,
      },
      finishedAt: new Date().toISOString(),
    });
    if (job) Object.assign(job, failed);
    await notifyInstall(userId, failed);
    return failed;
  }
};

const queueInstall = async (user, appId) => {
  const app = findCatalogApp(appId);
  validateInstall(app);
  const userId = user._id.toString();
  const jobId = randomUUID();
  const record = await setRecordStatus(userId, app.appId, {
    jobId,
    appId: app.appId,
    status: 'queued',
    progress: 0,
    app,
    logs: [],
    error: null,
    createdAt: new Date().toISOString(),
  });
  jobs.set(jobId, record);
  emitInstallEvent(userId, record);
  runInstall(user, app, jobId).catch(() => {});
  return record;
};

const getInstallStatus = async (userId, appIdOrJobId) => {
  const inMemory = jobs.get(appIdOrJobId);
  if (inMemory) return inMemory;
  return readInstallRecord(userId, appIdOrJobId);
};

const listInstalls = async (userId) => {
  const dir = await getInstallDir(userId);
  const files = await fs.readdir(dir).catch(() => []);
  const records = await Promise.all(files
    .filter((file) => file.endsWith('.json'))
    .map((file) => fs.readFile(path.join(dir, file), 'utf8').then(JSON.parse).catch(() => null)));
  return records.filter(Boolean).sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
};

module.exports = {
  queueInstall,
  getInstallStatus,
  listInstalls,
  validateInstall,
};
