import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../utils/api';
import './OxideGamesApp.css';

function NeonSnake() {
  const canvasRef = useRef(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const state = useRef({ snake: [{ x: 9, y: 9 }], dir: { x: 1, y: 0 }, food: { x: 14, y: 9 }, score: 0 });

  useEffect(() => {
    const onKey = (e) => {
      const key = e.key.toLowerCase();
      const dir = state.current.dir;
      if ((key === 'arrowup' || key === 'w') && dir.y !== 1) state.current.dir = { x: 0, y: -1 };
      if ((key === 'arrowdown' || key === 's') && dir.y !== -1) state.current.dir = { x: 0, y: 1 };
      if ((key === 'arrowleft' || key === 'a') && dir.x !== 1) state.current.dir = { x: -1, y: 0 };
      if ((key === 'arrowright' || key === 'd') && dir.x !== -1) state.current.dir = { x: 1, y: 0 };
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const draw = () => {
      ctx.fillStyle = '#07111f';
      ctx.fillRect(0, 0, 420, 420);
      ctx.strokeStyle = 'rgba(45,212,191,.09)';
      for (let i = 0; i <= 21; i++) {
        ctx.beginPath(); ctx.moveTo(i * 20, 0); ctx.lineTo(i * 20, 420); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * 20); ctx.lineTo(420, i * 20); ctx.stroke();
      }
      const { snake, food } = state.current;
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(food.x * 20 + 4, food.y * 20 + 4, 12, 12);
      snake.forEach((p, i) => {
        ctx.fillStyle = i === 0 ? '#2dd4bf' : '#99f6e4';
        ctx.fillRect(p.x * 20 + 2, p.y * 20 + 2, 16, 16);
      });
    };
    draw();
    if (!running) return;
    const tick = setInterval(() => {
      const s = state.current;
      const head = { x: (s.snake[0].x + s.dir.x + 21) % 21, y: (s.snake[0].y + s.dir.y + 21) % 21 };
      if (s.snake.some(p => p.x === head.x && p.y === head.y)) {
        state.current = { snake: [{ x: 9, y: 9 }], dir: { x: 1, y: 0 }, food: { x: 14, y: 9 }, score: 0 };
        setScore(0);
        setRunning(false);
        return;
      }
      s.snake.unshift(head);
      if (head.x === s.food.x && head.y === s.food.y) {
        s.score += 10;
        s.food = { x: Math.floor(Math.random() * 21), y: Math.floor(Math.random() * 21) };
        setScore(s.score);
      } else {
        s.snake.pop();
      }
      draw();
    }, 115);
    return () => clearInterval(tick);
  }, [running]);

  return (
    <div className="local-game">
      <div className="local-game-bar"><strong>Neon Snake</strong><span>Score {score}</span><button onClick={() => setRunning(r => !r)}>{running ? 'Pause' : 'Play'}</button></div>
      <canvas ref={canvasRef} width="420" height="420" />
    </div>
  );
}

function OxideBreakout() {
  const canvasRef = useRef(null);
  const [score, setScore] = useState(0);
  const [seed, setSeed] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    let raf;
    let paddle = 200;
    let ball = { x: 220, y: 300, vx: 3.2, vy: -3.4 };
    let points = 0;
    const bricks = Array.from({ length: 30 }, (_, i) => ({ x: 28 + (i % 6) * 64, y: 34 + Math.floor(i / 6) * 28, hit: false }));
    const move = (e) => {
      const rect = canvas.getBoundingClientRect();
      paddle = Math.max(42, Math.min(378, e.clientX - rect.left));
    };
    canvas.addEventListener('mousemove', move);
    const draw = () => {
      ctx.fillStyle = '#08111f'; ctx.fillRect(0, 0, 420, 420);
      bricks.forEach((b, i) => {
        if (b.hit) return;
        ctx.fillStyle = i % 2 ? '#2dd4bf' : '#60a5fa';
        ctx.fillRect(b.x, b.y, 52, 16);
      });
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(paddle - 42, 388, 84, 10);
      ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(ball.x, ball.y, 7, 0, Math.PI * 2); ctx.fill();
      ball.x += ball.vx; ball.y += ball.vy;
      if (ball.x < 7 || ball.x > 413) ball.vx *= -1;
      if (ball.y < 7) ball.vy *= -1;
      if (ball.y > 380 && Math.abs(ball.x - paddle) < 50) {
        ball.vy = -Math.abs(ball.vy);
        ball.vx += (ball.x - paddle) * 0.03;
      }
      if (ball.y > 430) { ball = { x: 220, y: 300, vx: 3.2, vy: -3.4 }; points = 0; setScore(0); }
      bricks.forEach(b => {
        if (!b.hit && ball.x > b.x && ball.x < b.x + 52 && ball.y > b.y && ball.y < b.y + 16) {
          b.hit = true; ball.vy *= -1; points += 25; setScore(points);
        }
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); canvas.removeEventListener('mousemove', move); };
  }, [seed]);

  return (
    <div className="local-game">
      <div className="local-game-bar"><strong>Oxide Breakout</strong><span>Score {score}</span><button onClick={() => setSeed(v => v + 1)}>Reset</button></div>
      <canvas ref={canvasRef} width="420" height="420" />
    </div>
  );
}

function MemoryGrid() {
  const symbols = ['⚡', '🎲', '💎', '🚀', '🧩', '🔥', '🌙', '⭐'];
  const [cards, setCards] = useState(() => [...symbols, ...symbols].sort(() => Math.random() - 0.5).map((v, i) => ({ id: i, v, open: false, done: false })));
  const [moves, setMoves] = useState(0);
  const open = cards.filter(c => c.open && !c.done);
  const openKey = open.map(c => c.id).join(':');
  const flip = (id) => {
    if (open.length >= 2) return;
    setCards(cs => cs.map(c => c.id === id ? { ...c, open: true } : c));
  };
  useEffect(() => {
    if (open.length !== 2) return;
    setMoves(v => v + 1);
    const [a, b] = open;
    const timer = setTimeout(() => {
      setCards(cs => cs.map(c => c.id === a.id || c.id === b.id ? { ...c, open: a.v === b.v, done: a.v === b.v } : c));
    }, 650);
    return () => clearTimeout(timer);
  }, [openKey]);
  const reset = () => {
    setMoves(0);
    setCards([...symbols, ...symbols].sort(() => Math.random() - 0.5).map((v, i) => ({ id: i, v, open: false, done: false })));
  };
  return (
    <div className="memory-game">
      <div className="local-game-bar"><strong>Memory Grid</strong><span>{moves} moves</span><button onClick={reset}>Shuffle</button></div>
      <div className="memory-grid">
        {cards.map(card => <button key={card.id} className={card.open || card.done ? 'open' : ''} onClick={() => flip(card.id)}>{card.open || card.done ? card.v : ''}</button>)}
      </div>
    </div>
  );
}

function DriftDash() {
  const canvasRef = useRef(null);
  const [score, setScore] = useState(0);
  const car = useRef({ lane: 1, target: 1 });
  const obstacles = useRef([]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') car.current.target = Math.max(0, car.current.target - 1);
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') car.current.target = Math.min(2, car.current.target + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    let raf;
    let ticks = 0;
    let points = 0;
    const draw = () => {
      ticks++;
      if (ticks % 58 === 0) obstacles.current.push({ lane: Math.floor(Math.random() * 3), y: -60 });
      car.current.lane += (car.current.target - car.current.lane) * 0.18;
      obstacles.current.forEach(o => { o.y += 4.8; });
      obstacles.current = obstacles.current.filter(o => o.y < 480);
      points += 1; setScore(Math.floor(points / 8));
      ctx.fillStyle = '#07111f'; ctx.fillRect(0, 0, 420, 420);
      ctx.strokeStyle = 'rgba(45,212,191,.18)';
      [140, 280].forEach(x => { ctx.setLineDash([12, 16]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 420); ctx.stroke(); });
      ctx.setLineDash([]);
      obstacles.current.forEach(o => { ctx.fillStyle = '#f472b6'; ctx.fillRect(o.lane * 140 + 45, o.y, 50, 74); });
      const x = car.current.lane * 140 + 45;
      ctx.fillStyle = '#2dd4bf'; ctx.fillRect(x, 326, 50, 74);
      const hit = obstacles.current.some(o => o.lane === car.current.target && o.y > 260 && o.y < 390);
      if (hit) { obstacles.current = []; points = 0; setScore(0); }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="local-game"><div className="local-game-bar"><strong>Drift Dash</strong><span>Score {score}</span><span>A/D or arrows</span></div><canvas ref={canvasRef} width="420" height="420" /></div>;
}

function TowerStack() {
  const [blocks, setBlocks] = useState([{ x: 90, y: 380, w: 240 }]);
  const [moving, setMoving] = useState({ x: 0, y: 344, w: 240, dir: 1 });
  const [score, setScore] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMoving(b => {
      let x = b.x + b.dir * 8;
      let dir = b.dir;
      if (x < 0 || x + b.w > 420) dir *= -1;
      return { ...b, x: Math.max(0, Math.min(420 - b.w, x)), dir };
    }), 35);
    return () => clearInterval(id);
  }, []);
  const drop = () => {
    const top = blocks[blocks.length - 1];
    const left = Math.max(top.x, moving.x);
    const right = Math.min(top.x + top.w, moving.x + moving.w);
    const w = right - left;
    if (w <= 8) { setBlocks([{ x: 90, y: 380, w: 240 }]); setMoving({ x: 0, y: 344, w: 240, dir: 1 }); setScore(0); return; }
    const nextBlocks = [...blocks, { x: left, y: moving.y, w }];
    setBlocks(nextBlocks.slice(-9).map((b, i, arr) => ({ ...b, y: 380 - (arr.length - 1 - i) * 36 })));
    setMoving({ x: 0, y: 344, w, dir: 1 });
    setScore(v => v + 1);
  };
  return (
    <div className="stack-game">
      <div className="local-game-bar"><strong>Tower Stack</strong><span>{score} floors</span><button onClick={drop}>Drop</button></div>
      <div className="stack-board" onClick={drop}>
        {blocks.map((b, i) => <div key={i} className="stack-block placed" style={{ left: b.x, top: b.y, width: b.w }} />)}
        <div className="stack-block moving" style={{ left: moving.x, top: moving.y, width: moving.w }} />
      </div>
    </div>
  );
}

function MineGrid() {
  const make = () => {
    const bombs = new Set();
    while (bombs.size < 10) bombs.add(Math.floor(Math.random() * 64));
    return Array.from({ length: 64 }, (_, i) => ({ id: i, bomb: bombs.has(i), open: false }));
  };
  const [cells, setCells] = useState(make);
  const [lost, setLost] = useState(false);
  const count = (id) => {
    const x = id % 8, y = Math.floor(id / 8);
    let n = 0;
    for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
      if (xx >= 0 && yy >= 0 && xx < 8 && yy < 8 && cells[yy * 8 + xx]?.bomb) n++;
    }
    return n;
  };
  const open = (id) => {
    if (lost) return;
    if (cells[id].bomb) { setLost(true); setCells(cs => cs.map(c => ({ ...c, open: true }))); return; }
    setCells(cs => cs.map(c => c.id === id ? { ...c, open: true } : c));
  };
  const reset = () => { setLost(false); setCells(make()); };
  return (
    <div className="mine-game">
      <div className="local-game-bar"><strong>Mine Grid</strong><span>{lost ? 'Boom' : 'Find safe tiles'}</span><button onClick={reset}>New</button></div>
      <div className="mine-board">
        {cells.map(c => <button key={c.id} className={c.open ? 'open' : ''} onClick={() => open(c.id)}>{c.open ? (c.bomb ? '💣' : count(c.id) || '') : ''}</button>)}
      </div>
    </div>
  );
}

const builtins = {
  'neon-snake': <NeonSnake />,
  'oxide-breakout': <OxideBreakout />,
  'memory-grid': <MemoryGrid />,
  'drift-dash': <DriftDash />,
  'tower-stack': <TowerStack />,
  'mine-grid': <MineGrid />,
};

export default function OxideGamesApp() {
  const [games, setGames] = useState([]);
  const [library, setLibrary] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    const data = await api.getGames();
    setGames(data.games || []);
    setLibrary(data.installedGames || []);
    if (!selected && data.installedGames?.[0]) setSelected(data.installedGames[0]);
  };

  useEffect(() => { load().catch(err => setMessage(err.message)); }, []);

  const categories = useMemo(() => ['All', ...new Set(games.map(g => g.category))], [games]);
  const filtered = games.filter(game => {
    const hay = `${game.title} ${game.description} ${game.category} ${(game.tags || []).join(' ')}`.toLowerCase();
    return (category === 'All' || game.category === category) && (!search || hay.includes(search.toLowerCase()));
  });
  const installedIds = new Set(library.map(game => game.gameId));
  const activeGame = selected && (games.find(game => game.gameId === selected.gameId) || selected);

  const install = async (game) => {
    setBusy(game.gameId);
    setMessage('');
    try {
      const result = await api.installGame(game.gameId);
      setLibrary(result.installedGames || []);
      setSelected(game);
      setMessage(`${game.title} installed to your game library.`);
      await load();
    } catch (err) {
      setMessage(`Install failed: ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="oxide-games">
      <aside className="games-sidebar">
        <div className="games-brand">
          <span>🎮</span>
          <div><strong>Oxide Games</strong><em>{library.length} installed</em></div>
        </div>
        <div className="games-library-title">Library</div>
        <div className="games-library">
          {library.length === 0 && <div className="games-empty">Install games from the marketplace.</div>}
          {library.map(game => (
            <button key={game.gameId} className={selected?.gameId === game.gameId ? 'active' : ''} onClick={() => setSelected(game)}>
              <span>{game.icon}</span><strong>{game.title}</strong><em>{game.category}</em>
            </button>
          ))}
        </div>
      </aside>

      <main className="games-main">
        <section className="games-player">
          {activeGame ? (
            <>
              <div className="games-player-bar">
                <div><strong>{activeGame.icon} {activeGame.title}</strong><span>Installed local Oxide game</span></div>
                {activeGame.url && <a className="btn btn-ghost btn-sm" href={activeGame.url} target="_blank" rel="noreferrer">Open Tab</a>}
              </div>
              {activeGame.source === 'iframe' ? (
                <iframe
                  key={activeGame.gameId}
                  src={activeGame.url}
                  title={activeGame.title}
                  className="game-frame"
                  allow="fullscreen; autoplay; gamepad; pointer-lock"
                  referrerPolicy="no-referrer"
                />
              ) : builtins[activeGame.gameId]}
            </>
          ) : (
            <div className="games-no-selection">
              <span>🎮</span>
              <strong>Choose a game</strong>
              <em>Install something from the marketplace to start playing.</em>
            </div>
          )}
        </section>

        <section className="games-market">
          <div className="games-market-head">
            <div>
              <strong>Marketplace</strong>
              <span>Install browser games to this account</span>
            </div>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search games..." />
          </div>

          {message && <div className={`games-message ${message.includes('failed') ? 'err' : 'ok'}`}>{message}</div>}

          <div className="games-cats">
            {categories.map(cat => <button key={cat} className={category === cat ? 'active' : ''} onClick={() => setCategory(cat)}>{cat}</button>)}
          </div>

          <div className="games-grid">
            {filtered.map(game => (
              <article key={game.gameId} className="game-card">
                <div className="game-card-icon">{game.icon}</div>
                <div className="game-card-body">
                  <strong>{game.title}</strong>
                  <span>{game.category} · local</span>
                  <p>{game.description}</p>
                  <div>{(game.tags || []).slice(0, 3).map(tag => <code key={tag}>{tag}</code>)}</div>
                </div>
                {installedIds.has(game.gameId)
                  ? <button className="btn btn-ghost btn-sm" onClick={() => setSelected(game)}>Play</button>
                  : <button className="btn btn-primary btn-sm" disabled={busy === game.gameId} onClick={() => install(game)}>{busy === game.gameId ? 'Installing...' : 'Install'}</button>}
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
