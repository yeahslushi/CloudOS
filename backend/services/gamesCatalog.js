const fs = require('fs');
const path = require('path');

const DEFAULT_GAME_CATALOG = [
  {
    gameId: 'neon-snake',
    title: 'Neon Snake',
    icon: '🟩',
    category: 'Arcade',
    source: 'builtin',
    description: 'A polished built-in Snake game with keyboard controls and local high score.',
    tags: ['arcade', 'local', 'keyboard'],
  },
  {
    gameId: 'oxide-breakout',
    title: 'Oxide Breakout',
    icon: '🧱',
    category: 'Arcade',
    source: 'builtin',
    description: 'Break bricks, catch angles, and chase a clean high score.',
    tags: ['arcade', 'local', 'mouse'],
  },
  {
    gameId: 'memory-grid',
    title: 'Memory Grid',
    icon: '🧠',
    category: 'Puzzle',
    source: 'builtin',
    description: 'Flip cards, match symbols, and clear the board quickly.',
    tags: ['puzzle', 'local', 'memory'],
  },
  {
    gameId: 'drift-dash',
    title: 'Drift Dash',
    icon: '🏎️',
    category: 'Racing',
    source: 'builtin',
    description: 'A local lane-dodging racer inspired by classic browser driving games.',
    tags: ['racing', 'local', 'keyboard'],
    launchMode: 'builtin',
  },
  {
    gameId: 'subway-runner-configurable',
    title: 'Subway Surfers-style Runner',
    icon: '🚇',
    category: 'Runner',
    source: 'configurable',
    description: 'Safe catalog placeholder for a licensed browser runner URL configured by the operator.',
    url: '',
    launchMode: 'proxy-browser',
    tags: ['runner', 'browser', 'configurable'],
  },
  {
    gameId: 'drift-hunters-configurable',
    title: 'Drift Hunters-style Driving',
    icon: '🏁',
    category: 'Racing',
    source: 'configurable',
    description: 'Safe catalog placeholder for an operator-provided licensed drifting game URL.',
    url: '',
    launchMode: 'browser',
    tags: ['racing', 'browser', 'configurable'],
  },
  {
    gameId: 'granny-style-configurable',
    title: 'Granny-style Horror',
    icon: '🏚️',
    category: 'Horror',
    source: 'configurable',
    description: 'Safe catalog placeholder for an operator-provided licensed horror game URL.',
    url: '',
    launchMode: 'proxy-browser',
    tags: ['horror', 'browser', 'configurable'],
  },
  {
    gameId: 'tower-stack',
    title: 'Tower Stack',
    icon: '🏗️',
    category: 'Arcade',
    source: 'builtin',
    description: 'Drop moving blocks cleanly and build the tallest neon tower.',
    tags: ['timing', 'local', 'arcade'],
  },
  {
    gameId: 'mine-grid',
    title: 'Mine Grid',
    icon: '💣',
    category: 'Puzzle',
    source: 'builtin',
    description: 'A fast local mines puzzle with first-click safety.',
    tags: ['mines', 'logic', 'local'],
  },
];

const loadConfiguredGames = () => {
  const file = process.env.GAME_CATALOG_FILE;
  if (!file) return [];
  try {
    const resolved = path.resolve(file);
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((game) => game && game.gameId && game.title && ['builtin', 'browser', 'proxy-browser', 'native-container'].includes(game.launchMode || game.source));
  } catch (err) {
    console.warn('[GAMES] Failed to load GAME_CATALOG_FILE:', err.message);
    return [];
  }
};

const getGamesCatalog = () => [...DEFAULT_GAME_CATALOG, ...loadConfiguredGames()];
const getGameById = (gameId) => getGamesCatalog().find(game => game.gameId === gameId);

module.exports = { getGamesCatalog, getGameById };
