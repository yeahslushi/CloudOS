const path = require('path');
const fs = require('fs').promises;
const { randomUUID, createHash } = require('crypto');
const { safeJoin, initUserStorage } = require('./storage');

const CLOUD_PACKAGE_VERSION = '1.0';
const SUPPORTED_IMPORTS = new Set(['exe', 'deb', 'appimage', 'sh', 'flatpakref', 'desktop', 'oxe']);

const slugify = (value) => String(value || 'app')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 48) || 'app';

const readHash = async (filePath) => {
  const buf = await fs.readFile(filePath);
  return createHash('sha256').update(buf).digest('hex');
};

const inferPackage = (sourcePath, stat) => {
  const name = path.basename(sourcePath);
  const ext = path.extname(name).slice(1).toLowerCase();
  const baseName = path.basename(name, path.extname(name));
  if (!SUPPORTED_IMPORTS.has(ext)) {
    throw new Error(`.${ext || 'file'} cannot be converted to .cld yet`);
  }

  const common = {
    type: 'cloudos-package',
    formatVersion: CLOUD_PACKAGE_VERSION,
    id: `cld.${slugify(baseName)}.${randomUUID().slice(0, 8)}`,
    name: baseName.replace(/[-_]+/g, ' '),
    icon: ext === 'deb' ? '📦' : ext === 'exe' ? '🧩' : '💠',
    version: '1.0.0',
    createdAt: new Date().toISOString(),
    source: {
      originalName: name,
      extension: ext,
      size: stat.size,
    },
    permissions: ['files'],
    display: {
      mode: 'desktop-window',
      requiresGui: ['exe', 'appimage', 'flatpakref', 'desktop'].includes(ext),
    },
  };

  if (ext === 'deb') {
    return {
      ...common,
      installProvider: 'deb-review',
      permissions: ['files', 'linux-session', 'package-install'],
      install: {
        strategy: 'manual-review',
        notes: 'Debian packages are imported as CloudOS packages but require admin review before installation.',
      },
    };
  }

  if (ext === 'exe') {
    return {
      ...common,
      installProvider: 'windows-compat',
      permissions: ['files', 'linux-session'],
      install: {
        strategy: 'compatibility-required',
        notes: 'Windows executables are wrapped as CloudOS package descriptors. Running requires a configured compatibility provider such as Wine inside the Linux workspace.',
      },
    };
  }

  if (ext === 'flatpakref') {
    return {
      ...common,
      installProvider: 'flatpakref-review',
      permissions: ['network', 'linux-session', 'package-install'],
      install: {
        strategy: 'flatpakref-review',
        notes: 'Flatpak references must be validated before installation.',
      },
    };
  }

  return {
    ...common,
    installProvider: 'local-launcher',
    install: {
      strategy: 'local-file',
      notes: 'CloudOS can keep this as a launcher/package descriptor in Applications.',
    },
  };
};

const convertToCloudPackage = async (userId, sourceUserPath) => {
  await initUserStorage(userId);
  const sourceFullPath = await safeJoin(userId, sourceUserPath);
  const stat = await fs.stat(sourceFullPath);
  if (stat.isDirectory()) throw new Error('Folders cannot be converted to .cld packages');
  if (stat.size > Number(process.env.CLD_MAX_IMPORT_BYTES || 1024 * 1024 * 1024)) {
    throw new Error('Source file is too large for CloudOS package import');
  }

  const manifest = inferPackage(sourceFullPath, stat);
  manifest.source.sha256 = await readHash(sourceFullPath);
  manifest.source.path = sourceUserPath;

  const outName = `${slugify(manifest.name)}.cld`;
  const outUserPath = `/Applications/${outName}`;
  const outFullPath = await safeJoin(userId, outUserPath);
  await fs.mkdir(path.dirname(outFullPath), { recursive: true });
  await fs.writeFile(outFullPath, JSON.stringify(manifest, null, 2), 'utf8');

  return { package: manifest, path: outUserPath };
};

const readCloudPackage = async (userId, packageUserPath) => {
  const fullPath = await safeJoin(userId, packageUserPath);
  const parsed = JSON.parse(await fs.readFile(fullPath, 'utf8'));
  if (parsed.type !== 'cloudos-package') throw new Error('Not a CloudOS .cld package');
  return parsed;
};

const installCloudPackage = async (user, packageUserPath) => {
  const User = require('../models/User');
  const userId = user._id.toString();
  const manifest = await readCloudPackage(userId, packageUserPath);
  const appId = manifest.id;
  const dbUser = await User.findById(user._id);
  const exists = dbUser.installedApps.some((app) => app.appId === appId);
  if (!exists) {
    dbUser.installedApps.push({
      appId,
      name: manifest.name,
      icon: manifest.icon || '☁️',
      type: 'builtin',
      url: '',
      pinnedToTaskbar: false,
    });
    await dbUser.save();
  }

  const launcherPath = `/Applications/${slugify(manifest.name)}.oxe`;
  const launcherFullPath = await safeJoin(userId, launcherPath);
  await fs.mkdir(path.dirname(launcherFullPath), { recursive: true });
  await fs.writeFile(launcherFullPath, JSON.stringify({
    type: 'oxide-executable',
    name: manifest.name,
    icon: manifest.icon || '☁️',
    appId: 'package-installer',
    version: manifest.version || '1.0.0',
    publisher: 'CloudOS Package Installer',
    props: { packagePath: packageUserPath },
  }, null, 2));

  return {
    success: true,
    package: manifest,
    launcherPath,
    warnings: [
      manifest.installProvider === 'windows-compat' ? 'Windows compatibility provider is required before this package can run.' : '',
      manifest.installProvider === 'deb-review' ? 'Debian package execution requires admin review/provider support.' : '',
    ].filter(Boolean),
  };
};

module.exports = {
  CLOUD_PACKAGE_VERSION,
  convertToCloudPackage,
  readCloudPackage,
  installCloudPackage,
};
