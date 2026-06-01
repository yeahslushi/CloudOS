const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { getUserDir, safeJoin } = require('../services/storage');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      const dir = await getUserDir(req.user._id.toString(), req.body.uploadPath || '/');
      cb(null, dir);
    } catch (e) { cb(e); }
  },
  filename: (req, file, cb) => cb(null, file.originalname),
});

const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });
const enforceQuota = async (req, res, next) => {
  try {
    const { getStorageUsage } = require('../services/storage');
    const usage = await getStorageUsage(req.user._id.toString());
    const incoming = Number(req.headers['content-length'] || 0);
    if (usage.total + incoming > req.user.storageQuota) {
      return res.status(413).json({ error: 'Storage quota exceeded' });
    }
    next();
  } catch (err) {
    next(err);
  }
};

// Flexible auth: header Bearer OR ?token= query param (needed for <a href> downloads)
const authFlex = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : req.cookies?.token || req.query.token;
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user || !user.isActive) return res.status(401).json({ error: 'User not found' });
    req.user = user;
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
};

// Standard routes require header auth
router.use(authenticate);

// GET /api/files?path=/
router.get('/', async (req, res) => {
  try {
    const reqPath = req.query.path || '/';
    const dir = await getUserDir(req.user._id.toString(), reqPath);
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files = (await Promise.all(entries.map(async (e) => {
      try {
        const stat = await fs.stat(path.join(dir, e.name));
        const sep = reqPath.endsWith('/') ? '' : '/';
        return {
          name: e.name,
          path: reqPath + sep + e.name,
          type: e.isDirectory() ? 'directory' : 'file',
          size: stat.size,
          modified: stat.mtime,
          extension: e.isDirectory() ? null : path.extname(e.name).slice(1).toLowerCase(),
        };
      } catch { return null; }
    }))).filter(Boolean);
    res.json({ path: reqPath, files });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list: ' + err.message });
  }
});

// GET /api/files/read?path=/file.txt
router.get('/read', async (req, res) => {
  try {
    const fullPath = await safeJoin(req.user._id.toString(), req.query.path);
    const stat = await fs.stat(fullPath);
    if (stat.size > 10 * 1024 * 1024) return res.status(413).json({ error: 'File too large (>10MB)' });
    const content = await fs.readFile(fullPath, 'utf-8');
    res.json({ content, path: req.query.path });
  } catch { res.status(404).json({ error: 'File not found' }); }
});

// POST /api/files/write
router.post('/write', async (req, res) => {
  try {
    const { path: filePath, content } = req.body;
    const fullPath = await safeJoin(req.user._id.toString(), filePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf-8');
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Write failed: ' + err.message }); }
});

// POST /api/files/mkdir
router.post('/mkdir', async (req, res) => {
  try {
    const fullPath = await safeJoin(req.user._id.toString(), req.body.path);
    await fs.mkdir(fullPath, { recursive: true });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'mkdir failed' }); }
});

// POST /api/files/touch
router.post('/touch', async (req, res) => {
  try {
    const { path: filePath, content = '' } = req.body || {};
    if (!filePath) return res.status(400).json({ error: 'path is required' });
    const fullPath = await safeJoin(req.user._id.toString(), filePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, { flag: 'wx' });
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.code === 'EEXIST' ? 'File already exists' : 'Create file failed: ' + err.message });
  }
});

// DELETE /api/files?path=
router.delete('/', async (req, res) => {
  try {
    const fullPath = await safeJoin(req.user._id.toString(), req.query.path);
    const stat = await fs.stat(fullPath);
    stat.isDirectory()
      ? await fs.rm(fullPath, { recursive: true, force: true })
      : await fs.unlink(fullPath);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Delete failed: ' + err.message }); }
});

// POST /api/files/trash — move a file/folder into the per-user trash.
router.post('/trash', async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const sourcePath = req.body?.path;
    if (!sourcePath || sourcePath === '/') return res.status(400).json({ error: 'A non-root path is required' });
    const from = await safeJoin(userId, sourcePath);
    const stat = await fs.stat(from);
    const trashDir = await safeJoin(userId, '/.Trash/files');
    const metaDir = await safeJoin(userId, '/.Trash/info');
    await fs.mkdir(trashDir, { recursive: true });
    await fs.mkdir(metaDir, { recursive: true });
    const stamp = Date.now();
    const name = `${stamp}-${path.basename(from)}`;
    const trashedPath = path.join(trashDir, name);
    await fs.rename(from, trashedPath);
    await fs.writeFile(path.join(metaDir, `${name}.json`), JSON.stringify({
      originalPath: sourcePath,
      trashedName: name,
      type: stat.isDirectory() ? 'directory' : 'file',
      deletedAt: new Date().toISOString(),
    }, null, 2));
    res.json({ success: true, trashPath: `/.Trash/files/${name}` });
  } catch (err) {
    res.status(500).json({ error: 'Trash failed: ' + err.message });
  }
});

router.get('/trash', async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const metaDir = await safeJoin(userId, '/.Trash/info');
    await fs.mkdir(metaDir, { recursive: true });
    const entries = await fs.readdir(metaDir).catch(() => []);
    const items = (await Promise.all(entries.filter((name) => name.endsWith('.json')).map(async (name) => {
      try {
        return JSON.parse(await fs.readFile(path.join(metaDir, name), 'utf8'));
      } catch {
        return null;
      }
    }))).filter(Boolean);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list trash: ' + err.message });
  }
});

router.post('/restore', async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const trashedName = req.body?.trashedName;
    if (!trashedName || /[\\/]/.test(trashedName)) return res.status(400).json({ error: 'Invalid trash item' });
    const metaPath = await safeJoin(userId, `/.Trash/info/${trashedName}.json`);
    const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
    const from = await safeJoin(userId, `/.Trash/files/${trashedName}`);
    const to = await safeJoin(userId, meta.originalPath);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.rename(from, to);
    await fs.rm(metaPath, { force: true });
    res.json({ success: true, restoredPath: meta.originalPath });
  } catch (err) {
    res.status(500).json({ error: 'Restore failed: ' + err.message });
  }
});

router.post('/move', async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const from = await safeJoin(userId, req.body?.from);
    const to = await safeJoin(userId, req.body?.to);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.rename(from, to);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Move failed: ' + err.message });
  }
});

// POST /api/files/rename
router.post('/rename', async (req, res) => {
  try {
    const from = await safeJoin(req.user._id.toString(), req.body.from);
    const to   = await safeJoin(req.user._id.toString(), req.body.to);
    await fs.rename(from, to);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Rename failed: ' + err.message }); }
});

// POST /api/files/copy
router.post('/copy', async (req, res) => {
  try {
    const from = await safeJoin(req.user._id.toString(), req.body.from);
    const to   = await safeJoin(req.user._id.toString(), req.body.to);
    await fs.cp(from, to, { recursive: true });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Copy failed: ' + err.message }); }
});

// POST /api/files/upload  (multipart)
router.post('/upload', enforceQuota, upload.array('files'), (req, res) => {
  const uploaded = (req.files || []).map(f => ({
    name: f.originalname, size: f.size,
  }));
  try {
    const { addNotification, addActivity } = require('../services/osEvents');
    addNotification(req.user._id.toString(), { icon: '📄', title: 'Files uploaded', body: `${uploaded.length} file(s) uploaded`, appId: 'files' }).catch(() => {});
    addActivity(req.user._id.toString(), { category: 'files', title: 'Upload complete', body: uploaded.map(f => f.name).join(', ') }).catch(() => {});
  } catch {}
  res.json({ success: true, count: uploaded.length, files: uploaded });
});

// ── DOWNLOAD — uses flexible auth so plain <a href> links work ────────────────
// GET /api/files/download?path=/file.txt&token=JWT
router.get('/download', authFlex, async (req, res) => {
  try {
    if (!req.query.path) return res.status(400).json({ error: 'No path specified' });
    const fullPath = await safeJoin(req.user._id.toString(), req.query.path);
    if (!fsSync.existsSync(fullPath)) return res.status(404).send('File not found');
    const stat = await fs.stat(fullPath);
    if (stat.isDirectory()) return res.status(400).send('Cannot download a directory');
    const filename = path.basename(fullPath);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    fsSync.createReadStream(fullPath).pipe(res);
  } catch (err) {
    console.error('[FILES] Download error:', err.message);
    res.status(500).send('Download failed');
  }
});

// ── PREVIEW — inline file serving (images, pdf, etc.) ─────────────────────────
// GET /api/files/preview?path=/image.png&token=JWT
router.get('/preview', authFlex, async (req, res) => {
  try {
    const fullPath = await safeJoin(req.user._id.toString(), req.query.path);
    if (!fsSync.existsSync(fullPath)) return res.status(404).end();
    res.sendFile(fullPath);
  } catch { res.status(404).end(); }
});

module.exports = router;
