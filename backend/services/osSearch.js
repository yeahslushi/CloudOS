const path = require('path');
const fs = require('fs').promises;
const User = require('../models/User');
const { getAppCatalog } = require('./appCatalog');
const { getHistory, getBookmarks } = require('./browserStorage');
const { getUserHomeDir, initUserStorage } = require('./storage');

const walkFiles = async (root, base = '/', limit = 60) => {
  const out = [];
  const walk = async (dir, rel) => {
    if (out.length >= limit) return;
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (out.length >= limit) break;
      if (entry.name === '.cloudos') continue;
      const full = path.join(dir, entry.name);
      const childRel = path.posix.join(rel, entry.name);
      out.push({
        type: entry.isDirectory() ? 'folder' : 'file',
        title: entry.name,
        subtitle: childRel,
        path: childRel.startsWith('/') ? childRel : `/${childRel}`,
      });
      if (entry.isDirectory() && rel.split('/').length < 4) await walk(full, childRel);
    }
  };
  await walk(path.join(root, base), base);
  return out;
};

const globalSearch = async (user, query = '') => {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { results: [] };
  const userId = user._id.toString();
  await initUserStorage(userId);

  const apps = getAppCatalog()
    .filter((app) => `${app.name} ${app.category} ${app.description}`.toLowerCase().includes(q))
    .slice(0, 12)
    .map((app) => ({ type: 'app', title: app.name, subtitle: app.category, appId: app.launch?.appType || app.appId, icon: app.icon }));

  const installed = (user.installedApps || [])
    .filter((app) => `${app.name} ${app.appId}`.toLowerCase().includes(q))
    .slice(0, 12)
    .map((app) => ({ type: 'app', title: app.name, subtitle: 'Installed app', appId: app.appId, icon: app.icon }));

  const files = (await walkFiles(getUserHomeDir(userId), '/', 120))
    .filter((item) => `${item.title} ${item.subtitle}`.toLowerCase().includes(q))
    .slice(0, 20);

  const [history, bookmarks] = await Promise.all([getHistory(userId), getBookmarks(userId)]);
  const web = [...bookmarks.map((item) => ({ ...item, kind: 'bookmark' })), ...history.map((item) => ({ ...item, kind: 'history' }))]
    .filter((item) => `${item.title} ${item.url}`.toLowerCase().includes(q))
    .slice(0, 12)
    .map((item) => ({ type: item.kind, title: item.title || item.url, subtitle: item.url, url: item.url, icon: item.kind === 'bookmark' ? '★' : '◷' }));

  const users = await User.find({ username: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), isActive: true })
    .select('username')
    .limit(10);
  const contacts = users.map((item) => ({ type: 'contact', title: item.username, subtitle: 'Chirp user', username: item.username, icon: '💬' }));

  return { results: [...apps, ...installed, ...files, ...web, ...contacts].slice(0, 60) };
};

module.exports = { globalSearch };
