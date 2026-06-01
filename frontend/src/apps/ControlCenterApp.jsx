import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { useApp } from '../App';
import { useWM } from '../components/WindowManager';
import './ControlCenterApp.css';

export default function ControlCenterApp() {
  const { user, logout, theme, updateTheme } = useApp();
  const { openApp } = useWM();
  const [health, setHealth] = useState(null);
  const [profile, setProfile] = useState(null);
  const [proxy, setProxy] = useState(localStorage.getItem('cloudos_browser_proxy') || '');

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
    api.getOsProfile().then(setProfile).catch(() => {});
  }, []);

  const saveProxy = () => {
    localStorage.setItem('cloudos_browser_proxy', proxy);
    window.dispatchEvent(new CustomEvent('cloudos:browser-proxy-change', { detail: { proxy } }));
  };

  const storage = profile?.storage;
  const quota = profile?.profile?.storageQuota || user?.storageQuota || 1073741824;
  const used = storage?.total || user?.storageUsed || 0;

  return (
    <div className="control-center-app">
      <header>
        <div><h2>Control Center</h2><p>{user?.username}@cloudos</p></div>
        <button className="btn btn-danger btn-sm" onClick={logout}>Sign out</button>
      </header>
      <div className="cc-grid">
        <button onClick={() => updateTheme(theme === 'dark' ? 'light' : 'dark')}><span>{theme === 'dark' ? '🌙' : '☀️'}</span><strong>Theme</strong><em>{theme}</em></button>
        <button onClick={() => openApp('network')}><span>🛡️</span><strong>Network</strong><em>{proxy ? 'Proxy routed' : 'Direct'}</em></button>
        <button onClick={() => openApp('container')}><span>🪟</span><strong>Linux</strong><em>Workspace</em></button>
        <button onClick={() => openApp('updates')}><span>🔄</span><strong>Updates</strong><em>Health</em></button>
        <button onClick={() => openApp('processes')}><span>📊</span><strong>Processes</strong><em>Manager</em></button>
        <button onClick={() => openApp('downloads')}><span>⬇️</span><strong>Downloads</strong><em>Browser files</em></button>
      </div>
      <section>
        <label>Browser proxy route</label>
        <div className="cc-row"><input value={proxy} onChange={e => setProxy(e.target.value)} placeholder="http://proxy:8080 or socks5://..." /><button onClick={saveProxy}>Apply</button></div>
      </section>
      <section>
        <label>Volume</label><input type="range" min="0" max="100" defaultValue="72" />
        <label>Brightness</label><input type="range" min="30" max="100" defaultValue="86" />
      </section>
      <section>
        <label>Storage</label>
        <progress max={quota} value={used} />
        <p>{fmt(used)} used of {fmt(quota)} · {storage?.files || 0} files · {storage?.directories || 0} folders</p>
      </section>
      <footer>{health ? `Server uptime ${Math.round(health.uptime)}s · ${health.node?.region || 'node'}` : 'Loading health...'}</footer>
    </div>
  );
}

const fmt = (b) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b/1024).toFixed(1)} KB` : b < 1073741824 ? `${(b/1048576).toFixed(1)} MB` : `${(b/1073741824).toFixed(2)} GB`;
