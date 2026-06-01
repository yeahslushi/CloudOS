import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useWM, WMProvider } from './WindowManager';
import { useApp } from '../App';
import Taskbar from './Taskbar';
import WindowFrame from './WindowFrame';
import ContextMenu from './ContextMenu';
import NotificationCenter from './NotificationCenter';
import CommandPalette from './CommandPalette';
import { getMainSocket } from '../utils/socket';
import { getDefaultDesktopApps } from '../lib/state/appRegistry';
import { api } from '../utils/api';
import './Desktop.css';

export const WALLPAPERS = {
  default: 'radial-gradient(circle at 20% 18%, rgba(45,212,191,0.22) 0 16%, transparent 34%), linear-gradient(135deg, #07111f 0%, #111827 45%, #070a12 100%)',
  hypr:    'radial-gradient(circle at 75% 20%, rgba(244,114,182,0.18) 0 15%, transparent 35%), radial-gradient(circle at 15% 80%, rgba(45,212,191,0.22) 0 18%, transparent 38%), linear-gradient(135deg, #09090b 0%, #101827 50%, #0f172a 100%)',
  aurora:  'linear-gradient(135deg, #0d1b2a 0%, #1b4332 40%, #081c15 100%)',
  sunset:  'linear-gradient(135deg, #1a1a2e 0%, #3d0c02 50%, #0f3460 100%)',
  ocean:   'linear-gradient(135deg, #023e8a 0%, #0096c7 50%, #00b4d8 100%)',
  forest:  'linear-gradient(135deg, #1b4332 0%, #2d6a4f 50%, #081c15 100%)',
  midnight:'linear-gradient(135deg, #0a0a0a 0%, #1a1a3e 50%, #0d0020 100%)',
  rose:    'linear-gradient(135deg, #2d0036 0%, #630330 50%, #1a0014 100%)',
};

function DesktopInner() {
  const { windows, allWindows, openApp, bringToFront, activeWorkspace, switchWorkspace, workspaces } = useWM();
  const { user } = useApp();
  const [ctxMenu, setCtxMenu]         = useState(null);
  const [selectedIcon, setSelectedIcon] = useState(null);
  const [wallpaper, setWallpaper]     = useState(localStorage.getItem('cloudos_wallpaper') || 'default');
  const [notifications, setNotifications] = useState([]);
  const [time, setTime] = useState(new Date());
  const [showOverview, setShowOverview] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [desktopFiles, setDesktopFiles] = useState([]);
  const [weather, setWeather] = useState(null);
  const desktopRef = useRef(null);
  const desktopIcons = getDefaultDesktopApps(user?.installedApps).map((app) => ({
    id: app.appId,
    label: app.label,
    icon: app.icon,
    url: app.url,
  }));

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadDesktopFiles = useCallback(() => {
    api.listFiles('/Desktop').then(res => setDesktopFiles(res.files || [])).catch(() => {});
  }, []);

  useEffect(() => { loadDesktopFiles(); }, [loadDesktopFiles]);

  useEffect(() => {
    let mounted = true;
    api.getWeather().then(r => mounted && setWeather(r)).catch(() => {});
    return () => { mounted = false; };
  }, []);

  // Listen for wallpaper changes from settings
  useEffect(() => {
    const handler = () => setWallpaper(localStorage.getItem('cloudos_wallpaper') || 'default');
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  // Socket events → notifications
  useEffect(() => {
    const socket = getMainSocket();
    socket.on('container:app-installed', ({ desktop }) => {
      pushNotification({
        icon: '🐳', title: 'New App Installed',
        body: `${desktop.replace('.desktop','')} is now available in your Container.`,
      });
    });
    socket.on('os:notification', ({ notification }) => {
      pushNotification({ icon: notification.icon, title: notification.title, body: notification.body });
    });
    return () => {
      socket.off('container:app-installed');
      socket.off('os:notification');
    };
  }, []);

  const pushNotification = useCallback((n) => {
    const id = Date.now();
    setNotifications(ns => [{ ...n, id }, ...ns].slice(0, 8));
    setTimeout(() => setNotifications(ns => ns.filter(x => x.id !== id)), 5000);
  }, []);

  useEffect(() => {
    const hide = (e) => {
      if (!e.target.closest('.context-menu')) setCtxMenu(null);
      if (!e.target.closest('.desktop-icon'))  setSelectedIcon(null);
    };
    window.addEventListener('mousedown', hide);
    return () => window.removeEventListener('mousedown', hide);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setShowOverview(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowPalette(v => !v);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === ' ') {
        e.preventDefault();
        setShowOverview(v => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleDesktopRightClick = (e) => {
    if (e.target !== desktopRef.current && !e.target.classList.contains('desktop-surface')) return;
    e.preventDefault();
    setCtxMenu({
      x: e.clientX, y: e.clientY,
      items: [
        { label: '🖥️  Open Terminal',   action: () => openApp('terminal') },
        { label: '📁  Open Files',       action: () => openApp('files') },
        { label: '🗑️  Open Trash',       action: () => openApp('trash') },
        { label: '🌐  Open Browser',     action: () => openApp('browser') },
        { label: '🎮  Oxide Games',      action: () => openApp('games') },
        { label: '💻  Open Code',        action: () => openApp('code') },
        { label: '📦  Package Center',   action: () => openApp('packages') },
        { label: '🛡️  Network & VPN',    action: () => openApp('network') },
        { separator: true },
        { label: '▦  Window Overview',   action: () => setShowOverview(true) },
        { label: '⌘  Command Palette',   action: () => setShowPalette(true) },
        { label: '🔄  Refresh Desktop',  action: () => loadDesktopFiles() },
        { label: '📈  System Monitor',    action: () => openApp('monitor') },
        { label: '⚙️  Settings',         action: () => openApp('settings') },
      ],
    });
  };

  const openDesktopFile = async (file) => {
    if (file.type === 'directory') return openApp('files', { initialPath: file.path }, { multiInstance: true, title: file.name, icon: '📁' });
    const ext = file.extension?.toLowerCase();
    if (ext === 'cld') return openApp('package-installer', { packagePath: file.path }, { multiInstance: true, title: file.name, icon: '☁️' });
    if (['txt','md','json','js','jsx','ts','tsx','css','html','log'].includes(ext) || !ext) {
      const { content } = await api.readFile(file.path);
      return openApp('editor', { initialPath: file.path, initialContent: content }, { multiInstance: true, title: file.name, icon: '📝' });
    }
    if (['png','jpg','jpeg','gif','webp','svg','pdf'].includes(ext)) {
      return openApp('files', { initialPath: '/Desktop' }, { multiInstance: true, title: 'File Preview', icon: '📁' });
    }
    return openApp('files', { initialPath: '/Desktop' }, { multiInstance: true, title: 'File Inspector', icon: '📄' });
  };

  const uploadToDesktop = async (e) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (!dropped.length) return;
    const fd = new FormData();
    fd.append('uploadPath', '/Desktop');
    dropped.forEach(file => fd.append('files', file));
    await fetch('/api/files/upload', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('cloudos_token')}` }, body: fd }).catch(() => {});
    loadDesktopFiles();
  };

  const handleIconRightClick = (e, icon) => {
    e.preventDefault(); e.stopPropagation();
    setSelectedIcon(icon.id);
    setCtxMenu({
      x: e.clientX, y: e.clientY,
      items: [
        { label: `▶  Open ${icon.label}`, action: () => openApp(icon.id) },
        { separator: true },
        { label: '📌  Pin to Taskbar', action: () => {} },
      ],
    });
  };

  const bg = WALLPAPERS[wallpaper] || WALLPAPERS.default;

  return (
    <div className="desktop" style={{ background: bg }}>
      {/* Subtle grid overlay for depth */}
      <div className="desktop-grid-overlay" />

      <div
        ref={desktopRef}
        className="desktop-surface"
        onContextMenu={handleDesktopRightClick}
        onDragOver={e => e.preventDefault()}
        onDrop={uploadToDesktop}
        onMouseDown={() => { setSelectedIcon(null); setCtxMenu(null); }}
      >
        {/* Desktop icons */}
        <div className="desktop-icons">
          {desktopFiles.map(file => (
            <div
              key={file.path}
              className={`desktop-icon ${selectedIcon === file.path ? 'selected' : ''}`}
              onDoubleClick={() => openDesktopFile(file)}
              onMouseDown={e => { e.stopPropagation(); setSelectedIcon(file.path); }}
              onContextMenu={e => {
                e.preventDefault(); e.stopPropagation();
                setCtxMenu({ x: e.clientX, y: e.clientY, items: [
                  { label: `▶  Open ${file.name}`, action: () => openDesktopFile(file) },
                  { separator: true },
                  { label: '👁️  Open with Preview', action: () => openApp('preview', { path: file.path }, { multiInstance: true, title: file.name, icon: '👁️' }) },
                  { label: '📝  Open with Editor', action: async () => {
                    const { content } = await api.readFile(file.path);
                    openApp('editor', { initialPath: file.path, initialContent: content }, { multiInstance: true, title: file.name, icon: '📝' });
                  }},
                  { label: '💻  Open in Code', action: () => openApp('code', { initialPath: file.path }, { multiInstance: true }) },
                  { label: '☁️  Package Installer', action: () => openApp('package-installer', { packagePath: file.path }, { multiInstance: true, title: file.name, icon: '☁️' }) },
                  { label: '📁  Show in Files', action: () => openApp('files', { initialPath: '/Desktop' }) },
                ]});
              }}
            >
              <div className="desktop-icon-img">{file.type === 'directory' ? '📁' : file.extension === 'cld' ? '☁️' : '📄'}</div>
              <div className="desktop-icon-label">{file.name}</div>
            </div>
          ))}
          {desktopIcons.map(icon => (
            <div
              key={icon.id}
              className={`desktop-icon ${selectedIcon === icon.id ? 'selected' : ''}`}
              onDoubleClick={() => openApp(icon.id, icon.url ? { url: icon.url } : {})}
              onMouseDown={e => { e.stopPropagation(); setSelectedIcon(icon.id); }}
              onContextMenu={e => handleIconRightClick(e, icon)}
            >
              <div className="desktop-icon-img">{icon.icon}</div>
              <div className="desktop-icon-label">{icon.label}</div>
            </div>
          ))}
        </div>

        {windows.length === 0 && (
          <div className="desktop-widgets">
            <div className="desktop-clock-widget">
              <strong>{time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
              <span>{time.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
            </div>
            <div className="desktop-weather-widget">
              <div>
                <span>Narre Warren</span>
                <strong>{Math.round(weather?.current?.temperature_2m ?? 0)}°C</strong>
                <em>{weather?.current?.summary || 'Weather'}</em>
              </div>
              <button onClick={() => openApp('weather')}>Open</button>
            </div>
            <div className="desktop-system-widget">
              <div>
                <span>OxideOS Linux</span>
                <strong>{user?.username || 'user'}@workspace</strong>
              </div>
              <button onClick={() => openApp('code')}>Code</button>
              <button onClick={() => openApp('terminal')}>Shell</button>
              <button onClick={() => openApp('network')}>Route</button>
            </div>
          </div>
        )}

        {/* Windows */}
        {windows.map(win => (
          <WindowFrame key={win.id} win={win} />
        ))}

        {showOverview && (
          <div className="desktop-overview" onMouseDown={() => setShowOverview(false)}>
            <div className="overview-panel" onMouseDown={e => e.stopPropagation()}>
              <div className="overview-head">
                <div>
                  <strong>Window Overview</strong>
                  <span>Ctrl+Space toggles overview</span>
                </div>
                <button onClick={() => setShowOverview(false)}>Close</button>
              </div>
              <div className="overview-workspaces">
                {workspaces.map(ws => (
                  <button key={ws.id} className={activeWorkspace === ws.id ? 'active' : ''} onClick={() => switchWorkspace(ws.id)}>
                    <strong>{ws.name}</strong>
                    <span>{allWindows.filter(w => (w.workspace ?? 0) === ws.id).length} windows</span>
                  </button>
                ))}
              </div>
              <div className="overview-grid">
                {allWindows.length === 0 && <div className="overview-empty">No windows are open.</div>}
                {allWindows.map(win => (
                  <button key={win.id} className="overview-window" onClick={() => { switchWorkspace(win.workspace ?? 0); bringToFront(win.id); setShowOverview(false); }}>
                    <span className="overview-icon">{win.icon}</span>
                    <strong>{win.title}</strong>
                    <em>{workspaces.find(ws => ws.id === (win.workspace ?? 0))?.name}</em>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <CommandPalette
          open={showPalette}
          onClose={() => setShowPalette(false)}
          openApp={openApp}
          switchWorkspace={switchWorkspace}
        />
      </div>

      <Taskbar pushNotification={pushNotification} />

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x} y={ctxMenu.y}
          items={ctxMenu.items}
          onClose={() => setCtxMenu(null)}
        />
      )}

      <NotificationCenter notifications={notifications} onDismiss={(id) =>
        setNotifications(ns => ns.filter(n => n.id !== id))
      } />
    </div>
  );
}

export default function Desktop() {
  return (
    <WMProvider>
      <DesktopInner />
    </WMProvider>
  );
}
