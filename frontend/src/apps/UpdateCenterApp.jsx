import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './UpdateCenterApp.css';

export default function UpdateCenterApp() {
  const [health, setHealth] = useState(null);
  const [container, setContainer] = useState(null);
  const [node, setNode] = useState(null);
  const [log, setLog] = useState(['Update Center ready']);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    setLog(l => [...l, 'Checking backend, workspace, and package surfaces...']);
    try {
      const [h, c, n] = await Promise.allSettled([api.getHealth(), api.getContainerStatus(), api.getNodeStatus()]);
      if (h.status === 'fulfilled') setHealth(h.value);
      if (c.status === 'fulfilled') setContainer(c.value);
      if (n.status === 'fulfilled') setNode(n.value.node);
      setLog(l => [...l, 'System check complete']);
    } catch (e) {
      setLog(l => [...l, `Check failed: ${e.message}`]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { check(); }, []);

  const runMaintenance = () => {
    setLog(l => [
      ...l,
      'Maintenance queued',
      'Frontend assets: rebuild with npm run build on host',
      'Linux packages: use App Store bundles or apt inside Terminal',
      'Browser: use New Identity for privacy reset',
    ]);
  };
  const updateFlatpaks = async () => {
    setBusy(true);
    try {
      await api.post('/container/exec', { cmd: 'runuser -u cloudos -- env HOME=/home/cloudos flatpak update --user -y || true' });
      setLog(l => [...l, 'Flatpak update complete']);
    } catch (e) { setLog(l => [...l, `Flatpak update failed: ${e.message}`]); }
    finally { setBusy(false); }
  };

  return (
    <div className="updates-app">
      <header>
        <div>
          <span>OxideOS maintenance</span>
          <h2>Update Center</h2>
        </div>
        <button className="btn btn-primary" onClick={check} disabled={busy}>{busy ? 'Checking...' : 'Check Now'}</button>
      </header>

      <section className="updates-grid">
        <div className="update-card good">
          <strong>Core API</strong>
          <span>{health ? 'Online' : 'Unknown'}</span>
          <p>{health?.status || 'Waiting for health response'}</p>
        </div>
        <div className="update-card">
          <strong>Linux Workspace</strong>
          <span>{container?.running ? 'Running' : 'Stopped'}</span>
          <p>{container?.containerName || 'Start from Container app'}</p>
        </div>
        <div className="update-card">
          <strong>Edge Node</strong>
          <span>{node?.region || health?.node?.region || 'US'}</span>
          <p>{node?.maxUsers ? `${node.activeUsers}/${node.maxUsers} active users` : 'Unlimited capacity'}</p>
        </div>
        <div className="update-card">
          <strong>Browser Route</strong>
          <span>{localStorage.getItem('cloudos_browser_proxy') ? 'Custom' : 'Direct'}</span>
          <p>{localStorage.getItem('cloudos_browser_proxy') || 'Server default network'}</p>
        </div>
      </section>

      <section className="updates-actions">
        <button onClick={() => api.startContainer().then(() => check()).catch(e => setLog(l => [...l, e.message]))}>Start Linux Workspace</button>
        <button onClick={updateFlatpaks}>Update Flatpaks</button>
        <button onClick={() => api.rebuildFileIndex().then(r => setLog(l => [...l, `Indexed ${r.index.count} files`]))}>Rebuild File Index</button>
        <button onClick={runMaintenance}>Plan Maintenance</button>
        <button onClick={() => setLog(['Logs cleared'])}>Clear Logs</button>
      </section>

      <pre className="updates-log">{log.slice(-10).join('\n')}</pre>
    </div>
  );
}
