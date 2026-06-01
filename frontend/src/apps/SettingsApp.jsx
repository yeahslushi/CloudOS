import React, { useState } from 'react';
import { useApp } from '../App';
import { useWM } from '../components/WindowManager';
import { api } from '../utils/api';
import './SettingsApp.css';

const WALLPAPERS = [
  { id: 'default',  label: 'Oxide',      gradient: 'radial-gradient(circle at 20% 18%, rgba(45,212,191,0.35), transparent 34%), linear-gradient(135deg, #07111f, #111827, #070a12)' },
  { id: 'hypr',     label: 'Hypr Glass', gradient: 'radial-gradient(circle at 75% 20%, rgba(244,114,182,0.35), transparent 35%), radial-gradient(circle at 15% 80%, rgba(45,212,191,0.35), transparent 38%), linear-gradient(135deg, #09090b, #101827, #0f172a)' },
  { id: 'aurora',   label: 'Aurora',     gradient: 'linear-gradient(135deg, #0d1b2a, #1b4332, #081c15)' },
  { id: 'sunset',   label: 'Sunset',     gradient: 'linear-gradient(135deg, #1a1a2e, #3d0c02, #0f3460)' },
  { id: 'ocean',    label: 'Ocean',      gradient: 'linear-gradient(135deg, #023e8a, #0096c7, #00b4d8)' },
  { id: 'forest',   label: 'Forest',     gradient: 'linear-gradient(135deg, #1b4332, #2d6a4f, #081c15)' },
  { id: 'midnight', label: 'Midnight',   gradient: 'linear-gradient(135deg, #0a0a0a, #1a1a3e, #0d0020)' },
  { id: 'rose',     label: 'Rose',       gradient: 'linear-gradient(135deg, #2d0036, #630330, #1a0014)' },
];

const SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: '🎨' },
  { id: 'privacy',    label: 'Privacy',    icon: '🛡️' },
  { id: 'defaults',   label: 'Default Apps', icon: '🧭' },
  { id: 'permissions',label: 'Permissions', icon: '🔐' },
  { id: 'performance',label: 'Performance',icon: '🚀' },
  { id: 'workspaces', label: 'Workspaces', icon: '▦' },
  { id: 'account',    label: 'Account',    icon: '👤' },
  { id: 'system',     label: 'System',     icon: '💻' },
  { id: 'about',      label: 'About',      icon: 'ℹ️' },
];

export default function SettingsApp() {
  const { user, setUser, theme, updateTheme } = useApp();
  const { openApp, activeWorkspace, switchWorkspace, workspaces, allWindows } = useWM();
  const [section, setSection] = useState('appearance');
  const [wallpaper, setWallpaper] = useState(localStorage.getItem('cloudos_wallpaper') || 'default');
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [permissions, setPermissions] = useState([]);
  const [defaults, setDefaults] = useState(user?.preferences?.defaultApps || {});

  const setWp = (id) => {
    setWallpaper(id);
    localStorage.setItem('cloudos_wallpaper', id);
    // Notify Desktop component to re-read storage
    window.dispatchEvent(new Event('storage'));
  };

  const changePw = async (e) => {
    e.preventDefault();
    if (pwForm.next !== pwForm.confirm) { setPwMsg('Passwords do not match'); return; }
    if (pwForm.next.length < 6) { setPwMsg('Minimum 6 characters'); return; }
    setSaving(true);
    try {
      await api.patch('/users/password', { currentPassword: pwForm.current, newPassword: pwForm.next });
      setPwMsg('Password changed ✓');
      setPwForm({ current: '', next: '', confirm: '' });
    } catch (e) { setPwMsg('Error: ' + e.message); }
    finally { setSaving(false); }
  };

  return (
    <div className="settings-app">
      <div className="settings-sidebar">
        <div className="settings-sidebar-title">Settings</div>
        {SECTIONS.map(s => (
          <button key={s.id}
            className={`settings-nav-btn ${section === s.id ? 'active' : ''}`}
            onClick={() => setSection(s.id)}
          >
            {s.icon} {s.label}
          </button>
        ))}
      </div>

      <div className="settings-content">

        {/* ── APPEARANCE ── */}
        {section === 'appearance' && (
          <div className="settings-section">
            <h2>Appearance</h2>
            <div className="settings-group">
              <label className="settings-label">Theme</label>
              <div className="theme-toggle">
                <button className={`theme-btn ${theme === 'dark' ? 'active' : ''}`} onClick={() => updateTheme('dark')}>🌙 Dark</button>
                <button className={`theme-btn ${theme === 'light' ? 'active' : ''}`} onClick={() => updateTheme('light')}>☀️ Light</button>
              </div>
            </div>
            <div className="settings-group">
              <label className="settings-label">Wallpaper</label>
              <div className="wallpaper-grid">
                {WALLPAPERS.map(wp => (
                  <div key={wp.id} className={`wallpaper-item ${wallpaper === wp.id ? 'selected' : ''}`} onClick={() => setWp(wp.id)}>
                    <div className="wallpaper-preview" style={{ background: wp.gradient }}>
                      {wallpaper === wp.id && <span className="wp-check">✓</span>}
                    </div>
                    <div className="wallpaper-label">{wp.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── PRIVACY ── */}
        {section === 'privacy' && (
          <div className="settings-section">
            <h2>Privacy</h2>
            <div className="settings-group">
              <label className="settings-label">Browser Route</label>
              <p className="settings-hint">{localStorage.getItem('cloudos_browser_proxy') || 'Direct server route'}</p>
              <button className="btn btn-primary" onClick={() => openApp('network')}>Open Network & VPN</button>
            </div>
            <div className="settings-group">
              <label className="settings-label">Identity Reset</label>
              <p className="settings-hint">Use Browser → route shield → New Identity to restart Chromium and clear session cookies.</p>
              <button className="btn btn-ghost" onClick={() => openApp('browser')}>Open Browser</button>
            </div>
          </div>
        )}

        {section === 'defaults' && (
          <div className="settings-section">
            <h2>Default Apps</h2>
            {[
              ['text', 'Text files'],
              ['code', 'Code files'],
              ['image', 'Images'],
              ['link', 'Links'],
              ['package', '.cld packages'],
              ['unknown', 'Unknown files'],
            ].map(([key, label]) => (
              <div className="settings-group" key={key}>
                <label className="settings-label">{label}</label>
                <select value={defaults[key] || ''} onChange={e => setDefaults(d => ({ ...d, [key]: e.target.value }))}>
                  <option value="editor">Editor</option>
                  <option value="code">Code</option>
                  <option value="browser">Browser</option>
                  <option value="preview">Preview</option>
                  <option value="package-installer">Package Installer</option>
                  <option value="file-inspector">File Inspector</option>
                </select>
              </div>
            ))}
            <button className="btn btn-primary" onClick={async () => { await api.updateOsSettings({ defaultApps: defaults }); }}>Save Defaults</button>
          </div>
        )}

        {section === 'permissions' && (
          <div className="settings-section">
            <h2>App Permissions</h2>
            <button className="btn btn-ghost" onClick={() => api.getPermissions().then(r => setPermissions(r.permissions || []))}>Load Permissions</button>
            <div className="shortcuts-list">
              {permissions.map(item => (
                <div className="shortcut-row" key={item.appId}>
                  <code>{item.appId}</code>
                  <span>{item.permissions.join(', ')}</span>
                  <button className="btn btn-danger btn-sm" onClick={async () => { const r = await api.revokePermissions(item.appId); setPermissions(r.permissions || []); }}>Revoke</button>
                </div>
              ))}
              {!permissions.length && <p className="settings-hint">No app permissions granted yet.</p>}
            </div>
          </div>
        )}

        {/* ── WORKSPACES ── */}
        {section === 'performance' && (
          <div className="settings-section">
            <h2>Performance</h2>
            <div className="settings-group">
              <label className="settings-label">Gaming Stack</label>
              <p className="settings-hint">Install GameMode, Vulkan tooling, Flatpak launchers, and run GPU diagnostics from Package Center.</p>
              <div className="settings-actions">
                <button className="btn btn-primary" onClick={() => openApp('packages')}>Open Package Center</button>
                <button className="btn btn-ghost" onClick={() => openApp('monitor')}>Open System Monitor</button>
              </div>
            </div>
            <div className="settings-group">
              <label className="settings-label">Recommended Server Defaults</label>
              <div className="shortcuts-list">
                {[
                  ['CONTAINER_PROFILE', 'gaming'],
                  ['CONTAINER_RAM', '3g or higher'],
                  ['CONTAINER_CPUS', '2 or higher'],
                  ['CONTAINER_SHM', '1g'],
                  ['CONTAINER_ENABLE_DRI', '1 when /dev/dri exists'],
                ].map(([key, desc]) => (
                  <div key={key} className="shortcut-row"><code>{key}</code><span>{desc}</span></div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── WORKSPACES ── */}
        {section === 'workspaces' && (
          <div className="settings-section">
            <h2>Workspaces</h2>
            <div className="settings-group">
              <label className="settings-label">Virtual Desktops</label>
              <div className="workspace-settings-grid">
                {workspaces.map(ws => (
                  <button key={ws.id} className={activeWorkspace === ws.id ? 'active' : ''} onClick={() => switchWorkspace(ws.id)}>
                    <strong>{ws.name}</strong>
                    <span>{allWindows.filter(w => (w.workspace ?? 0) === ws.id).length} windows</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="settings-group">
              <label className="settings-label">Window Controls</label>
              <p className="settings-hint">Drag windows to screen edges for snapping, use the titlebar workspace menu to move windows, and press Ctrl+Space for overview.</p>
            </div>
          </div>
        )}

        {/* ── ACCOUNT ── */}
        {section === 'account' && (
          <div className="settings-section">
            <h2>Account</h2>
            <div className="settings-group">
              <label className="settings-label">Profile</label>
              <div className="account-profile">
                <div className="account-avatar">{user?.username?.[0]?.toUpperCase()}</div>
                <div>
                  <div className="account-name">{user?.username}</div>
                  <div className="account-email">{user?.email}</div>
                  <span className={`role-badge ${user?.role}`}>{user?.role}</span>
                </div>
              </div>
            </div>
            <div className="settings-group">
              <label className="settings-label">Change Password</label>
              <form className="pw-form" onSubmit={changePw}>
                <input type="password" placeholder="Current password" value={pwForm.current}
                  onChange={e => setPwForm(f => ({ ...f, current: e.target.value }))} />
                <input type="password" placeholder="New password (min 6)" value={pwForm.next}
                  onChange={e => setPwForm(f => ({ ...f, next: e.target.value }))} />
                <input type="password" placeholder="Confirm new password" value={pwForm.confirm}
                  onChange={e => setPwForm(f => ({ ...f, confirm: e.target.value }))} />
                {pwMsg && <div className={`pw-msg ${pwMsg.includes('Error') || pwMsg.includes('not') || pwMsg.includes('Min') ? 'err' : 'ok'}`}>{pwMsg}</div>}
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Change Password'}</button>
              </form>
            </div>
          </div>
        )}

        {/* ── SYSTEM ── */}
        {section === 'system' && (
          <div className="settings-section">
            <h2>System</h2>
            <div className="settings-group">
              <label className="settings-label">Browser Quality</label>
              <p className="settings-hint">Lower quality = faster browser streaming. Adjust in the Browser app toolbar.</p>
            </div>
            <div className="settings-group">
              <label className="settings-label">Debug Doctor</label>
              <p className="settings-hint">If an app crashes or a service fails, OxideOS can recognize common issues and ask before applying a repair.</p>
              <div className="settings-actions">
                <button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent('cloudos:runtime-error', { detail: { message: 'doctor-check', source: 'settings' } }))}>Run Doctor</button>
                <button className="btn btn-ghost" onClick={() => openApp('updates')}>Open Update Center</button>
              </div>
            </div>
            <div className="settings-group">
              <label className="settings-label">Storage</label>
              <div className="storage-info">
                <div className="storage-bar-wrap">
                  <div className="storage-bar" style={{ width: `${Math.min(100, (user?.storageUsed || 0) / (user?.storageQuota || 1073741824) * 100)}%` }} />
                </div>
                <div className="storage-label">
                  {fmtBytes(user?.storageUsed || 0)} used of {fmtBytes(user?.storageQuota || 1073741824)}
                </div>
              </div>
            </div>
            <div className="settings-group">
              <label className="settings-label">Keyboard Shortcuts</label>
              <div className="shortcuts-list">
                {[
                  ['Super / Win key', 'Open Start Menu'],
                  ['Alt+F4', 'Close focused window'],
                  ['Double-click titlebar', 'Maximize/restore'],
                  ['Drag titlebar left/right', 'Snap window'],
                  ['Ctrl+Space', 'Window overview'],
                  ['Ctrl+S in editor', 'Save file'],
                  ['F5 in browser', 'Refresh page'],
                ].map(([key, desc]) => (
                  <div key={key} className="shortcut-row">
                    <code>{key}</code>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── ABOUT ── */}
        {section === 'about' && (
          <div className="settings-section">
            <h2>About CloudOS</h2>
            <div className="about-card">
              <div style={{ fontSize: 56, marginBottom: 12 }}>☁️</div>
              <h3>CloudOS</h3>
              <p className="about-version">Version 1.1.0</p>
              <p className="about-desc">
                A self-hosted cloud desktop running in your browser.<br/>
                Built with Node.js, React, Puppeteer, Docker, and Socket.IO.
              </p>
              <div className="about-stack">
                {['Node.js','Express','React','MongoDB','Puppeteer','Socket.IO','xterm.js','Monaco','Docker','node-pty'].map(t => (
                  <span key={t} className="stack-tag">{t}</span>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

const fmtBytes = (b) => b < 1024 ? b+' B' : b < 1048576 ? (b/1024).toFixed(0)+' KB' : b < 1073741824 ? (b/1048576).toFixed(1)+' MB' : (b/1073741824).toFixed(2)+' GB';
