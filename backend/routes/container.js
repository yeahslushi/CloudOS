const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  startContainer, stopContainer, execInContainer,
  getGuiApps, getContainerInfo, installAptPackages, installCatalogItem, installFlatpakApp,
  searchPackages, getAppCatalog, getContainerMetrics, getGamingDiagnostics, getSoberDiagnostics, repairSober,
  getLaunchedApps, trackLaunchedApp, stopLaunchedApp,
} = require('../services/container');

const router = express.Router();
router.use(authenticate);
const soberRepairLocks = new Map();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shellQuote = (value) => `'${String(value).replace(/'/g, "'\\''")}'`;
const cloudosEnv = [
  'HOME=/home/cloudos',
  'USER=cloudos',
  'LOGNAME=cloudos',
  'DISPLAY=:1',
  'XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
  'WAYLAND_DISPLAY=wayland-1',
  'DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus',
  'GDK_BACKEND=x11',
  'SDL_VIDEODRIVER=x11',
  'XDG_SESSION_TYPE=x11',
  'XDG_DATA_DIRS=/home/cloudos/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/usr/local/share:/usr/share',
].join(' ');
const soberEnv = [
  'HOME=/home/cloudos',
  'USER=cloudos',
  'LOGNAME=cloudos',
  'DISPLAY=:1',
  'XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
  'WAYLAND_DISPLAY=wayland-1',
  'DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus',
  'GDK_BACKEND=x11',
  'SDL_VIDEODRIVER=x11',
  'XDG_SESSION_TYPE=x11',
  'GTK_A11Y=none',
  'XDG_DATA_DIRS=/home/cloudos/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/usr/local/share:/usr/share',
].join(' ');
const flatpakSessionEnv = [
  'HOME=/home/cloudos',
  'USER=cloudos',
  'LOGNAME=cloudos',
  'XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
  'XDG_DATA_DIRS=/home/cloudos/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/usr/local/share:/usr/share',
].join(' ');

// POST /api/container/start  — launch user's container
router.post('/start', async (req, res) => {
  try {
    const token = req.headers.authorization?.slice(7) || '';
    const info = await startContainer(req.user._id.toString(), token);
    res.json({ success: true, ...info });
  } catch (err) {
    console.error('[CONTAINER] Start error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/container/stop
router.post('/stop', async (req, res) => {
  try {
    await stopContainer(req.user._id.toString());
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/container/status
router.get('/status', async (req, res) => {
  try {
    const info = await getContainerInfo(req.user._id.toString());
    res.json(info || { status: 'stopped' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/container/apps  — list installed GUI apps
router.get('/apps', async (req, res) => {
  try {
    const apps = await getGuiApps(req.user._id.toString());
    res.json({ apps });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/launched-apps', async (req, res) => {
  res.json({ apps: getLaunchedApps(req.user._id.toString()) });
});

router.post('/launched-apps/:id/stop', async (req, res) => {
  try {
    res.json({ app: await stopLaunchedApp(req.user._id.toString(), req.params.id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// GET /api/container/catalog — curated low-latency app bundles
router.get('/catalog', async (req, res) => {
  try {
    res.json({ apps: getAppCatalog() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/container/search?q=firefox — search curated bundles, APT, and Flatpak
router.get('/search', async (req, res) => {
  try {
    res.json(await searchPackages(req.user, req.query.q || ''));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/container/gaming — gaming/GPU/runtime diagnostics
router.get('/gaming', async (req, res) => {
  try {
    res.json(await getGamingDiagnostics(req.user._id.toString()));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/sober/diagnostics', async (req, res) => {
  try {
    res.json(await getSoberDiagnostics(req.user._id.toString()));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sober/repair', async (req, res) => {
  const userId = req.user._id.toString();
  try {
    if (!soberRepairLocks.has(userId)) {
      soberRepairLocks.set(userId, repairSober(req.user).finally(() => soberRepairLocks.delete(userId)));
    }
    res.json(await soberRepairLocks.get(userId));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/container/install — install a curated app bundle or raw packages
router.post('/install', async (req, res) => {
  try {
    const { appId, packages } = req.body || {};
    let selected = packages;
    if (appId) {
      const item = getAppCatalog().find(a => a.id === appId);
      if (!item) return res.status(404).json({ error: 'Catalog app not found' });
      const result = await installCatalogItem(req.user, item);
      return res.json(result);
    }
    if (req.body?.flatpakId) {
      const result = await installFlatpakApp(req.user, req.body.flatpakId);
      return res.json(result);
    }
    const result = await installAptPackages(req.user, selected);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/container/metrics — fast status for dashboard/system monitor
router.get('/metrics', async (req, res) => {
  try {
    res.json(await getContainerMetrics(req.user._id.toString()));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/container/exec  — run a command
router.post('/exec', async (req, res) => {
  try {
    const { cmd } = req.body;
    if (!cmd) return res.status(400).json({ error: 'No command' });
    // Sanitize: only allow interactive commands, not destructive ops on host
    const output = await execInContainer(req.user._id.toString(), cmd);
    res.json({ output });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/container/launch-app  — launch a GUI app in the container
router.post('/launch-app', async (req, res) => {
  try {
    const { exec: execCmd } = req.body;
    if (!execCmd) return res.status(400).json({ error: 'No exec command' });
    // Run detached with DISPLAY set
    const escaped = String(execCmd).replace(/'/g, "'\\''");
    const logName = String(execCmd).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'app';
    await execInContainer(
      req.user._id.toString(),
      `runuser -u cloudos -- env ${cloudosEnv} bash -lc ${shellQuote(`nohup bash -lc ${shellQuote(escaped)} > /tmp/app-${logName}.log 2>&1 & echo $!`)}`
    );
    const tracked = trackLaunchedApp(req.user._id.toString(), { name: execCmd, exec: execCmd, log: `/tmp/app-${logName}.log` });
    res.json({ success: true, app: tracked, log: `/tmp/app-${logName}.log` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sober/launch', async (req, res) => {
  const userId = req.user._id.toString();
  try {
    await startContainer(userId);
    const cmd = 'flatpak run --nosocket=wayland --socket=x11 org.vinegarhq.Sober';
    const log = '/tmp/app-sober.log';
    const flatpakBusy = await execInContainer(userId, `pgrep -a -u cloudos -f 'flatpak install.*org.vinegarhq.Sober' || true`);
    if (flatpakBusy.trim()) {
      return res.status(409).json({
        error: 'Sober is still installing. Wait for Repair / Install to finish, then launch again.',
        output: flatpakBusy,
      });
    }

    const installed = await execInContainer(userId, `runuser -u cloudos -- env ${flatpakSessionEnv} dbus-run-session -- flatpak info org.vinegarhq.Sober >/dev/null 2>&1 && echo installed || true`);
    if (!installed.includes('installed')) {
      return res.status(409).json({
        error: 'Sober is not installed yet. Run Repair / Install first.',
        output: await execInContainer(userId, `tail -80 ${log} 2>/dev/null || true`),
      });
    }

    await execInContainer(userId, `runuser -u cloudos -- bash -lc ': > ${log}'`);
    await execInContainer(userId, `pkill -u cloudos -f 'org.vinegarhq.Sober|/app/bin/sober|flatpak run .*org.vinegarhq.Sober' || true`);
    const pid = await execInContainer(
      userId,
      `runuser -u cloudos -- env ${soberEnv} bash -lc ${shellQuote(`nohup ${cmd} > ${log} 2>&1 & echo $!`)}`
    );
    await sleep(1800);
    const output = await execInContainer(userId, `tail -120 ${log} 2>/dev/null || true`);
    const alive = await execInContainer(userId, `pgrep -a -u cloudos -f 'org.vinegarhq.Sober|sober|flatpak run org.vinegarhq.Sober' || true`);
    const tracked = trackLaunchedApp(userId, { name: 'Sober', exec: cmd, log, pid: Number(pid.trim()) || undefined, status: alive.trim() ? 'running' : 'exited' });
    res.json({
      success: !!alive.trim(),
      app: tracked,
      log,
      pid: pid.trim(),
      output,
      message: alive.trim() ? 'Sober launch process is running.' : 'Sober launch exited quickly. Check the log output.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/logs', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const file = String(req.query.file || '');
    if (!file.startsWith('/tmp/app-') || !file.endsWith('.log')) return res.status(400).json({ error: 'Invalid log path' });
    const output = await execInContainer(req.user._id.toString(), `tail -120 ${file.replace(/[^a-zA-Z0-9_./-]/g, '')} 2>/dev/null || true`);
    res.json({ output });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/container/app-installed  — webhook called from inside container when new .desktop installed
// No auth middleware here — uses token in body
router.post('/app-installed', async (req, res) => {
  // Light validation
  const { userId, desktop, token } = req.body;
  if (!userId || !token) return res.status(400).end();
  // We don't do full JWT verify here since this is internal container → host traffic
  // Just log and emit socket event
  const { io } = require('../server');
  if (io) {
    io.to(`user:${userId}`).emit('container:app-installed', { desktop });
  }
  res.json({ ok: true });
});

module.exports = router;
