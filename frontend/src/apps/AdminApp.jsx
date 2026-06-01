import React, { useState, useEffect } from 'react';
import { api } from '../utils/api';
import { useApp } from '../App';
import './AdminApp.css';

const TABS = ['Users', 'Containers', 'Apps', 'Stats', 'Operations'];

export default function AdminApp() {
  const { user } = useApp();
  const [tab, setTab] = useState('Users');
  const [users, setUsers] = useState([]);
  const [apps, setApps] = useState([]);
  const [stats, setStats] = useState(null);
  const [containers, setContainers] = useState(null);
  const [ops, setOps] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  if (user?.role !== 'admin') {
    return <div className="admin-denied">⛔ Admin access required</div>;
  }

  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [u, a, s, c, o] = await Promise.all([
        api.getUsers(), api.getApps(), api.getAdminStats(), api.getAdminContainers(), api.getAdminOps(),
      ]);
      setUsers(u.users); setApps(a.apps); setStats(s); setContainers(c); setOps(o);
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setLoading(false); }
  };

  const toggleActive = async (u) => {
    try {
      await api.updateUser(u._id, { isActive: !u.isActive });
      setUsers(us => us.map(x => x._id === u._id ? { ...x, isActive: !x.isActive } : x));
    } catch (e) { setMsg('Error: ' + e.message); }
  };

  const toggleRole = async (u) => {
    const newRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await api.updateUser(u._id, { role: newRole });
      setUsers(us => us.map(x => x._id === u._id ? { ...x, role: newRole } : x));
    } catch (e) { setMsg('Error: ' + e.message); }
  };

  const deleteUser = async (u) => {
    if (!confirm(`Delete user "${u.username}"? This cannot be undone.`)) return;
    try {
      await api.deleteUser(u._id);
      setUsers(us => us.filter(x => x._id !== u._id));
    } catch (e) { setMsg('Error: ' + e.message); }
  };

  const deleteApp = async (appId) => {
    if (!confirm('Delete this app?')) return;
    try {
      await fetch(`/api/admin/apps/${appId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('cloudos_token')}` } });
      setApps(a => a.filter(x => x.appId !== appId));
    } catch (e) { setMsg('Error: ' + e.message); }
  };

  const containerAction = async (userId, action) => {
    const dangerous = action === 'reset-home';
    if (dangerous && !confirm('Reset this user workspace home folder? This removes their container home files.')) return;
    setMsg(`${action} queued...`);
    try {
      await api.adminContainerAction(userId, action);
      const c = await api.getAdminContainers();
      setContainers(c);
      setMsg(`${action} complete`);
    } catch (e) { setMsg('Error: ' + e.message); }
  };

  const rebuildImage = async () => {
    if (!confirm('Rebuild the shared workspace image? This can take a few minutes.')) return;
    setMsg('Workspace image rebuild started...');
    try {
      const result = await api.rebuildWorkspaceImage();
      const c = await api.getAdminContainers();
      setContainers({ ...c, image: result.image || c.image });
      setMsg('Workspace image rebuilt');
    } catch (e) { setMsg('Error: ' + e.message); }
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString() : '—';

  return (
    <div className="admin-app">
      <div className="admin-sidebar">
        <div className="admin-sidebar-title">Admin Panel</div>
        {TABS.map(t => (
          <button key={t} className={`admin-nav-btn ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t === 'Users' ? '👥' : t === 'Containers' ? '🖥️' : t === 'Apps' ? '📦' : t === 'Operations' ? '🧭' : '📊'} {t}
          </button>
        ))}
      </div>

      <div className="admin-content">
        {msg && (
          <div className="admin-msg">{msg} <button onClick={() => setMsg('')}>✕</button></div>
        )}

        {loading && <div className="admin-loading">Loading…</div>}

        {!loading && tab === 'Users' && (
          <div>
            <div className="admin-section-header">
              <h2>Users <span className="count-badge">{users.length}</span></h2>
              <button className="btn btn-ghost btn-sm" onClick={loadAll}>↻ Refresh</button>
            </div>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th><th>Email</th><th>Role</th><th>Status</th><th>Last Login</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u._id}>
                    <td>
                      <div className="user-cell">
                        <div className="user-avatar-sm">{u.username[0].toUpperCase()}</div>
                        <span>{u.username}</span>
                      </div>
                    </td>
                    <td className="muted">{u.email}</td>
                    <td>
                      <span className={`role-badge ${u.role}`}>{u.role}</span>
                    </td>
                    <td>
                      <span className={`status-dot ${u.isActive ? 'active' : 'inactive'}`}>
                        {u.isActive ? '● Active' : '○ Disabled'}
                      </span>
                    </td>
                    <td className="muted">{fmtDate(u.lastLogin)}</td>
                    <td>
                      <div className="action-btns">
                        <button className="btn btn-ghost btn-sm" onClick={() => toggleRole(u)}
                          disabled={u._id === user._id} title="Toggle role">
                          {u.role === 'admin' ? '↓ User' : '↑ Admin'}
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(u)}
                          disabled={u._id === user._id}>
                          {u.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => deleteUser(u)}
                          disabled={u._id === user._id}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && tab === 'Apps' && (
          <div>
            <div className="admin-section-header">
              <h2>Custom Apps <span className="count-badge">{apps.length}</span></h2>
              <button className="btn btn-ghost btn-sm" onClick={loadAll}>↻ Refresh</button>
            </div>
            {apps.length === 0 ? (
              <div className="admin-empty">
                No custom apps published yet.<br />
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Use the App Store to publish custom iframe or JS apps.</span>
              </div>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr><th>App</th><th>Type</th><th>Category</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {apps.map(a => (
                    <tr key={a.appId}>
                      <td>
                        <div className="user-cell">
                          <span style={{ fontSize: 20 }}>{a.icon}</span>
                          <span>{a.name}</span>
                        </div>
                      </td>
                      <td><span className="role-badge user">{a.type}</span></td>
                      <td className="muted">{a.category}</td>
                      <td>
                        <button className="btn btn-danger btn-sm" onClick={() => deleteApp(a.appId)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {!loading && tab === 'Containers' && containers && (
          <div>
            <div className="admin-section-header">
              <h2>Workspace Control <span className="count-badge">{containers.users?.length || 0}</span></h2>
              <div className="action-btns">
                <button className="btn btn-ghost btn-sm" onClick={loadAll}>↻ Refresh</button>
                <button className="btn btn-primary btn-sm" onClick={rebuildImage}>Rebuild Image</button>
              </div>
            </div>
            <div className={`image-status ${containers.image?.stale ? 'warn' : 'ok'}`}>
              <strong>{containers.image?.image}</strong>
              <span>{containers.image?.exists ? `version ${containers.image.version || 'unknown'}` : 'image missing'} · expected {containers.image?.expectedVersion}</span>
            </div>
            <table className="admin-table">
              <thead>
                <tr><th>User</th><th>Workspace</th><th>Ports</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {(containers.users || []).map(u => (
                  <tr key={u._id}>
                    <td>
                      <div className="user-cell">
                        <div className="user-avatar-sm">{u.username[0].toUpperCase()}</div>
                        <span>{u.username}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`status-dot ${String(u.workspace?.status || '').includes('Up') || u.workspace?.status === 'running' ? 'active' : 'inactive'}`}>
                        {u.workspace?.status || 'not created'}
                      </span>
                      <div className="muted">{u.workspace?.name || `cloudos-user-${u._id}`}</div>
                    </td>
                    <td className="muted">{u.workspace?.ports || '—'}</td>
                    <td>
                      <div className="action-btns">
                        <button className="btn btn-primary btn-sm" onClick={() => containerAction(u._id, 'start')}>Start</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => containerAction(u._id, 'stop')}>Stop</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => containerAction(u._id, 'remove')}>Remove</button>
                        <button className="btn btn-danger btn-sm" onClick={() => containerAction(u._id, 'reset-home')}>Reset Home</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && tab === 'Stats' && stats && (
          <div>
            <h2 style={{ marginBottom: 20 }}>System Stats</h2>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon">👥</div>
                <div className="stat-value">{stats.userCount}</div>
                <div className="stat-label">Total Users</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">📦</div>
                <div className="stat-value">{stats.appCount}</div>
                <div className="stat-label">Custom Apps</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">🖥️</div>
                <div className="stat-value">Node.js</div>
                <div className="stat-label">Runtime</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">🟢</div>
                <div className="stat-value">Online</div>
                <div className="stat-label">Server Status</div>
              </div>
            </div>
          </div>
        )}

        {!loading && tab === 'Operations' && ops && (
          <div>
            <div className="admin-section-header">
              <h2>Operations Center</h2>
              <button className="btn btn-ghost btn-sm" onClick={loadAll}>↻ Refresh</button>
            </div>
            <div className="stats-grid">
              <div className="stat-card"><div className="stat-icon">👥</div><div className="stat-value">{ops.activeUsers}</div><div className="stat-label">Active Users</div></div>
              <div className="stat-card"><div className="stat-icon">📦</div><div className="stat-value">{ops.runningInstalls}</div><div className="stat-label">Running Installs</div></div>
              <div className="stat-card"><div className="stat-icon">⚠️</div><div className="stat-value">{ops.failedInstalls}</div><div className="stat-label">Failed Installs</div></div>
              <div className="stat-card"><div className="stat-icon">🎮</div><div className="stat-value">{ops.sober?.ready ? 'Ready' : 'Check'}</div><div className="stat-label">Sober</div></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
