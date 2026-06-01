const path = require('path');
const fs = require('fs').promises;

const BASE_DIR = path.resolve(process.env.USER_DATA_DIR || path.join(__dirname, '../../data/users'));
const HOME_DIR_NAME = 'home';
const CLOUDOS_DIR_NAME = '.cloudos';

const getUserBaseDir = (userId) => path.join(BASE_DIR, userId);
const getUserHomeDir = (userId) => path.join(getUserBaseDir(userId), HOME_DIR_NAME);
const getUserCloudOSDir = (userId) => path.join(getUserHomeDir(userId), CLOUDOS_DIR_NAME);
const getUserBrowserDir = (userId) => path.join(getUserCloudOSDir(userId), 'browser');
const getUserBrowserProfileDir = (userId) => path.join(getUserCloudOSDir(userId), 'chromium-profile');

const normalizeUserSubPath = (subPath = '/') => {
  const raw = String(subPath || '/').replace(/\\/g, '/');
  const parts = raw.split('/').filter(Boolean);
  if (parts.some((part) => part === '..')) {
    throw new Error('Path traversal detected');
  }
  const normalized = path.posix.normalize(`/${raw}`).replace(/^\/+/, '');
  return normalized;
};

const getUserDir = async (userId, subPath = '/') => {
  const relative = normalizeUserSubPath(subPath);
  const fullPath = path.join(getUserHomeDir(userId), relative);
  await fs.mkdir(fullPath, { recursive: true });
  return fullPath;
};

const safeJoin = async (userId, subPath = '/') => {
  const relative = normalizeUserSubPath(subPath);
  const userBase = getUserHomeDir(userId);
  const fullPath = path.join(userBase, relative);

  const relativeToBase = path.relative(userBase, fullPath);
  if (relativeToBase.startsWith('..') || path.isAbsolute(relativeToBase)) {
    throw new Error('Path traversal detected');
  }

  return fullPath;
};

const getUserDataDir = (userId) => getUserBaseDir(userId);

const ensureJsonFile = async (filePath, defaultValue) => {
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, JSON.stringify(defaultValue, null, 2), 'utf8');
  }
};

const getStorageUsage = async (userId) => {
  const root = getUserHomeDir(userId);
  const walk = async (dir) => {
    let total = 0;
    let files = 0;
    let directories = 0;
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        directories += 1;
        const child = await walk(full);
        total += child.total;
        files += child.files;
        directories += child.directories;
      } else {
        const stat = await fs.stat(full).catch(() => null);
        if (stat) {
          total += stat.size;
          files += 1;
        }
      }
    }
    return { total, files, directories };
  };
  return walk(root);
};

const initUserStorage = async (userId) => {
  const dirs = [
    getUserBaseDir(userId),
    getUserHomeDir(userId),
    path.join(getUserHomeDir(userId), 'Desktop'),
    path.join(getUserHomeDir(userId), 'Documents'),
    path.join(getUserHomeDir(userId), 'Downloads'),
    path.join(getUserHomeDir(userId), 'Pictures'),
    path.join(getUserHomeDir(userId), 'Music'),
    path.join(getUserHomeDir(userId), 'Videos'),
    path.join(getUserHomeDir(userId), 'Applications'),
    path.join(getUserHomeDir(userId), 'Programs'),
    path.join(getUserHomeDir(userId), 'Program Files'),
    path.join(getUserHomeDir(userId), 'System'),
    path.join(getUserHomeDir(userId), '.Trash'),
    getUserCloudOSDir(userId),
    getUserBrowserDir(userId),
    getUserBrowserProfileDir(userId),
  ];

  for (const dir of dirs) {
    await fs.mkdir(dir, { recursive: true });
  }

  const welcomePath = path.join(getUserHomeDir(userId), 'Welcome.txt');
  try {
    await fs.access(welcomePath);
  } catch {
    await fs.writeFile(
      welcomePath,
      `Welcome to CloudOS!

This is your persistent home folder.

Anything you create in:
- Terminal
- File Manager
- Text Editor
- Browser downloads

will live here together like a real OS workspace.
`,
      'utf8'
    );
  }

  await ensureJsonFile(path.join(getUserBrowserDir(userId), 'history.json'), []);
  await ensureJsonFile(path.join(getUserBrowserDir(userId), 'bookmarks.json'), []);
  await ensureJsonFile(path.join(getUserBrowserDir(userId), 'downloads.json'), []);
  await ensureJsonFile(path.join(getUserBrowserDir(userId), 'settings.json'), {
    homepage: 'https://www.google.com',
    searchEngine: 'google',
  });

  await ensureJsonFile(path.join(getUserHomeDir(userId), 'Programs', 'Browser.oxe'), {
    type: 'oxide-executable',
    name: 'Browser',
    icon: '🌐',
    appId: 'browser',
    version: '1.0.0',
    publisher: 'OxideOS',
  });
  await ensureJsonFile(path.join(getUserHomeDir(userId), 'Programs', 'Oxide Games.oxe'), {
    type: 'oxide-executable',
    name: 'Oxide Games',
    icon: '🎮',
    appId: 'games',
    version: '1.0.0',
    publisher: 'OxideOS',
  });
  await ensureJsonFile(path.join(getUserHomeDir(userId), 'System', 'About OxideOS.oxe'), {
    type: 'oxide-executable',
    name: 'Settings',
    icon: '⚙️',
    appId: 'settings',
    version: '1.0.0',
    publisher: 'OxideOS',
  });

  console.log(`[STORAGE] Initialized storage for user ${userId}`);
};

module.exports = {
  BASE_DIR,
  HOME_DIR_NAME,
  CLOUDOS_DIR_NAME,
  getUserBaseDir,
  getUserHomeDir,
  getUserCloudOSDir,
  getUserBrowserDir,
  getUserBrowserProfileDir,
  getUserDir,
  safeJoin,
  getUserDataDir,
  initUserStorage,
  getStorageUsage,
};
