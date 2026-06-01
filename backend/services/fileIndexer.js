const path = require('path');
const fs = require('fs').promises;
const { getUserHomeDir, getUserCloudOSDir, initUserStorage } = require('./storage');

const TEXT_EXTS = new Set(['.txt', '.md', '.json', '.js', '.jsx', '.ts', '.tsx', '.css', '.html', '.log', '.cld', '.oxe']);

const indexPath = (userId) => path.join(getUserCloudOSDir(userId), 'os', 'file-index.json');

const buildFileIndex = async (userId) => {
  await initUserStorage(userId);
  const root = getUserHomeDir(userId);
  const items = [];
  const walk = async (dir, rel = '/') => {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name === '.cloudos') continue;
      const full = path.join(dir, entry.name);
      const userPath = path.posix.join(rel, entry.name);
      const stat = await fs.stat(full).catch(() => null);
      if (!stat) continue;
      const ext = path.extname(entry.name).toLowerCase();
      const item = {
        path: userPath.startsWith('/') ? userPath : `/${userPath}`,
        name: entry.name,
        type: entry.isDirectory() ? 'directory' : 'file',
        extension: ext.replace('.', ''),
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        snippet: '',
      };
      if (entry.isFile() && TEXT_EXTS.has(ext) && stat.size < 256 * 1024) {
        const raw = await fs.readFile(full, 'utf8').catch(() => '');
        item.snippet = raw.replace(/\s+/g, ' ').slice(0, 240);
      }
      items.push(item);
      if (entry.isDirectory()) await walk(full, item.path);
    }
  };
  await walk(root);
  const out = { builtAt: new Date().toISOString(), count: items.length, items };
  await fs.mkdir(path.dirname(indexPath(userId)), { recursive: true });
  await fs.writeFile(indexPath(userId), JSON.stringify(out, null, 2), 'utf8');
  return out;
};

const readFileIndex = async (userId) => {
  try { return JSON.parse(await fs.readFile(indexPath(userId), 'utf8')); }
  catch { return buildFileIndex(userId); }
};

module.exports = { buildFileIndex, readFileIndex };
