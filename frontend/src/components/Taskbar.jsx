import React, { useState, useEffect, useRef } from 'react';
import { useWM } from './WindowManager';
import { useApp } from '../App';
import StartMenu from './StartMenu';
import { api } from '../utils/api';
import './Taskbar.css';

export default function Taskbar({ pushNotification }) {
  const { windows, allWindows, activeId, bringToFront, minimizeWindow, openApp, activeWorkspace, switchWorkspace, workspaces } = useWM();
  const { user, logout, theme, updateTheme } = useApp();
  const [time, setTime]           = useState(new Date());
  const [showStart, setShowStart] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showClock, setShowClock] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [node, setNode] = useState(null);
  const [weather, setWeather] = useState(null);
  const taskbarRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = () => api.getWeather().then(r => mounted && setWeather(r)).catch(() => {});
    load();
    const t = setInterval(load, 10 * 60 * 1000);
    return () => { mounted = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = () => api.getNodeStatus().then(r => mounted && setNode(r.node)).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => { mounted = false; clearInterval(t); };
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const handler = (e) => {
      if (!taskbarRef.current?.contains(e.target)) {
        setShowStart(false);
        setShowUserMenu(false);
        setShowClock(false);
        setShowQuick(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const fmtTime = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const fmtDate = (d) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const fmtFull = (d) => d.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const PINNED = [
    { id: 'browser',   icon: '🌐' },
    { id: 'terminal',  icon: '🖥️' },
    { id: 'files',     icon: '📁' },
    { id: 'appstore',  icon: '🏪' },
  ];

  const handleWinClick = (win) => {
    if (win.minimized) { bringToFront(win.id); return; }
    if (activeId === win.id) minimizeWindow(win.id);
    else bringToFront(win.id);
  };

  return (
    <div ref={taskbarRef} className="taskbar" onContextMenu={e => e.preventDefault()}>
      {/* Start button */}
      <button
        className={`taskbar-start ${showStart ? 'active' : ''}`}
        onClick={() => { setShowStart(s => !s); setShowUserMenu(false); }}
        title="Start Menu (Super)"
      >
        ☁️
      </button>

      {/* Pinned apps */}
      <div className="taskbar-pinned">
        {PINNED.map(p => {
          const open = windows.some(w => w.appType === p.id);
          return (
            <button
              key={p.id}
              className={`taskbar-pin ${open ? 'has-window' : ''}`}
              onClick={() => openApp(p.id)}
              title={p.id}
            >
              {p.icon}
              {open && <span className="pin-dot" />}
            </button>
          );
        })}
      </div>

      <div className="taskbar-divider" />

      <div className="taskbar-workspaces" title="Workspaces">
        {workspaces.map(ws => {
          const count = allWindows.filter(w => (w.workspace ?? 0) === ws.id).length;
          return (
            <button
              key={ws.id}
              className={activeWorkspace === ws.id ? 'active' : ''}
              onClick={() => switchWorkspace(ws.id)}
              title={`${ws.name} workspace`}
            >
              <span>{ws.id + 1}</span>
              {count > 0 && <b>{count}</b>}
            </button>
          );
        })}
      </div>

      <div className="taskbar-divider" />

      {/* Open windows */}
      <div className="taskbar-windows">
        {windows.map(win => (
          <button
            key={win.id}
            className={`taskbar-win-btn ${activeId === win.id && !win.minimized ? 'active' : ''} ${win.minimized ? 'minimized' : ''}`}
            onClick={() => handleWinClick(win)}
            title={win.title}
          >
            <span className="tbw-icon">{win.icon}</span>
            <span className="tbw-title">{win.title}</span>
          </button>
        ))}
      </div>

      <div style={{ flex: 1 }} />

      {/* System tray */}
      <div className="taskbar-tray">
        <button className="tray-node" title="Active node" onClick={() => { setShowQuick(s => !s); setShowClock(false); setShowUserMenu(false); }}>
          <strong>{node?.region || 'US'}</strong>
          <span>{node?.maxUsers ? `${node.activeUsers}/${node.maxUsers}` : '∞'}</span>
        </button>
        <button className="tray-weather" title="Narre Warren weather" onClick={() => openApp('weather')}>
          <strong>{Math.round(weather?.current?.temperature_2m ?? 0)}°</strong>
          <span>{weather?.current?.summary || 'Weather'}</span>
        </button>
        <button className="tray-item" title="Control Center" onClick={() => openApp('control')}>☰</button>
        <button className="tray-item" title="Network" onClick={() => openApp('network')}>🌐</button>
        <button className="tray-item" title="Volume">🔊</button>

        {/* User button */}
        <button
          className="tray-user"
          onClick={() => { setShowUserMenu(s => !s); setShowStart(false); setShowQuick(false); }}
        >
          <div className="tray-avatar">{user?.username?.[0]?.toUpperCase()}</div>
          <span className="tray-username">{user?.username}</span>
        </button>

        {/* Clock */}
        <button className="taskbar-clock" onClick={() => setShowClock(s => !s)}>
          <div className="clock-time">{fmtTime(time)}</div>
          <div className="clock-date">{fmtDate(time)}</div>
        </button>
      </div>

      {/* Start menu */}
      {showStart && <StartMenu onClose={() => setShowStart(false)} />}

      {showQuick && (
        <div className="quick-settings slide-up">
          <div className="quick-head">
            <strong>Quick Settings</strong>
            <span>{node?.label || 'OxideOS Linux'}</span>
          </div>
          {node && (
            <div className="quick-node">
              <div>
                <strong>{node.region} edge node</strong>
                <span>{node.maxUsers ? `${node.activeUsers}/${node.maxUsers} users active` : 'Unlimited capacity'}</span>
              </div>
              {node.fallbackUrl && <a href={node.fallbackUrl}>Fallback</a>}
            </div>
          )}
          <div className="quick-grid">
            <button onClick={() => openApp('network')}><span>🛡️</span><strong>VPN</strong><em>{localStorage.getItem('cloudos_browser_proxy') ? 'Routed' : 'Direct'}</em></button>
            <button onClick={() => openApp('proxy')}><span>🧪</span><strong>Proxy</strong><em>Inspect</em></button>
            <button onClick={() => openApp('weather')}><span>🌦️</span><strong>Weather</strong><em>{Math.round(weather?.current?.temperature_2m ?? 0)}°C</em></button>
            <button onClick={() => openApp('packages')}><span>📦</span><strong>Packages</strong><em>Install</em></button>
            <button onClick={() => openApp('games')}><span>🎮</span><strong>Games</strong><em>Play</em></button>
            <button onClick={() => updateTheme(theme === 'dark' ? 'light' : 'dark')}><span>{theme === 'dark' ? '🌙' : '☀️'}</span><strong>Theme</strong><em>{theme}</em></button>
            <button onClick={() => openApp('container')}><span>🐳</span><strong>Linux</strong><em>Container</em></button>
            <button onClick={() => openApp('monitor')}><span>📈</span><strong>Monitor</strong><em>Live</em></button>
            <button onClick={() => openApp('processes')}><span>📊</span><strong>Processes</strong><em>Tasks</em></button>
            <button onClick={() => openApp('downloads')}><span>⬇️</span><strong>Downloads</strong><em>Files</em></button>
            <button onClick={() => openApp('security')}><span>🔐</span><strong>Security</strong><em>Center</em></button>
            <button onClick={() => openApp('disk')}><span>💽</span><strong>Disk</strong><em>Cleanup</em></button>
            <button onClick={() => openApp('activity')}><span>🧭</span><strong>Activity</strong><em>Timeline</em></button>
            <button onClick={() => window.dispatchEvent(new CustomEvent('cloudos:runtime-error', { detail: { message: 'doctor-check', source: 'quick-settings' } }))}><span>🩺</span><strong>Doctor</strong><em>Auto-fix</em></button>
            <button onClick={() => openApp('appstore')}><span>🏪</span><strong>Store</strong><em>Apps</em></button>
            <button onClick={() => openApp('updates')}><span>🔄</span><strong>Updates</strong><em>Health</em></button>
          </div>
          <div className="quick-row">
            <span>Volume</span>
            <input type="range" min="0" max="100" defaultValue="72" />
          </div>
          <div className="quick-row">
            <span>Brightness</span>
            <input type="range" min="30" max="100" defaultValue="86" />
          </div>
        </div>
      )}

      {/* User menu popup */}
      {showUserMenu && (
        <div className="user-menu slide-up">
          <div className="user-menu-header">
            <div className="user-menu-avatar">{user?.username?.[0]?.toUpperCase()}</div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{user?.username}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{user?.email}</div>
              <div style={{ marginTop: 3 }}>
                <span className={`role-pill ${user?.role}`}>{user?.role}</span>
              </div>
            </div>
          </div>
          <div className="user-menu-divider" />
          <button onClick={() => { openApp('settings'); setShowUserMenu(false); }}>⚙️ Settings</button>
          <button onClick={() => { openApp('files'); setShowUserMenu(false); }}>📁 My Files</button>
          <button onClick={() => { openApp('code'); setShowUserMenu(false); }}>💻 Code Workspace</button>
          <button onClick={() => { openApp('network'); setShowUserMenu(false); }}>🛡️ Network & VPN</button>
          <button onClick={() => { openApp('container'); setShowUserMenu(false); }}>🐳 My Container</button>
          {user?.role === 'admin' && (
            <button onClick={() => { openApp('admin'); setShowUserMenu(false); }}>🔧 Admin Panel</button>
          )}
          <div className="user-menu-divider" />
          <button className="logout-btn" onClick={logout}>🚪 Sign Out</button>
        </div>
      )}

      {/* Calendar/clock popup */}
      {showClock && (
        <div className="clock-popup slide-up">
          <div className="clock-popup-time">{fmtTime(time)}</div>
          <div className="clock-popup-date">{fmtFull(time)}</div>
        </div>
      )}
    </div>
  );
}
