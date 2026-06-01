const express = require('express');
const fs = require('fs');
const path = require('path');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const packageDirName = (packageName) => {
  if (packageName.startsWith('@')) {
    const [scope, name] = packageName.split('/');
    return path.join(scope, name);
  }
  return packageName;
};

const findPackageDir = (packageName) => {
  const relative = packageDirName(packageName);
  const candidates = [
    path.join(process.cwd(), 'node_modules', relative),
    path.join(__dirname, '..', '..', 'node_modules', relative),
    path.join(__dirname, '..', '..', 'frontend', 'node_modules', relative),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
  }

  return '';
};

const resolvePackage = (packageName) => {
  try {
    const dir = findPackageDir(packageName);
    if (!dir) throw new Error(`${packageName} was not found in node_modules`);
    const packageJson = path.join(dir, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(packageJson, 'utf8'));
    return {
      ok: true,
      version: pkg.version || '',
      dir,
    };
  } catch (err) {
    return {
      ok: false,
      version: '',
      dir: '',
      error: err.message,
    };
  }
};

const scramjet = resolvePackage('@mercuryworkshop/scramjet');
const ultraviolet = resolvePackage('@titaniumnetwork-dev/ultraviolet');
const scramjetDist = scramjet.ok ? path.join(scramjet.dir, 'dist') : '';
const ultravioletDist = ultraviolet.ok ? path.join(ultraviolet.dir, 'dist') : '';
const hasAsset = (dir, asset) => Boolean(dir && fs.existsSync(path.join(dir, asset)));

const mountProxyEngineAssets = (app) => {
  if (scramjet.ok) {
    app.use('/scram', express.static(scramjetDist, {
      fallthrough: false,
      maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
      setHeaders: (res) => {
        res.setHeader('Service-Worker-Allowed', '/');
      },
    }));
  } else {
    app.use('/scram', (req, res) => res.status(404).type('text/plain').send('Scramjet package is not installed'));
  }

  if (ultraviolet.ok) {
    app.use('/uv', express.static(ultravioletDist, {
      fallthrough: false,
      maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
      setHeaders: (res) => {
        res.setHeader('Service-Worker-Allowed', '/');
      },
    }));
  } else {
    app.use('/uv', (req, res) => res.status(404).type('text/plain').send('Ultraviolet package is not installed'));
  }
};

router.get('/engines', authenticate, (req, res) => {
  res.json({
    engines: [
      {
        id: 'oxide',
        label: 'Oxide Bridge',
        available: true,
        mode: 'html-bridge',
        description: 'Authenticated server-side HTML bridge used as the reliable built-in proxy renderer.',
      },
      {
        id: 'scramjet',
        label: 'Scramjet',
        available: scramjet.ok,
        version: scramjet.version,
        mode: scramjet.ok ? 'assets-ready' : 'missing-package',
        assets: scramjet.ok ? ['/scram/scramjet.all.js', '/scram/scramjet.wasm.wasm'] : [],
        checks: {
          bundle: hasAsset(scramjetDist, 'scramjet.all.js'),
          wasm: hasAsset(scramjetDist, 'scramjet.wasm.wasm'),
        },
        description: 'Scramjet client assets are mounted. Active browsing still renders through server-side Chromium until a Scramjet transport profile is enabled.',
      },
      {
        id: 'ultraviolet',
        label: 'Ultraviolet',
        available: ultraviolet.ok,
        version: ultraviolet.version,
        mode: ultraviolet.ok ? 'assets-ready' : 'missing-package',
        assets: ultraviolet.ok ? ['/uv/uv.bundle.js', '/uv/uv.config.js', '/uv/uv.sw.js'] : [],
        checks: {
          bundle: hasAsset(ultravioletDist, 'uv.bundle.js'),
          config: hasAsset(ultravioletDist, 'uv.config.js'),
          serviceWorker: hasAsset(ultravioletDist, 'uv.sw.js'),
        },
        description: 'Ultraviolet client and service worker assets are mounted for compatibility checks.',
      },
    ],
  });
});

module.exports = {
  router,
  mountProxyEngineAssets,
};
