const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getVpnPresets, getVpnStatus, getRouteCheck } = require('../services/vpn');

const router = express.Router();
router.use(authenticate);

router.get('/vpn/presets', (req, res) => {
  res.json({ presets: getVpnPresets(), status: getVpnStatus() });
});

router.get('/vpn/status', (req, res) => {
  res.json(getVpnStatus());
});

router.get('/vpn/check', async (req, res) => {
  res.json(await getRouteCheck());
});

module.exports = router;
