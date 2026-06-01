import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import './HealthCenterApp.css';

const fmtBytes = (value) => {
  if (!Number.isFinite(value)) return '-';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit ? 1 : 0)} ${units[unit]}`;
};

const fmtTime = (value) => {
  if (!Number.isFinite(value)) return '-';
  if (value < 90) return `${Math.round(value)}s`;
  if (value < 7200) return `${Math.round(value / 60)}m`;
  return `${Math.round(value / 3600)}h`;
};

const statusLabel = {
  ok: 'Healthy',
  warning: 'Needs attention',
  critical: 'Critical',
};

export default function HealthCenterApp() {
  const [report, setReport] = useState(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setReport(await api.getHealthCenter());
      setMessage('');
    } catch (err) {
      setMessage(err.message || 'Health check failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  const counts = useMemo(() => {
    const items = report?.checks || [];
    return {
      ok: items.filter((item) => item.status === 'ok').length,
      warning: items.filter((item) => item.status === 'warning').length,
      critical: items.filter((item) => item.status === 'critical').length,
    };
  }, [report]);

  const rebuildIndex = async () => {
    try {
      setMessage('Rebuilding file index...');
      await api.rebuildFileIndex();
      await load();
      setMessage('File index rebuilt');
    } catch (err) {
      setMessage(err.message || 'Index rebuild failed');
    }
  };

  const cleanupTrash = async () => {
    try {
      setMessage('Cleaning trash...');
      await api.cleanupDisk('trash');
      await load();
      setMessage('Trash cleaned');
    } catch (err) {
      setMessage(err.message || 'Cleanup failed');
    }
  };

  return (
    <div className="health-app">
      <header className="health-header">
        <div>
          <h2>Health Center</h2>
          <p>CloudOS runtime, workspace, storage, proxy, and repair status</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={load} disabled={loading}>{loading ? 'Checking...' : 'Refresh'}</button>
      </header>

      {message && <div className="health-message">{message}</div>}

      <section className={`health-summary ${report?.overall || 'ok'}`}>
        <div>
          <span>Overall</span>
          <strong>{statusLabel[report?.overall] || 'Checking'}</strong>
          <em>{report?.checkedAt ? new Date(report.checkedAt).toLocaleTimeString() : 'Waiting for first scan'}</em>
        </div>
        <div className="health-rings">
          <Metric label="Healthy" value={counts.ok} />
          <Metric label="Attention" value={counts.warning} />
          <Metric label="Critical" value={counts.critical} />
        </div>
      </section>

      <div className="health-grid">
        <Panel title="Runtime">
          <Fact label="Uptime" value={fmtTime(report?.system?.uptime)} />
          <Fact label="Heap" value={fmtBytes(report?.system?.memory?.heapUsed)} />
          <Fact label="Latency mode" value={report?.system?.latencyMode || '-'} />
          <Fact label="Node capacity" value={report?.system?.node?.mode || report?.system?.node?.status || '-'} />
        </Panel>

        <Panel title="Storage">
          <progress max="1" value={Math.min(report?.storage?.ratio || 0, 1)} />
          <Fact label="Used" value={`${fmtBytes(report?.storage?.usage?.total)} of ${fmtBytes(report?.storage?.quota)}`} />
          <Fact label="Files" value={report?.storage?.usage?.files ?? '-'} />
          <button className="btn btn-ghost btn-sm" onClick={cleanupTrash}>Empty Trash</button>
        </Panel>

        <Panel title="Browser Proxy">
          <Fact label="Status" value={report?.proxy?.enabled ? 'Enabled' : 'Disabled'} />
          <Fact label="Average" value={`${report?.proxy?.avgMs || 0}ms`} />
          <Fact label="Cache hits" value={report?.proxy?.cacheHits ?? 0} />
          <Fact label="Blocked" value={report?.proxy?.blocked ?? 0} />
        </Panel>

        <Panel title="Workspace">
          <Fact label="State" value={report?.workspace?.status || '-'} />
          <Fact label="Container" value={report?.workspace?.containerId || 'Not started'} />
          <Fact label="Image" value={report?.workspace?.image || '-'} />
          <Fact label="Display" value={report?.workspace?.display || '-'} />
        </Panel>
      </div>

      <section className="health-panel">
        <div className="health-panel-title">
          <h3>Checks</h3>
          <button className="btn btn-ghost btn-sm" onClick={rebuildIndex}>Rebuild Index</button>
        </div>
        <div className="health-check-list">
          {(report?.checks || []).map((check) => (
            <div className={`health-check ${check.status}`} key={check.id}>
              <span />
              <div>
                <strong>{check.label}</strong>
                <em>{check.detail}</em>
              </div>
            </div>
          ))}
          {!report?.checks?.length && <p className="health-empty">No health checks loaded yet.</p>}
        </div>
      </section>

      <div className="health-grid lower">
        <Panel title="Install Queue">
          <Fact label="Active" value={report?.installs?.active?.length ?? 0} />
          <Fact label="Failed" value={report?.installs?.failed?.length ?? 0} />
          {(report?.installs?.recent || []).slice(0, 3).map((job) => (
            <MiniRow key={job.jobId || job.appId} label={job.app?.name || job.appId} value={job.status} />
          ))}
        </Panel>

        <Panel title="Notifications">
          <Fact label="Unread" value={report?.notifications?.unread ?? 0} />
          {(report?.notifications?.recent || []).slice(0, 4).map((item) => (
            <MiniRow key={item.id || item.createdAt} label={item.title} value={item.read ? 'read' : 'new'} />
          ))}
        </Panel>

        <Panel title="Activity">
          {(report?.activity || []).slice(0, 5).map((item) => (
            <MiniRow key={item.id || item.createdAt} label={item.title} value={item.category} />
          ))}
          {!report?.activity?.length && <p className="health-empty">No recent activity.</p>}
        </Panel>
      </div>
    </div>
  );
}

function Metric({ label, value }) {
  return <div><strong>{value}</strong><span>{label}</span></div>;
}

function Panel({ title, children }) {
  return <section className="health-panel"><h3>{title}</h3>{children}</section>;
}

function Fact({ label, value }) {
  return <div className="health-fact"><span>{label}</span><strong>{value}</strong></div>;
}

function MiniRow({ label, value }) {
  return <div className="health-mini-row"><span>{label || '-'}</span><em>{value || '-'}</em></div>;
}
