const express = require('express');
const { authenticate } = require('../middleware/auth');
const { convertToCloudPackage, readCloudPackage, installCloudPackage } = require('../services/cloudPackage');

const router = express.Router();
router.use(authenticate);

router.post('/convert', async (req, res) => {
  try {
    const sourcePath = req.body?.path;
    if (!sourcePath) return res.status(400).json({ error: 'path is required' });
    const result = await convertToCloudPackage(req.user._id.toString(), sourcePath);
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to convert package' });
  }
});

router.get('/inspect', async (req, res) => {
  try {
    const packagePath = req.query.path;
    if (!packagePath) return res.status(400).json({ error: 'path is required' });
    const manifest = await readCloudPackage(req.user._id.toString(), packagePath);
    res.json({ package: manifest });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to inspect package' });
  }
});

router.post('/install', async (req, res) => {
  try {
    const packagePath = req.body?.path;
    if (!packagePath) return res.status(400).json({ error: 'path is required' });
    const result = await installCloudPackage(req.user, packagePath);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to install package' });
  }
});

module.exports = router;
