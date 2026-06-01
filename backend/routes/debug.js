const express = require('express');
const { authenticate } = require('../middleware/auth');
const { matchKnownIssue, getDoctorReport, applyFix } = require('../services/debugDoctor');

const router = express.Router();
router.use(authenticate);

router.get('/doctor', async (req, res) => {
  try {
    res.json(await getDoctorReport(req.user._id.toString()));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/analyze', async (req, res) => {
  const issue = matchKnownIssue(req.body?.message || req.body?.error || '');
  res.json({ issue });
});

router.post('/fix', async (req, res) => {
  try {
    const result = await applyFix(req.user._id.toString(), req.body?.fix || 'doctor-check');
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
