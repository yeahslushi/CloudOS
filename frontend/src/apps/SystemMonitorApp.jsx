import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './SystemMonitorApp.css';

const fmtBytes = (n) => {
  if (!Number.isFinite(n)) return '—';
  const u = ['B','KB','MB','GB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
};

export default function SystemMonitorApp() {
  const [health, setHealth] = useState(null);
  const [container, setContainer] = useState(null);
  const [gaming, setGaming] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [h, c, g] = await Promise.allSettled([api.getHealth(), api.getContainerMetrics(), api.getGamingDiagnostics()]);
      if (h.status === 'fulfilled') setHealth(h.value);
      if (c.status === 'fulfilled') setContainer(c.value);
      if (g.status === 'fulfilled') setGaming(g.value);
      setError('');
    } catch (e) { setError(e.message); }
  };

  useEffect(() => { load(); const t = setInterval(load, 2500); return () => clearInterval(t); }, []);

  return <div className="monitor-app">
    <div className="monitor-header"><div><h2>System Monitor</h2><p>Live CloudOS, Node, and container telemetry</p></div><button className="btn btn-ghost btn-sm" onClick={load}>↻ Refresh</button></div>
    {error && <div className="monitor-error">{error}</div>}
    <div className="metric-grid">
      <div className="metric-card good"><span>CloudOS</span><strong>{health?.status || '—'}</strong><small>Latency mode: {health?.latencyMode || 'balanced'}</small></div>
      <div className="metric-card"><span>Node uptime</span><strong>{health ? `${Math.floor(health.uptime / 60)}m` : '—'}</strong><small>Server process</small></div>
      <div className="metric-card"><span>Heap used</span><strong>{fmtBytes(health?.memory?.heapUsed)}</strong><small>RSS {fmtBytes(health?.memory?.rss)}</small></div>
      <div className={`metric-card ${container?.status === 'running' ? 'good' : ''}`}><span>Container</span><strong>{container?.status || 'stopped'}</strong><small>{container?.containerId || 'Not started'}</small></div>
      <div className="metric-card"><span>Container CPU</span><strong>{container?.cpu || '—'}</strong><small>PIDs {container?.pids || '—'}</small></div>
      <div className="metric-card"><span>Container RAM</span><strong>{container?.mem || '—'}</strong><small>Limit from Docker stats</small></div>
      <div className="metric-card"><span>Network I/O</span><strong>{container?.net || '—'}</strong><small>Container namespace</small></div>
      <div className="metric-card"><span>Disk I/O</span><strong>{container?.block || '—'}</strong><small>Block reads/writes</small></div>
      <div className={`metric-card ${gaming?.hostDri ? 'good' : ''}`}><span>GPU</span><strong>{gaming?.hostDri ? 'DRI ready' : 'Software'}</strong><small>Profile {gaming?.profile || '—'}</small></div>
      <div className="metric-card"><span>Wayland</span><strong>{gaming?.checks?.find(c => c.name === 'Wayland socket')?.ok ? 'Ready' : 'Check'}</strong><small>Weston headless socket</small></div>
    </div>
    <div className="process-panel">
      <h3>Top container processes</h3>
      <table><thead><tr><th>PID</th><th>Command</th><th>CPU</th><th>RAM</th></tr></thead><tbody>{(container?.processes || []).map(p => <tr key={p.pid}><td>{p.pid}</td><td>{p.command}</td><td>{p.cpu}%</td><td>{p.mem}%</td></tr>)}{!(container?.processes || []).length && <tr><td colSpan="4">Start your container to see processes.</td></tr>}</tbody></table>
    </div>
  </div>;
}
