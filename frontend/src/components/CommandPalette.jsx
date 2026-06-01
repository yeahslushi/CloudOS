import React, { useEffect, useMemo, useState } from 'react';
import { APP_META, WORKSPACES } from './WindowManager';
import { api } from '../utils/api';
import './CommandPalette.css';

const COMMANDS = [
  { id: 'pkg', title: 'Open Package Center', subtitle: 'APT, Flatpak, gaming bundles', icon: '📦', action: ({ openApp }) => openApp('packages') },
  { id: 'games', title: 'Open Oxide Games', subtitle: 'HTML games marketplace and library', icon: '🎮', action: ({ openApp }) => openApp('games') },
  { id: 'gaming', title: 'Gaming Diagnostics', subtitle: 'GPU, Vulkan, GameMode, Wayland checks', icon: '🕹️', action: ({ openApp }) => openApp('packages', {}, { title: 'Package Center' }) },
  { id: 'vpn', title: 'Open Network & VPN', subtitle: 'Routes, presets, gateway status', icon: '🛡️', action: ({ openApp }) => openApp('network') },
  { id: 'proxy', title: 'Open Proxy Inspector', subtitle: 'Latency, cache, engines, blocked targets', icon: '🧪', action: ({ openApp }) => openApp('proxy') },
  { id: 'weather', title: 'Open Weather', subtitle: 'Narre Warren and worldwide forecasts', icon: '🌦️', action: ({ openApp }) => openApp('weather') },
  { id: 'edge', title: 'Open Edge Node', subtitle: 'Capacity, region, sessions, failover', icon: '📡', action: ({ openApp }) => openApp('edge') },
  { id: 'container', title: 'Start Linux Workspace', subtitle: 'Open the streamed Linux desktop', icon: '🐳', action: ({ openApp }) => openApp('container') },
  { id: 'store', title: 'Open App Store', subtitle: 'Built-ins and published apps', icon: '🏪', action: ({ openApp }) => openApp('appstore') },
  { id: 'health', title: 'Open Health Center', subtitle: 'Runtime, proxy, storage, workspace checks', icon: '🫀', action: ({ openApp }) => openApp('health') },
  { id: 'security', title: 'Open Security Center', subtitle: 'Sessions, permissions, isolation', icon: '🔐', action: ({ openApp }) => openApp('security') },
  { id: 'disk', title: 'Open Disk Utility', subtitle: 'Storage, cleanup, index', icon: '💽', action: ({ openApp }) => openApp('disk') },
  { id: 'doctor', title: 'Open Workspace Doctor', subtitle: 'Repair runtime issues', icon: '🩺', action: ({ openApp }) => openApp('doctor') },
  { id: 'activity', title: 'Open Activity Timeline', subtitle: 'OS event history', icon: '🧭', action: ({ openApp }) => openApp('activity') },
  { id: 'clipboard', title: 'Open Clipboard', subtitle: 'Clipboard history', icon: '📋', action: ({ openApp }) => openApp('clipboard') },
  { id: 'empty-trash', title: 'Empty Trash', subtitle: 'Cleanup disk space', icon: '🗑️', action: async () => api.cleanupDisk('trash') },
  { id: 'rebuild-index', title: 'Rebuild File Index', subtitle: 'Refresh global search', icon: '🔎', action: async () => api.rebuildFileIndex() },
  { id: 'restart-workspace', title: 'Restart Linux Workspace', subtitle: 'Stop and start the container', icon: '🐳', action: async () => { await api.stopContainer(); await api.startContainer(); } },
  { id: 'run-health', title: 'Run Health Check', subtitle: 'Open latest Health Center report', icon: '🫀', action: ({ openApp }) => openApp('health') },
];

export default function CommandPalette({ open, onClose, openApp, switchWorkspace }) {
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState([]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setRemote([]); return undefined; }
    const timer = setTimeout(() => {
      api.globalSearch(q).then(res => setRemote(res.results || [])).catch(() => setRemote([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const items = useMemo(() => {
    const appItems = Object.entries(APP_META).map(([id, meta]) => ({
      id: `app:${id}`,
      title: `Open ${meta.title}`,
      subtitle: 'Application',
      icon: meta.icon,
      action: () => openApp(id),
    }));
    const workspaceItems = WORKSPACES.map(ws => ({
      id: `ws:${ws.id}`,
      title: `Switch to ${ws.name}`,
      subtitle: 'Workspace',
      icon: '▦',
      action: () => switchWorkspace(ws.id),
    }));
    const searchItems = [
      {
        id: 'search-packages',
        title: `Search packages for "${query || 'gaming'}"`,
        subtitle: 'Package Center',
        icon: '🔎',
        action: () => openApp('packages'),
      },
      {
        id: 'web-search',
        title: `Search web for "${query || 'OxideOS'}"`,
        subtitle: 'Browser',
        icon: '🌐',
        action: () => openApp('browser'),
      },
    ];
    const remoteItems = remote.map(item => ({
      id: `remote:${item.type}:${item.title}:${item.path || item.url || item.appId || item.username}`,
      title: item.title,
      subtitle: `${item.type} · ${item.subtitle || ''}`,
      icon: item.icon || (item.type === 'file' ? '📄' : item.type === 'folder' ? '📁' : '🔎'),
      action: () => {
        if (item.appId) openApp(item.appId);
        else if (item.path) openApp(item.path.endsWith('.cld') ? 'package-installer' : 'files', item.path.endsWith('.cld') ? { packagePath: item.path } : { initialPath: item.type === 'folder' ? item.path : '/' }, { multiInstance: true });
        else if (item.url) openApp('browser', { url: item.url });
        else if (item.username) openApp('chirp');
      },
    }));
    const all = [...remoteItems, ...COMMANDS.map(c => ({ ...c, action: () => c.action({ openApp, switchWorkspace }) })), ...appItems, ...workspaceItems, ...searchItems];
    const q = query.toLowerCase().trim();
    if (!q) return all.slice(0, 18);
    return all.filter(item => `${item.title} ${item.subtitle}`.toLowerCase().includes(q)).slice(0, 24);
  }, [openApp, query, switchWorkspace, remote]);

  if (!open) return null;

  const run = (item) => {
    item.action();
    onClose();
  };

  return (
    <div className="cmd-overlay" onMouseDown={onClose}>
      <div className="cmd-panel" onMouseDown={e => e.stopPropagation()}>
        <div className="cmd-input-wrap">
          <span>⌘</span>
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter' && items[0]) run(items[0]);
          }} placeholder="Run command, open app, search packages..." />
        </div>
        <div className="cmd-results">
          {items.map(item => (
            <button key={item.id} onClick={() => run(item)}>
              <span className="cmd-icon">{item.icon}</span>
              <span><strong>{item.title}</strong><em>{item.subtitle}</em></span>
            </button>
          ))}
          {!items.length && <div className="cmd-empty">No matching command.</div>}
        </div>
      </div>
    </div>
  );
}
