import React, { useState, useEffect, useRef } from 'react';
import { api } from '../utils/api';
import { getMainSocket } from '../utils/socket';
import './ContainerApp.css';

export default function ContainerApp() {
  const [status, setStatus]       = useState('stopped'); // stopped | starting | running | error
  const [info, setInfo]           = useState(null);
  const [guiApps, setGuiApps]     = useState([]);
  const [catalog, setCatalog]     = useState([]);
  const [aptInput, setAptInput]   = useState('');
  const [installing, setInstalling] = useState(false);
  const [installLog, setInstallLog] = useState('');
  const [tab, setTab]             = useState('overview'); // overview | apps | terminal
  const [desktopMode, setDesktopMode] = useState(localStorage.getItem('cloudos_desktop_stream') || 'xpra');
  const logRef = useRef(null);

  useEffect(() => {
    // Check container status on mount
    api.get('/container/status').then(d => {
      setStatus(d.status === 'running' ? 'running' : 'stopped');
      if (d.status === 'running') setInfo(d);
    }).catch(() => {});
    api.get('/container/catalog').then(d => setCatalog(d.apps || [])).catch(() => {});

    // Listen for newly installed GUI apps (from container webhook)
    const socket = getMainSocket();
    socket.on('container:app-installed', ({ desktop }) => {
      appendLog(`\n✓ New app detected: ${desktop} — refreshing app list…`);
      loadGuiApps();
    });
    return () => socket.off('container:app-installed');
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [installLog]);

  const appendLog = (text) => setInstallLog(l => l + text);

  const startContainer = async () => {
    setStatus('starting'); setInstallLog('');
    appendLog('Starting your personal container…\n');
    try {
      const token = localStorage.getItem('cloudos_token') || '';
      const d = await api.post('/container/start', { token });
      setInfo(d); setStatus('running');
      appendLog(`✓ Container started!\n  VNC URL: ${d.vncUrl}\n`);
      loadGuiApps();
    } catch (e) {
      setStatus('error'); appendLog(`✗ Error: ${e.message}\n`);
    }
  };

  const stopContainer = async () => {
    if (!confirm('Stop your container? Running apps will be closed.')) return;
    await api.post('/container/stop', {});
    setStatus('stopped'); setInfo(null); setGuiApps([]);
    setInstallLog('Container stopped.\n');
  };

  const loadGuiApps = async () => {
    try {
      const { apps } = await api.get('/container/apps');
      setGuiApps(apps || []);
    } catch {}
  };

  const installPackage = async (e) => {
    e.preventDefault();
    const pkg = aptInput.trim(); if (!pkg) return;
    setInstalling(true); setInstallLog('');
    appendLog(`$ apt-get install -y ${pkg}\n\n`);
    try {
      const packages = pkg.split(/\s+/).filter(Boolean);
      const result = await api.post('/container/install', { packages });
      appendLog(`Installed: ${(result.installed || packages).join(', ')}\n`);
      appendLog(`\n\n✓ Done! Refreshing app list…\n`);
      await loadGuiApps();
    } catch (e) {
      appendLog(`\n✗ Install failed: ${e.message}\n`);
    } finally {
      setInstalling(false); setAptInput('');
    }
  };

  const installBundle = async (item) => {
    setInstalling(true); setInstallLog('');
    appendLog(`$ cloudos install ${item.id}\n\n`);
    appendLog(`${item.description}\n\n`);
    try {
      const result = await api.post('/container/install', { appId: item.id });
      appendLog(`Installed packages: ${(result.installed || []).join(', ') || 'none'}\n`);
      if (result.optionalInstalled?.length) appendLog(`Optional packages: ${result.optionalInstalled.join(', ')}\n`);
      if (result.flatpakInstalled?.length) appendLog(`Flatpaks: ${result.flatpakInstalled.join(', ')}\n`);
      appendLog('\n✓ Bundle ready. Refreshing app list...\n');
      await loadGuiApps();
    } catch (e) {
      appendLog(`\n✗ Bundle failed: ${e.message}\n`);
    } finally {
      setInstalling(false);
    }
  };

  const launchGuiApp = async (app) => {
    try {
      const result = await api.post('/container/launch-app', { exec: app.exec });
      appendLog(`\n▶ Launched: ${app.name}${result.log ? `\n  Log: ${result.log}` : ''}\n  Opening live desktop view…\n`);
      setDesktopMode('xpra');
      localStorage.setItem('cloudos_desktop_stream', 'xpra');
      setTab('overview');
    } catch (e) {
      appendLog(`\n✗ Launch failed: ${e.message}\n`);
    }
  };

  const POPULAR_PKGS = [
    { name: 'Chromium',      pkg: 'chromium',          icon: '🌐' },
    { name: 'Flatpak',       pkg: 'flatpak xdg-desktop-portal xdg-desktop-portal-gtk', icon: '📦' },
    { name: 'Audio Tools',   pkg: 'pulseaudio pavucontrol', icon: '🔊' },
    { name: 'Steam Link',    pkg: 'steamlink',         icon: '🎮' },
    { name: 'Firefox',       pkg: 'firefox-esr',       icon: '🦊' },
    { name: 'VLC',           pkg: 'vlc',               icon: '🎬' },
    { name: 'GIMP',          pkg: 'gimp',              icon: '🎨' },
    { name: 'Gedit',         pkg: 'gedit',             icon: '📝' },
    { name: 'LibreOffice',   pkg: 'libreoffice',       icon: '📊' },
    { name: 'Inkscape',      pkg: 'inkscape',          icon: '✏️' },
    { name: 'Audacity',      pkg: 'audacity',          icon: '🎵' },
    { name: 'Thunderbird',   pkg: 'thunderbird',       icon: '📧' },
    { name: 'htop',          pkg: 'htop',              icon: '📊' },
    { name: 'neofetch',      pkg: 'neofetch',          icon: '💻' },
    { name: 'Python 3',      pkg: 'python3 python3-pip',icon: '🐍' },
  ];

  return (
    <div className="container-app">
      <div className="container-sidebar">
        <div className="container-logo">🐳</div>
        <div className="container-sidebar-title">My Container</div>
        <div className={`container-status-badge ${status}`}>
          {status === 'running' ? '● Running' : status === 'starting' ? '◌ Starting…' : status === 'error' ? '✗ Error' : '○ Stopped'}
        </div>
        <div style={{ height: 16 }} />
        {['overview','apps','install'].map(t => (
          <button key={t} className={`container-nav-btn ${tab===t?'active':''}`} onClick={() => setTab(t)}>
            {t==='overview'?'📊':t==='apps'?'🖥️':'📦'} {t.charAt(0).toUpperCase()+t.slice(1)}
          </button>
        ))}
        <div style={{ flex:1 }} />
        {status === 'running'
          ? <button className="btn btn-danger btn-sm" onClick={stopContainer}>Stop</button>
          : <button className="btn btn-primary btn-sm" onClick={startContainer} disabled={status==='starting'}>
              {status==='starting'?'Starting…':'Start Container'}
            </button>}
      </div>

      <div className="container-content">
        {/* ── OVERVIEW ── */}
        {tab === 'overview' && (
          <div className="container-section">
            <h2>Container Overview</h2>
            {status === 'stopped' && (
              <div className="container-welcome">
                <div style={{fontSize:56,marginBottom:16}}>🐳</div>
                <h3>Your Personal Linux Container</h3>
                <p>Each user gets a dedicated Debian gaming/workstation container with:</p>
                <ul>
                  <li>🔒 Isolated Docker runtime with persistent home storage</li>
                  <li>📦 APT, Flatpak, Flathub, Firefox, Sober, Heroic, and tooling bundles</li>
                  <li>🖥️ Xpra audio desktop plus noVNC low-bandwidth fallback</li>
                  <li>🪟 Headless Weston socket for Wayland-aware apps</li>
                  <li>🎮 Vulkan/Mesa/GameMode-oriented launch environment</li>
                </ul>
                <button className="btn btn-primary" onClick={startContainer} style={{marginTop:16}}>
                  🚀 Start My Container
                </button>
              </div>
            )}
            {status === 'starting' && (
              <div className="container-welcome">
                <div className="container-spinner" />
                <p style={{marginTop:16,color:'var(--text-secondary)'}}>Booting your container…</p>
              </div>
            )}
            {status === 'running' && info && (
              <div>
                <div className="stats-grid">
                  <div className="stat-card green">
                    <div className="stat-icon">🟢</div>
                    <div className="stat-value">Running</div>
                    <div className="stat-label">Status</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">🐳</div>
                    <div className="stat-value" style={{fontSize:13}}>{info.containerId}</div>
                    <div className="stat-label">Container ID</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">🖥️</div>
                    <div className="stat-value">{guiApps.length}</div>
                    <div className="stat-label">GUI Apps</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">🌐</div>
                    <div className="stat-value" style={{fontSize:12}}>Port {info.vncPort}</div>
                    <div className="stat-label">VNC Port</div>
                  </div>
                </div>
                <div className="vnc-card">
                  <div className="vnc-header">
                    <span>{desktopMode === 'xpra' ? '🔊 Audio Desktop (Xpra HTML5)' : '🖥️ Low-bandwidth Desktop (noVNC)'}</span>
                    <div className="desktop-mode">
                      <button className={desktopMode === 'xpra' ? 'active' : ''} onClick={() => { setDesktopMode('xpra'); localStorage.setItem('cloudos_desktop_stream', 'xpra'); }}>Audio</button>
                      <button className={desktopMode === 'vnc' ? 'active' : ''} onClick={() => { setDesktopMode('vnc'); localStorage.setItem('cloudos_desktop_stream', 'vnc'); }}>Fast</button>
                      <a href={desktopMode === 'xpra' ? info.xpraUrl : info.vncUrl} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">Full Screen ↗</a>
                    </div>
                  </div>
                  <iframe
                    src={desktopMode === 'xpra' ? info.xpraUrl : info.vncUrl}
                    className="vnc-frame"
                    title="Container Desktop"
                    allow="fullscreen; autoplay"
                  />
                </div>
                <div className="audio-hint">
                  Use Audio mode for Spotify, YouTube, games, and anything that needs sound. Use Fast mode when you only need low-latency visuals.
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── GUI APPS ── */}
        {tab === 'apps' && (
          <div className="container-section">
            <div className="section-header">
              <h2>Desktop Applications</h2>
              <button className="btn btn-ghost btn-sm" onClick={loadGuiApps}>↻ Refresh</button>
            </div>
            {status !== 'running' ? (
              <div className="container-hint">Start your container to see installed apps.</div>
            ) : guiApps.length === 0 ? (
              <div className="container-hint">
                No GUI apps installed yet.<br/>
                <span style={{fontSize:12,color:'var(--text-muted)'}}>Use the Install tab to add apps with apt-get.</span>
              </div>
            ) : (
              <div className="gui-apps-grid">
                {guiApps.map((app, i) => (
                  <div key={i} className="gui-app-card">
                    <div className="gui-app-icon">🖥️</div>
                    <div className="gui-app-name">{app.name}</div>
                    <div className="gui-app-exec">{app.exec}</div>
                    <button className="btn btn-primary btn-sm" onClick={() => launchGuiApp(app)}>
                      ▶ Launch
                    </button>
                  </div>
                ))}
              </div>
            )}
            {installLog && (
              <div className="install-log" ref={logRef}>
                <pre>{installLog}</pre>
              </div>
            )}
          </div>
        )}

        {/* ── INSTALL ── */}
        {tab === 'install' && (
          <div className="container-section">
            <h2>Install Packages</h2>
            {status !== 'running' ? (
              <div className="container-hint">Start your container to install packages.</div>
            ) : (
              <>
                <div className="bundle-grid">
                  {catalog.map(item => (
                    <button key={item.id} className="bundle-card" disabled={installing} onClick={() => installBundle(item)}>
                      <span className="bundle-icon">{item.icon}</span>
                      <strong>{item.name}</strong>
                      <em>{item.category}</em>
                      <small>{item.description}</small>
                    </button>
                  ))}
                </div>

                <form className="apt-form" onSubmit={installPackage}>
                  <div className="apt-input-wrap">
                    <span className="apt-prompt">$ apt-get install</span>
                    <input
                      value={aptInput}
                      onChange={e => setAptInput(e.target.value)}
                      placeholder="package-name"
                      disabled={installing}
                      autoFocus
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={installing || !aptInput.trim()}>
                    {installing ? 'Installing…' : 'Install'}
                  </button>
                </form>

                <div className="popular-pkgs">
                  <div className="popular-label">Popular packages:</div>
                  <div className="popular-grid">
                    {POPULAR_PKGS.map(p => (
                      <button key={p.pkg} className="popular-pkg-btn"
                        onClick={() => { setAptInput(p.pkg); }}
                        disabled={installing}>
                        <span>{p.icon}</span>
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {installLog && (
                  <div className="install-log" ref={logRef}>
                    <div className="install-log-header">
                      Install Output
                      <button className="icon-btn" onClick={() => setInstallLog('')} style={{fontSize:11}}>Clear</button>
                    </div>
                    <pre>{installLog}</pre>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
