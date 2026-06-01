const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getHistory,
  addHistoryEntry,
  clearHistory,
  getBookmarks,
  addBookmark,
  removeBookmark,
  getDownloads,
  clearDownloads,
} = require('../services/browserStorage');

const router = express.Router();
router.use(authenticate);

router.get('/history', async (req, res) => {
  try {
    const history = await getHistory(req.user._id.toString());
    res.json({ history });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load history' });
  }
});

router.post('/history', async (req, res) => {
  try {
    const history = await addHistoryEntry(req.user._id.toString(), req.body || {});
    res.json({ history });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save history entry' });
  }
});

router.delete('/history', async (req, res) => {
  try {
    const history = await clearHistory(req.user._id.toString());
    res.json({ history });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear history' });
  }
});

router.get('/bookmarks', async (req, res) => {
  try {
    const bookmarks = await getBookmarks(req.user._id.toString());
    res.json({ bookmarks });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load bookmarks' });
  }
});

router.post('/bookmarks', async (req, res) => {
  try {
    const bookmarks = await addBookmark(req.user._id.toString(), req.body || {});
    res.json({ bookmarks });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to add bookmark' });
  }
});

router.delete('/bookmarks/:id', async (req, res) => {
  try {
    const bookmarks = await removeBookmark(req.user._id.toString(), req.params.id);
    res.json({ bookmarks });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove bookmark' });
  }
});

router.get('/downloads', async (req, res) => {
  try {
    const downloads = await getDownloads(req.user._id.toString());
    res.json({ downloads });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load downloads' });
  }
});

router.delete('/downloads', async (req, res) => {
  try {
    const downloads = await clearDownloads(req.user._id.toString());
    res.json({ downloads });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear downloads' });
  }
});

module.exports = router;
