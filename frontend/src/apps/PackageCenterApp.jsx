import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { useWM } from '../components/WindowManager';
import './PackageCenterApp.css';

const PRESET_SEARCHES = ['browser', 'gaming', 'vpn', 'flatpak', 'media', 'developer'];

export default function PackageCenterApp() {
  const { openApp } = useWM();
  const [query, setQuery] = useState('gaming');
  const [results, setResults] = useState({ catalog: [], apt: [], flatpak: [] });
  const [catalog, setCatalog] = useState([]);
  const [diagnostics, setDiagnostics] = useState(null);
  const [sober, setSober] = useState(null);
  const [soberLog, setSoberLog] = useState('');
  const [busy, setBusy] = useState('');
  const [log, setLog] = useState(['Package Center ready']);
  const [tab, setTab] = useState('discover');

  const append = (line) => setLog(prev => [...prev.slice(-10), line]);

  const loadCatalog = async () => {
    const d = await api.getContainerCatalog();
    setCatalog(d.apps || []);
  };

  const search = async (q = query) => {
    const next = q.trim();
    setQuery(next);
    if (next.length < 2) return;
    append(`search ${next}`);
    const d = await api.searchContainerPackages(next);
    setResults(d);
  };

  const loadDiagnostics = async () => {
    const d = await api.getGamingDiagnostics();
    setDiagnostics(d);
  };

  useEffect(() => {
    loadCatalog().catch(() => {});
    search('gaming').catch(e => append(`search failed: ${e.message}`));
    loadDiagnostics().catch(() => {});
  }, []);

  const installCatalog = async (item) => {
    setBusy(`catalog:${item.id}`);
    append(`install bundle ${item.name}`);
    try {
      const r = await api.installContainerApp(item.id);
      append(`packages: ${(r.installed || []).join(', ') || 'none'}`);
      if (r.optionalInstalled?.length) append(`optional: ${r.optionalInstalled.join(', ')}`);
      if (r.flatpakInstalled?.length) append(`flatpak: ${r.flatpakInstalled.join(', ')}`);
      append('done');
      await loadDiagnostics();
    } catch (e) {
      append(`failed: ${e.message}`);
    } finally {
      setBusy('');
    }
  };

  const installApt = async (pkg) => {
    setBusy(`apt:${pkg}`);
    append(`apt install ${pkg}`);
    try {
      await api.post('/container/install', { packages: [pkg] });
      append(`installed ${pkg}`);
    } catch (e) {
      append(`failed: ${e.message}`);
    } finally {
      setBusy('');
    }
  };

  const installFlatpak = async (id) => {
    setBusy(`flatpak:${id}`);
    append(`flatpak install ${id}`);
    try {
      await api.installFlatpak(id);
      append(`installed ${id}`);
    } catch (e) {
      append(`failed: ${e.message}`);
    } finally {
      setBusy('');
    }
  };

  const featured = useMemo(() => catalog.filter(item => ['Gaming', 'Internet', 'System'].includes(item.category)).slice(0, 9), [catalog]);

  return (
    <div className="pkg-app">
      <aside className="pkg-side">
        <strong>Package Center</strong>
        <button className={tab === 'discover' ? 'active' : ''} onClick={() => setTab('discover')}>Discover</button>
        <button className={tab === 'search' ? 'active' : ''} onClick={() => setTab('search')}>Search</button>
        <button className={tab === 'gaming' ? 'active' : ''} onClick={() => { setTab('gaming'); loadDiagnostics(); }}>Gaming</button>
        <button className={tab === 'sober' ? 'active' : ''} onClick={async () => { setTab('sober'); setSober(await api.getSoberDiagnostics()); }}>Sober</button>
        <button className={tab === 'console' ? 'active' : ''} onClick={() => setTab('console')}>Console</button>
      </aside>

      <main className="pkg-main">
        <header className="pkg-head">
          <div>
            <h2>Internet, packages, gaming</h2>
            <p>Install curated bundles, APT packages, and Flatpak apps into your Linux workspace.</p>
          </div>
          <form onSubmit={e => { e.preventDefault(); setTab('search'); search(); }}>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search APT, Flatpak, bundles..." />
            <button className="btn btn-primary" disabled={busy}>Search</button>
          </form>
        </header>

        {tab === 'discover' && (
          <section className="pkg-section">
            <div className="pkg-presets">
              {PRESET_SEARCHES.map(p => <button key={p} onClick={() => { setTab('search'); search(p); }}>{p}</button>)}
            </div>
            <div className="pkg-grid">
              {featured.map(item => (
                <button key={item.id} className="pkg-card" disabled={busy} onClick={() => installCatalog(item)}>
                  <span>{item.icon}</span>
                  <strong>{item.name}</strong>
                  <em>{item.category}</em>
                  <p>{item.description}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {tab === 'search' && (
          <section className="pkg-section pkg-results">
            <ResultGroup title="Bundles" items={results.catalog} busy={busy} actionLabel="Install Bundle" onInstall={installCatalog} />
            <div className="pkg-list">
              <h3>APT packages</h3>
              {(results.apt || []).map(item => (
                <div key={item.name} className="pkg-row">
                  <div><strong>{item.name}</strong><p>{item.description || 'APT package'}</p></div>
                  <button className="btn btn-primary btn-sm" disabled={busy === `apt:${item.name}`} onClick={() => installApt(item.name)}>Install</button>
                </div>
              ))}
              {!results.apt?.length && <div className="pkg-empty">No APT results yet.</div>}
            </div>
            <div className="pkg-list">
              <h3>Flatpak apps</h3>
              {(results.flatpak || []).map(item => (
                <div key={item.id} className="pkg-row">
                  <div><strong>{item.name}</strong><p>{item.id}</p></div>
                  <button className="btn btn-primary btn-sm" disabled={busy === `flatpak:${item.id}`} onClick={() => installFlatpak(item.id)}>Install</button>
                </div>
              ))}
              {!results.flatpak?.length && <div className="pkg-empty">No Flatpak results yet.</div>}
            </div>
          </section>
        )}

        {tab === 'gaming' && (
          <section className="pkg-section">
            <div className="gaming-grid">
              <div className="gaming-card"><span>Profile</span><strong>{diagnostics?.profile || '—'}</strong><small>Workspace runtime</small></div>
              <div className="gaming-card"><span>GPU device</span><strong>{diagnostics?.hostDri ? 'Detected' : 'Not detected'}</strong><small>/dev/dri passthrough</small></div>
              <div className="gaming-card"><span>Shared memory</span><strong>{diagnostics?.shm || '—'}</strong><small>Container shm size</small></div>
              <div className="gaming-card"><span>Status</span><strong>{diagnostics?.status || 'stopped'}</strong><small>{diagnostics?.containerId || 'Container'}</small></div>
            </div>
            <div className="diag-panel">
              <div className="diag-head"><h3>Runtime checks</h3><button className="btn btn-ghost btn-sm" onClick={loadDiagnostics}>Refresh</button></div>
              {(diagnostics?.checks || []).map(check => (
                <div key={check.name} className={`diag-row ${check.ok ? 'ok' : 'bad'}`}>
                  <strong>{check.ok ? 'OK' : 'MISS'} {check.name}</strong>
                  <pre>{check.output || 'No output'}</pre>
                </div>
              ))}
              {(diagnostics?.recommendations || []).map(r => <p key={r} className="pkg-tip">{r}</p>)}
            </div>
          </section>
        )}

        {tab === 'sober' && (
          <section className="pkg-section">
            <div className="diag-panel">
              <div className="diag-head">
                <div>
                  <h3>Sober / Roblox diagnostics</h3>
                  <p className="pkg-tip">{sober?.official?.notes || 'Checks Flatpak, display, DBus, graphics, and Sober installation state.'}</p>
                </div>
                <div className="diag-actions">
                  <button className="btn btn-ghost btn-sm" onClick={async () => setSober(await api.getSoberDiagnostics())}>Refresh</button>
                  <button className="btn btn-primary btn-sm" disabled={busy === 'sober'} onClick={async () => {
                    setBusy('sober');
                    append('repair sober');
                    try {
                      const result = await api.repairSober();
                      setSober(result);
                      append(result.installing ? 'sober install is still running' : result.ready ? 'sober ready' : 'sober repaired with remaining issues');
                    } catch (e) {
                      append(`sober failed: ${e.message}`);
                    } finally {
                      setBusy('');
                    }
                  }}>{busy === 'sober' ? 'Repairing...' : 'Repair / Install'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={async () => {
                    setBusy('sober-opengl');
                    try {
                      await api.post('/container/exec', { cmd: `mkdir -p ~/.var/app/org.vinegarhq.Sober/config/sober && printf '{"use_opengl":true}\\n' > ~/.var/app/org.vinegarhq.Sober/config/sober/config.json` });
                      append('enabled Sober OpenGL fallback');
                    } catch (e) { append(`opengl fallback failed: ${e.message}`); }
                    finally { setBusy(''); }
                  }}>OpenGL Fallback</button>
                  <button className="btn btn-primary btn-sm" disabled={!!busy || sober?.installing} title={sober?.installing ? 'Sober is still installing.' : 'Launch Sober'} onClick={async () => {
                    setBusy('sober-launch');
                    try {
                      const result = await api.launchSober();
                      append(result.success ? 'sober launch running' : `sober launch check: ${result.message || 'not running'}`);
                      openApp('container');
                      setSoberLog(result.output || '');
                      if (!result.output && result.log) {
                        const log = await api.getContainerLog(result.log);
                        setSoberLog(log.output || '');
                      }
                    } catch (e) {
                      append(`launch failed: ${e.message}`);
                    } finally {
                      setBusy('');
                    }
                  }}>{busy === 'sober-launch' ? 'Launching...' : 'Launch Sober'}</button>
                </div>
              </div>
              <div className="gaming-grid">
                <div className="gaming-card"><span>Status</span><strong>{sober?.ready ? 'Ready' : 'Needs work'}</strong><small>Sober launch readiness</small></div>
                <div className="gaming-card"><span>Flatpak ID</span><strong>org.vinegarhq.Sober</strong><small>Flathub package</small></div>
                <div className="gaming-card"><span>Workspace</span><strong>{sober?.status || 'stopped'}</strong><small>{sober?.containerId || 'Linux container'}</small></div>
                {sober?.installing && <div className="gaming-card"><span>Install</span><strong>Running</strong><small>Flatpak is still working</small></div>}
              </div>
              {(sober?.checks || []).map(check => (
                <div key={check.name} className={`diag-row ${check.ok ? 'ok' : 'bad'}`}>
                  <strong>{check.ok ? 'OK' : 'MISS'} {check.name}</strong>
                  <pre>{check.output || 'No output'}</pre>
                </div>
              ))}
              {(sober?.recommendations || []).map(r => <p key={r} className="pkg-tip">{r}</p>)}
              <div className="diag-row">
                <strong>Live Sober log</strong>
                <button className="btn btn-ghost btn-sm" onClick={async () => setSoberLog((await api.getContainerLog('/tmp/app-sober.log')).output || '')}>Tail Log</button>
                <pre>{soberLog || 'No Sober log loaded yet.'}</pre>
              </div>
            </div>
          </section>
        )}

        {tab === 'console' && <Console log={log} />}
      </main>
    </div>
  );
}

function ResultGroup({ title, items = [], busy, onInstall, actionLabel }) {
  return (
    <div className="pkg-list">
      <h3>{title}</h3>
      {items.map(item => (
        <div key={item.id} className="pkg-row">
          <div><strong>{item.icon} {item.name}</strong><p>{item.description}</p></div>
          <button className="btn btn-primary btn-sm" disabled={busy === `catalog:${item.id}`} onClick={() => onInstall(item)}>{actionLabel}</button>
        </div>
      ))}
      {!items.length && <div className="pkg-empty">No bundle results yet.</div>}
    </div>
  );
}

function Console({ log }) {
  return <section className="pkg-section"><div className="pkg-console"><pre>{log.join('\n')}</pre></div></section>;
}
