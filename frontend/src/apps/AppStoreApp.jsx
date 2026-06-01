import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../utils/api';
import { useApp } from '../App';
import { useWM } from '../components/WindowManager';
import { getMainSocket } from '../utils/socket';
import './AppStoreApp.css';

export default function AppStoreApp() {
  const { user } = useApp();
  const { openApp } = useWM();
  const [apps, setApps] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [osCatalog, setOsCatalog] = useState([]);
  const [categories, setCategories] = useState(['All']);
  const [installs, setInstalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [showPublish, setShowPublish] = useState(false);
  const [publishForm, setPublishForm] = useState({ name: '', description: '', icon: '📦', type: 'iframe', url: '', category: 'Utilities' });
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [installLog, setInstallLog] = useState(['Marketplace ready']);
  const [selectedInstall, setSelectedInstall] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [appRes, catRes, osRes, installRes] = await Promise.allSettled([
        api.getApps(),
        api.getContainerCatalog(),
        api.getAppCatalog(),
        api.getInstalls(),
      ]);
      if (appRes.status === 'fulfilled') setApps(appRes.value.apps || []);
      if (catRes.status === 'fulfilled') setCatalog(catRes.value.apps || []);
      if (osRes.status === 'fulfilled') {
        setOsCatalog(osRes.value.apps || []);
        setCategories(['All', ...(osRes.value.categories || [])]);
      }
      if (installRes.status === 'fulfilled') setInstalls(installRes.value.installs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const socket = getMainSocket();
    const onProgress = ({ job }) => {
      if (!job?.appId) return;
      setInstalls(items => {
        const rest = items.filter(item => item.appId !== job.appId && item.jobId !== job.jobId);
        return [job, ...rest];
      });
      setSelectedInstall(current => current?.appId === job.appId || current?.jobId === job.jobId ? job : current);
      setInstallLog((job.logs || []).map(entry => `${entry.level}: ${entry.message}`).slice(-8));
      if (job.status === 'installed') setMessage(`${job.app?.name || job.appId} installed.`);
      if (job.status === 'failed') setMessage(`Install failed: ${job.error?.message || 'Unknown error'}`);
    };
    socket.on('install:progress', onProgress);
    return () => socket.off('install:progress', onProgress);
  }, []);

  useEffect(() => {
    const hasRunning = installs.some(item => ['queued', 'running'].includes(item.status));
    if (!hasRunning) return undefined;
    const timer = setInterval(() => {
      api.getInstalls().then(res => setInstalls(res.installs || [])).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [installs]);

  const allApps = useMemo(() => {
    const installByApp = new Map(installs.map(item => [item.appId, item]));
    const system = osCatalog.map(app => ({
      ...app,
      source: app.source || 'system',
      installed: app.installed || installByApp.get(app.appId)?.status === 'installed',
      installStatus: installByApp.get(app.appId)?.status || app.installStatus,
      installProgress: installByApp.get(app.appId)?.progress || 0,
      installLog: installByApp.get(app.appId)?.logs || [],
    }));
    const custom = apps.map(a => ({
      ...a,
      source: 'cloud',
      installed: !!user?.installedApps?.some(x => x.appId === a.appId),
      installProvider: 'cloud',
      permissions: ['network'],
    }));
    const container = catalog.map(a => ({
      ...a,
      appId: `container:${a.id}`,
      name: a.name,
      category: a.category || 'Development',
      source: 'container',
      installed: false,
      permissions: ['linux-session'],
    }));
    const seen = new Set();
    return [...system, ...custom, ...container].filter(app => {
      if (seen.has(app.appId)) return false;
      seen.add(app.appId);
      return true;
    });
  }, [apps, catalog, osCatalog, installs, user]);

  const filtered = allApps.filter(a => {
    const hay = `${a.name} ${a.description || ''} ${a.category || ''}`.toLowerCase();
    return (category === 'All' || a.category?.toLowerCase() === category.toLowerCase()) && (!search || hay.includes(search.toLowerCase()));
  });

  const install = async (app) => {
    setBusy(app.appId); setMessage('');
    setInstallLog([`Queued ${app.name}`, app.source === 'container' ? 'Resolving APT packages...' : 'Preparing account install...']);
    try {
      if (app.source === 'container') {
        const result = await api.installContainerApp(app.id);
        setInstallLog(log => [
          ...log,
          `Installed packages: ${(result.installed || app.packages || []).join(', ') || 'none'}`,
          result.optionalInstalled?.length ? `Optional packages: ${result.optionalInstalled.join(', ')}` : '',
          result.flatpakInstalled?.length ? `Flatpaks: ${result.flatpakInstalled.join(', ')}` : '',
          'Bundle ready in your Linux container',
        ].filter(Boolean));
        setMessage(`${app.name} installed inside your Linux container. Open Container → Apps to launch it.`);
      } else if (app.source === 'cloud') {
        await api.installApp(app.appId);
        setInstallLog(log => [...log, 'Cloud app linked to your account']);
        setMessage(`${app.name} installed to your CloudOS account.`);
      } else {
        const { job } = await api.queueInstall(app.appId);
        setSelectedInstall(job);
        setInstallLog(log => [...log, `Install job ${job.jobId} queued`, `${app.name}: ${job.status}`]);
        setMessage(`${app.name} install queued. Progress and logs will appear here.`);
      }
      await load();
    } catch (e) {
      setInstallLog(log => [...log, `Install failed: ${e.message}`]);
      setMessage('Install failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const openInstalled = (app) => {
    const appType = app.launch?.appType || app.appId;
    openApp(appType, app.url ? { url: app.url } : {});
  };

  const publish = async (e) => {
    e.preventDefault(); setBusy('publish'); setMessage('');
    try {
      await api.publishApp(publishForm);
      setMessage('App published successfully. Users can now install it from the store.');
      setPublishForm({ name: '', description: '', icon: '📦', type: 'iframe', url: '', category: 'Utilities' });
      await load();
    } catch (e) {
      setMessage('Publish failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="appstore-app">
      <div className="appstore-hero">
        <div>
          <div className="appstore-kicker">CloudOS Marketplace</div>
          <h2>Apps, Linux bundles, and OS tools</h2>
          <p>Install built-ins, published web apps, and curated APT bundles for your isolated container.</p>
        </div>
        <div className="store-stats">
          <div><strong>{osCatalog.length}</strong><span>System</span></div>
          <div><strong>{catalog.length}</strong><span>Container</span></div>
          <div><strong>{apps.length}</strong><span>Cloud</span></div>
        </div>
      </div>

      <div className="appstore-header">
        <input className="appstore-search" placeholder="🔍 Search apps, tools, or categories…" value={search} onChange={e => setSearch(e.target.value)} />
        <button className="btn btn-ghost btn-sm" onClick={load}>↻ Refresh</button>
        {user?.role === 'admin' && <button className="btn btn-primary btn-sm" onClick={() => setShowPublish(s => !s)}>{showPublish ? '✕ Cancel' : '+ Publish Web App'}</button>}
      </div>

      {message && <div className={`store-message ${message.includes('failed') ? 'err' : 'ok'}`}>{message}</div>}

      <div className="store-console">
        <strong>Package Console</strong>
        <pre>{installLog.slice(-6).join('\n')}</pre>
      </div>

      {selectedInstall && (
        <div className={`store-install-detail ${selectedInstall.status === 'failed' ? 'failed' : ''}`}>
          <div>
            <strong>{selectedInstall.app?.name || selectedInstall.appId}</strong>
            <span>{selectedInstall.status} · {selectedInstall.progress || 0}%</span>
          </div>
          <progress max="100" value={selectedInstall.progress || 0} />
          <button className="btn btn-ghost btn-sm" onClick={() => setSelectedInstall(null)}>Close</button>
        </div>
      )}

      {showPublish && (
        <div className="appstore-publish">
          <h3>Publish Web/iFrame App</h3>
          <form onSubmit={publish} className="publish-form">
            <div className="publish-row">
              <div className="publish-field"><label>Name</label><input value={publishForm.name} onChange={e => setPublishForm(f => ({ ...f, name: e.target.value }))} required /></div>
              <div className="publish-field icon-field"><label>Icon</label><input value={publishForm.icon} onChange={e => setPublishForm(f => ({ ...f, icon: e.target.value }))} /></div>
              <div className="publish-field"><label>Category</label><input value={publishForm.category} onChange={e => setPublishForm(f => ({ ...f, category: e.target.value }))} /></div>
            </div>
            <div className="publish-field"><label>Description</label><input value={publishForm.description} onChange={e => setPublishForm(f => ({ ...f, description: e.target.value }))} /></div>
            <div className="publish-field"><label>URL</label><input value={publishForm.url} onChange={e => setPublishForm(f => ({ ...f, url: e.target.value }))} placeholder="https://example.com" required /></div>
            <button type="submit" className="btn btn-primary" disabled={busy === 'publish'}>{busy === 'publish' ? 'Publishing…' : 'Publish App'}</button>
          </form>
        </div>
      )}

      <div className="appstore-cats">
        {categories.map(c => <button key={c} className={`cat-btn ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c}</button>)}
      </div>

      {loading ? <div className="appstore-loading">Loading app store…</div> : (
        <div className="appstore-grid">
          {filtered.map(app => (
            <div key={app.appId} className={`app-card source-${app.source}`}>
              <div className="app-card-icon">{app.icon}</div>
              <div className="app-card-body">
                <div className="app-card-name">{app.name}</div>
                <div className="app-card-meta"><span>{app.category}</span><span>{app.source === 'container' ? 'Linux container' : app.source === 'cloud' ? 'Cloud app' : app.sourceMetadata?.provider || 'Built-in'}</span></div>
                <div className="app-card-desc">{app.description}</div>
                {app.packages && <div className="package-row">{app.packages.slice(0, 6).map(p => <code key={p}>{p}</code>)}{app.packages.length > 6 && <code>+{app.packages.length - 6}</code>}</div>}
                {!!app.permissions?.length && <div className="package-row">{app.permissions.slice(0, 4).map(p => <code key={p}>{p}</code>)}</div>}
                {app.installStatus && !['available', 'installed'].includes(app.installStatus) && <div className="store-install-status">{app.installStatus}</div>}
                {['queued','running'].includes(app.installStatus) && <progress className="store-card-progress" max="100" value={app.installProgress || 15} />}
              </div>
              <div className="app-card-action">
                {app.installed ? <button className="btn btn-ghost btn-sm" onClick={() => openInstalled(app)}>Open</button> : <button className="btn btn-primary btn-sm" disabled={busy === app.appId || ['queued','running'].includes(app.installStatus)} onClick={() => install(app)}>{busy === app.appId ? 'Installing…' : app.source === 'container' ? 'Install Bundle' : app.installStatus === 'failed' ? 'Retry' : 'Get'}</button>}
              </div>
            </div>
          ))}
          {filtered.length === 0 && <div className="appstore-empty">No apps found.</div>}
        </div>
      )}
    </div>
  );
}
