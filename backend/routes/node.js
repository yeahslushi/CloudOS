const express = require('express');
const { getNodeStatus } = require('../services/nodeCapacity');

const router = express.Router();

router.get('/status', (req, res) => {
  res.json({ node: getNodeStatus() });
});

module.exports = router;
