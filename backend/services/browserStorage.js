const fs = require('fs').promises;
const path = require('path');
const { randomUUID } = require('crypto');
const {
  getUserBrowserDir,
  getUserHomeDir,
  initUserStorage,
} = require('./storage');

const readJson = async (filePath, fallback) => {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const writeJson = async (filePath, value) => {
  await fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf8');
};

const getPaths = (userId) => {
  const dir = getUserBrowserDir(userId);
  return {
    dir,
    history: path.join(dir, 'history.json'),
    bookmarks: path.join(dir, 'bookmarks.json'),
    downloads: path.join(dir, 'downloads.json'),
    settings: path.join(dir, 'settings.json'),
  };
};

const ensureBrowserStorage = async (userId) => {
  await initUserStorage(userId);
  return getPaths(userId);
};

const getHistory = async (userId) => {
  const paths = await ensureBrowserStorage(userId);
  return readJson(paths.history, []);
};

const addHistoryEntry = async (userId, { url, title }) => {
  if (!url) return [];
  const paths = await ensureBrowserStorage(userId);
  const history = await readJson(paths.history, []);

  const filtered = history.filter((item) => item.url !== url);

  filtered.unshift({
    id: randomUUID(),
    url,
    title: title || url,
    visitedAt: new Date().toISOString(),
  });

  const trimmed = filtered.slice(0, 500);
  await writeJson(paths.history, trimmed);
  return trimmed;
};

const clearHistory = async (userId) => {
  const paths = await ensureBrowserStorage(userId);
  await writeJson(paths.history, []);
  return [];
};

const getBookmarks = async (userId) => {
  const paths = await ensureBrowserStorage(userId);
  return readJson(paths.bookmarks, []);
};

const addBookmark = async (userId, { url, title }) => {
  if (!url) throw new Error('URL is required');

  const paths = await ensureBrowserStorage(userId);
  const bookmarks = await readJson(paths.bookmarks, []);

  const existing = bookmarks.find((b) => b.url === url);
  if (existing) return bookmarks;

  const next = [
    {
      id: randomUUID(),
      url,
      title: title || url,
      createdAt: new Date().toISOString(),
    },
    ...bookmarks,
  ];

  await writeJson(paths.bookmarks, next);
  return next;
};

const removeBookmark = async (userId, bookmarkId) => {
  const paths = await ensureBrowserStorage(userId);
  const bookmarks = await readJson(paths.bookmarks, []);
  const next = bookmarks.filter((b) => b.id !== bookmarkId);
  await writeJson(paths.bookmarks, next);
  return next;
};

const getDownloads = async (userId) => {
  const paths = await ensureBrowserStorage(userId);
  const tracked = await readJson(paths.downloads, []);
  const downloadsDir = path.join(getUserHomeDir(userId), 'Downloads');

  let files = [];
  try {
    const entries = await fs.readdir(downloadsDir, { withFileTypes: true });
    files = await Promise.all(entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const fullPath = path.join(downloadsDir, entry.name);
        const stat = await fs.stat(fullPath);
        const trackedEntry = tracked.find((item) => item.name === entry.name);
        return {
          id: trackedEntry?.id || entry.name,
          name: entry.name,
          path: `/Downloads/${entry.name}`,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
          sourceUrl: trackedEntry?.sourceUrl || '',
        };
      }));
  } catch {
    files = [];
  }

  return files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
};

const addDownloadEntry = async (userId, entry = {}) => {
  const paths = await ensureBrowserStorage(userId);
  const downloads = await readJson(paths.downloads, []);
  const next = [
    {
      id: randomUUID(),
      name: entry.name || entry.suggestedFilename || 'download',
      sourceUrl: entry.sourceUrl || entry.url || '',
      createdAt: new Date().toISOString(),
      state: entry.state || 'started',
    },
    ...downloads,
  ].slice(0, 250);
  await writeJson(paths.downloads, next);
  return next;
};

const clearDownloads = async (userId) => {
  const paths = await ensureBrowserStorage(userId);
  const downloadsDir = path.join(getUserHomeDir(userId), 'Downloads');
  try {
    const entries = await fs.readdir(downloadsDir, { withFileTypes: true });
    await Promise.all(entries
      .filter((entry) => entry.isFile())
      .map((entry) => fs.unlink(path.join(downloadsDir, entry.name)).catch(() => {})));
  } catch {}
  await writeJson(paths.downloads, []);
  return [];
};

const getBrowserSettings = async (userId) => {
  const paths = await ensureBrowserStorage(userId);
  return readJson(paths.settings, {
    homepage: 'https://www.google.com',
    searchEngine: 'google',
  });
};

module.exports = {
  getHistory,
  addHistoryEntry,
  clearHistory,
  getBookmarks,
  addBookmark,
  removeBookmark,
  getDownloads,
  addDownloadEntry,
  clearDownloads,
  getBrowserSettings,
};
