export const APP_CATEGORIES = ['All', 'Games', 'Internet', 'Productivity', 'Development', 'System', 'Messaging'];

export const SYSTEM_APPS = [
  { appId: 'browser', label: 'Browser', icon: '🌐', category: 'Internet', pinned: true },
  { appId: 'files', label: 'Files', icon: '📁', category: 'System', pinned: true },
  { appId: 'appstore', label: 'App Store', icon: '🏪', category: 'System', pinned: true },
  { appId: 'chirp', label: 'Chirp', icon: '💬', category: 'Messaging', pinned: true },
  { appId: 'games', label: 'Games', icon: '🎮', category: 'Games', pinned: true },
  { appId: 'terminal', label: 'Terminal', icon: '🖥️', category: 'Development', pinned: true },
  { appId: 'code', label: 'Code', icon: '💻', category: 'Development' },
  { appId: 'settings', label: 'Settings', icon: '⚙️', category: 'System' },
  { appId: 'control', label: 'Control Center', icon: '🎛️', category: 'System' },
  { appId: 'health', label: 'Health Center', icon: '🫀', category: 'System', pinned: true },
  { appId: 'processes', label: 'Process Manager', icon: '📊', category: 'System' },
  { appId: 'downloads', label: 'Downloads', icon: '⬇️', category: 'System' },
  { appId: 'trash', label: 'Trash', icon: '🗑️', category: 'System' },
  { appId: 'profile', label: 'Profile', icon: '👤', category: 'System' },
  { appId: 'activity', label: 'Activity', icon: '🧭', category: 'System' },
  { appId: 'security', label: 'Security', icon: '🔐', category: 'System' },
  { appId: 'disk', label: 'Disk Utility', icon: '💽', category: 'System' },
  { appId: 'clipboard', label: 'Clipboard', icon: '📋', category: 'System' },
  { appId: 'doctor', label: 'Doctor', icon: '🩺', category: 'System' },
  { appId: 'packages', label: 'Packages', icon: '📦', category: 'Development' },
  { appId: 'container', label: 'Linux Workspace', icon: '🪟', category: 'Development' },
  { appId: 'network', label: 'Network', icon: '🛡️', category: 'System' },
  { appId: 'proxy', label: 'Proxy Inspector', icon: '🧪', category: 'System' },
  { appId: 'edge', label: 'Edge Node', icon: '📡', category: 'System' },
  { appId: 'weather', label: 'Weather', icon: '🌦️', category: 'Productivity' },
  { appId: 'monitor', label: 'Monitor', icon: '📈', category: 'System' },
  { appId: 'updates', label: 'Updates', icon: '🔄', category: 'System' },
  { appId: 'notes', label: 'Notes', icon: '🗒️', category: 'Productivity' },
  { appId: 'calculator', label: 'Calculator', icon: '🧮', category: 'Productivity' },
];

export const getDesktopApps = (installedApps = []) => {
  const custom = installedApps
    .filter((app) => !SYSTEM_APPS.some((system) => system.appId === app.appId))
    .map((app) => ({
      appId: app.appId,
      label: app.name,
      icon: app.icon || '📦',
      category: 'Productivity',
      url: app.url,
      type: app.type,
    }));
  return [...SYSTEM_APPS, ...custom];
};

export const getDefaultDesktopApps = (installedApps = []) => {
  const essentials = new Set(['browser', 'terminal', 'files', 'appstore']);
  return getDesktopApps(installedApps).filter((app) => essentials.has(app.appId));
};
