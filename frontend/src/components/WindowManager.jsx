import React, { createContext, useContext, useState, useCallback, useRef } from 'react';

const WMContext = createContext(null);
export const useWM = () => useContext(WMContext);

let nextId = 1;

export const APP_META = {
  terminal:   { title: 'Terminal',         icon: '🖥️',  defaultSize: { w: 720, h: 460 }, minSize: { w: 400, h: 250 } },
  browser:    { title: 'Browser',          icon: '🌐',  defaultSize: { w: 1050, h: 680 }, minSize: { w: 500, h: 400 } },
  files:      { title: 'File Manager',     icon: '📁',  defaultSize: { w: 780, h: 520 }, minSize: { w: 420, h: 300 } },
  editor:     { title: 'Text Editor',      icon: '📝',  defaultSize: { w: 820, h: 580 }, minSize: { w: 420, h: 300 } },
  calculator: { title: 'Calculator',       icon: '🧮',  defaultSize: { w: 320, h: 500 }, minSize: { w: 280, h: 420 } },
  settings:   { title: 'Settings',         icon: '⚙️',  defaultSize: { w: 680, h: 500 }, minSize: { w: 500, h: 360 } },
  appstore:   { title: 'App Store',        icon: '🏪',  defaultSize: { w: 720, h: 540 }, minSize: { w: 500, h: 380 } },
  chirp:      { title: 'Chirp',            icon: '💬',  defaultSize: { w: 880, h: 620 }, minSize: { w: 560, h: 420 } },
  admin:      { title: 'Admin Panel',      icon: '🔧',  defaultSize: { w: 840, h: 580 }, minSize: { w: 600, h: 420 } },
  container:  { title: 'My Container',     icon: '🐳',  defaultSize: { w: 860, h: 600 }, minSize: { w: 600, h: 440 } },
  notes:      { title: 'Notes',            icon: '🗒️', defaultSize: { w: 760, h: 520 }, minSize: { w: 420, h: 300 } },
  monitor:    { title: 'System Monitor',   icon: '📈', defaultSize: { w: 820, h: 560 }, minSize: { w: 560, h: 380 } },
  code:       { title: 'Code Workspace',   icon: '💻', defaultSize: { w: 1040, h: 680 }, minSize: { w: 720, h: 460 } },
  network:    { title: 'Network & VPN',    icon: '🛡️', defaultSize: { w: 760, h: 560 }, minSize: { w: 560, h: 400 } },
  updates:    { title: 'Update Center',    icon: '🔄', defaultSize: { w: 760, h: 560 }, minSize: { w: 560, h: 400 } },
  packages:   { title: 'Package Center',   icon: '📦', defaultSize: { w: 1000, h: 680 }, minSize: { w: 720, h: 460 } },
  games:      { title: 'Oxide Games',      icon: '🎮', defaultSize: { w: 1080, h: 720 }, minSize: { w: 760, h: 500 } },
  'package-installer': { title: 'Package Installer', icon: '☁️', defaultSize: { w: 660, h: 560 }, minSize: { w: 500, h: 380 } },
  control:    { title: 'Control Center',    icon: '🎛️', defaultSize: { w: 760, h: 620 }, minSize: { w: 520, h: 420 } },
  processes:  { title: 'Process Manager',   icon: '📊', defaultSize: { w: 860, h: 620 }, minSize: { w: 560, h: 420 } },
  trash:      { title: 'Trash',             icon: '🗑️', defaultSize: { w: 680, h: 520 }, minSize: { w: 480, h: 360 } },
  downloads:  { title: 'Downloads',         icon: '⬇️', defaultSize: { w: 720, h: 520 }, minSize: { w: 480, h: 360 } },
  profile:    { title: 'User Profile',      icon: '👤', defaultSize: { w: 640, h: 560 }, minSize: { w: 460, h: 380 } },
  activity:   { title: 'Activity Timeline', icon: '🧭', defaultSize: { w: 760, h: 560 }, minSize: { w: 480, h: 360 } },
  security:   { title: 'Security Center',   icon: '🔐', defaultSize: { w: 760, h: 560 }, minSize: { w: 500, h: 380 } },
  health:     { title: 'Health Center',     icon: '🫀', defaultSize: { w: 900, h: 660 }, minSize: { w: 560, h: 420 } },
  proxy:      { title: 'Proxy Inspector',   icon: '🧪', defaultSize: { w: 860, h: 620 }, minSize: { w: 560, h: 420 } },
  weather:    { title: 'Weather',           icon: '🌦️', defaultSize: { w: 620, h: 560 }, minSize: { w: 420, h: 360 } },
  edge:       { title: 'Edge Node',         icon: '📡', defaultSize: { w: 720, h: 540 }, minSize: { w: 460, h: 360 } },
  disk:       { title: 'Disk Utility',      icon: '💽', defaultSize: { w: 680, h: 520 }, minSize: { w: 460, h: 360 } },
  clipboard:  { title: 'Clipboard',         icon: '📋', defaultSize: { w: 620, h: 520 }, minSize: { w: 420, h: 340 } },
  doctor:     { title: 'Workspace Doctor',  icon: '🩺', defaultSize: { w: 720, h: 540 }, minSize: { w: 460, h: 360 } },
  preview:    { title: 'Preview',           icon: '👁️', defaultSize: { w: 760, h: 600 }, minSize: { w: 420, h: 320 } },
};

export const WORKSPACES = [
  { id: 0, name: 'Main' },
  { id: 1, name: 'Dev' },
  { id: 2, name: 'Web' },
  { id: 3, name: 'Admin' },
];

export function WMProvider({ children }) {
  const [allWindows, setAllWindows] = useState(() => {
    try {
      return (JSON.parse(localStorage.getItem('cloudos_session_windows') || '[]') || []).map(w => ({ ...w, minimized: false }));
    } catch { return []; }
  });
  const [activeId, setActiveId] = useState(null);
  const [activeWorkspace, setActiveWorkspace] = useState(() => Number(localStorage.getItem('cloudos_session_workspace') || 0));
  const zCounter = useRef(100);

  const windows = allWindows.filter(w => w.workspace === activeWorkspace);

  React.useEffect(() => {
    localStorage.setItem('cloudos_session_windows', JSON.stringify(allWindows.filter(w => !['package-installer'].includes(w.appType)).slice(-20)));
  }, [allWindows]);

  React.useEffect(() => {
    localStorage.setItem('cloudos_session_workspace', String(activeWorkspace));
  }, [activeWorkspace]);

  const getCenter = (w, h) => ({
    x: Math.max(20, (window.innerWidth  - w) / 2 + (Math.random() - 0.5) * 100),
    y: Math.max(20, (window.innerHeight - h - 48) / 2 + (Math.random() - 0.5) * 80),
  });

  const openApp = useCallback((appType, props = {}, customMeta = {}) => {
    // Single-instance apps: focus if already open
    const existing = allWindows.find(w => w.appType === appType && !customMeta.multiInstance);
    if (existing) {
      setActiveWorkspace(existing.workspace ?? 0);
      bringToFront(existing.id);
      return existing.id;
    }
    const meta = { ...(APP_META[appType] || {}), ...customMeta };
    const size = meta.defaultSize || { w: 720, h: 500 };
    const pos  = getCenter(size.w, size.h);
    const id   = nextId++;
    zCounter.current += 1;
    const win = {
      id, appType,
      title: meta.title || customMeta.title || appType,
      icon:  meta.icon  || customMeta.icon  || '📦',
      x: pos.x, y: pos.y,
      w: size.w, h: size.h,
      minW: meta.minSize?.w || 220,
      minH: meta.minSize?.h || 160,
      minimized: false, maximized: false,
      prevBounds: null, zIndex: zCounter.current,
      workspace: activeWorkspace,
      props,
    };
    setAllWindows(ws => [...ws, win]);
    setActiveId(id);
    return id;
  }, [allWindows, activeWorkspace]);

  const closeWindow = useCallback((id) => {
    setAllWindows(ws => ws.filter(w => w.id !== id));
    setActiveId(prev => prev === id ? null : prev);
  }, []);

  const bringToFront = useCallback((id) => {
    zCounter.current += 1;
    setAllWindows(ws => ws.map(w => w.id === id ? { ...w, zIndex: zCounter.current, minimized: false } : w));
    setActiveId(id);
  }, []);

  const minimizeWindow = useCallback((id) => {
    setAllWindows(ws => ws.map(w => w.id === id ? { ...w, minimized: true } : w));
    setActiveId(prev => prev === id ? null : prev);
  }, []);

  const maximizeWindow = useCallback((id) => {
    setAllWindows(ws => ws.map(w => {
      if (w.id !== id) return w;
      if (w.maximized) return { ...w, maximized: false, ...(w.prevBounds || {}) };
      return { ...w, maximized: true, prevBounds: { x: w.x, y: w.y, w: w.w, h: w.h } };
    }));
  }, []);

  const updateWindow = useCallback((id, updates) => {
    setAllWindows(ws => ws.map(w => w.id === id ? { ...w, ...updates } : w));
  }, []);

  const switchWorkspace = useCallback((workspace) => {
    setActiveWorkspace(workspace);
    setActiveId(null);
  }, []);

  const moveWindowToWorkspace = useCallback((id, workspace) => {
    setAllWindows(ws => ws.map(w => w.id === id ? { ...w, workspace, minimized: false } : w));
    setActiveWorkspace(workspace);
    setActiveId(id);
  }, []);

  return (
    <WMContext.Provider value={{
      windows, allWindows, activeId, activeWorkspace, workspaces: WORKSPACES,
      openApp, closeWindow, bringToFront, minimizeWindow, maximizeWindow, updateWindow,
      switchWorkspace, moveWindowToWorkspace,
      appMeta: APP_META,
    }}>
      {children}
    </WMContext.Provider>
  );
}
