const express = require('express');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { getGamesCatalog, getGameById } = require('../services/gamesCatalog');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const user = await User.findById(req.user._id);
  const installed = new Set((user.installedGames || []).map(game => game.gameId));
  const games = getGamesCatalog().map(game => ({ ...game, installed: installed.has(game.gameId) }));
  res.json({ games, installedGames: user.installedGames || [] });
});

router.get('/library', async (req, res) => {
  const user = await User.findById(req.user._id);
  res.json({ games: user.installedGames || [] });
});

router.post('/install', async (req, res) => {
  try {
    const game = getGameById(req.body?.gameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const user = await User.findById(req.user._id);
    const exists = (user.installedGames || []).some(item => item.gameId === game.gameId);
    if (!exists) {
      user.installedGames.push({
        gameId: game.gameId,
        title: game.title,
        icon: game.icon,
        category: game.category,
        source: game.source,
        url: game.url,
        installedAt: new Date(),
      });
      await user.save();
    }

    res.json({ success: true, game, installedGames: user.installedGames });
  } catch (err) {
    res.status(500).json({ error: 'Failed to install game' });
  }
});

module.exports = router;
