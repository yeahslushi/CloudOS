import React, { useState, useEffect, useRef } from 'react';
import { useWM } from './WindowManager';
import { useApp } from '../App';
import { getDesktopApps } from '../lib/state/appRegistry';
import './StartMenu.css';

export default function StartMenu({ onClose }) {
  const { openApp } = useWM();
  const { user } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [recent, setRecent] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cloudos_recent_apps') || '[]'); }
    catch { return []; }
  });
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const allApps = getDesktopApps(user?.installedApps).map(app => ({
    id: app.appId,
    label: app.label,
    icon: app.icon,
    category: app.category,
    desc: app.category === 'Messaging' ? 'CloudOS chat' : app.category,
  }));
  const categories = ['All', ...new Set(allApps.map(a => a.category))];
  const recentApps = recent.map(id => allApps.find(a => a.id === id)).filter(Boolean).slice(0, 5);

  const filtered = allApps.filter(a => {
    const hay = `${a.label} ${a.desc} ${a.category}`.toLowerCase();
    return (category === 'All' || a.category === category) && (!search || hay.includes(search.toLowerCase()));
  });

  const launch = (id) => {
    const next = [id, ...recent.filter(x => x !== id)].slice(0, 8);
    setRecent(next);
    localStorage.setItem('cloudos_recent_apps', JSON.stringify(next));
    openApp(id);
    onClose();
  };

  return (
    <div className="start-menu slide-up" onMouseDown={e => e.stopPropagation()}>
      <div className="start-header">
        <div className="start-search-wrap">
          <span className="start-search-icon">🔍</span>
          <input
            ref={inputRef}
            className="start-search-input"
            placeholder="Search apps…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered.length > 0) launch(filtered[0].id);
            }}
          />
        </div>
      </div>

      {!search && recentApps.length > 0 && (
        <div className="start-recents">
          <div className="start-section-label">Recent</div>
          <div className="start-recent-grid">
            {recentApps.map(app => (
              <button key={app.id} onClick={() => launch(app.id)} title={app.label}>
                <span>{app.icon}</span>
                <strong>{app.label}</strong>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="start-categories">
        {categories.map(c => (
          <button key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>{c}</button>
        ))}
      </div>

      <div className="start-apps-section">
        <div className="start-section-label">All Apps</div>
        <div className="start-apps-list">
          {filtered.map(app => (
            <button key={app.id} className="start-app-row" onClick={() => launch(app.id)}>
              <span className="start-app-icon">{app.icon}</span>
              <div className="start-app-info">
                <div className="start-app-name">{app.label}</div>
                <div className="start-app-desc">{app.desc}</div>
              </div>
              <span className="start-app-cat">{app.category}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="start-empty">No apps match "{search}"</div>
          )}
        </div>
      </div>

      <div className="start-footer">
        {user?.role === 'admin' && (
          <button className="start-footer-btn" onClick={() => launch('admin')}>🔧 Admin Panel</button>
        )}
        <button className="start-footer-btn" onClick={() => launch('settings')}>⚙️ Settings</button>
      </div>
    </div>
  );
}
