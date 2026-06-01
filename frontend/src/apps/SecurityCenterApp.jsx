import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './SecurityCenterApp.css';

export default function SecurityCenterApp() {
  const [report, setReport] = useState(null);
  const load = () => api.getSecurityReport().then(setReport).catch(() => {});
  useEffect(() => { load(); }, []);
  return (
    <div className="security-app">
      <header><h2>Security Center</h2><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></header>
      <div className="security-grid">
        <Card title="Session" value={report?.session?.user || '—'} detail={report?.session?.role || ''} />
        <Card title="Linux Isolation" value={report?.container?.status || 'unknown'} detail={report?.container?.containerId || ''} />
        <Card title="Unread Alerts" value={report?.unreadNotifications ?? '—'} detail="notifications" />
        <Card title="Permissions" value={report?.permissions?.length ?? '—'} detail="grants" />
      </div>
      <section>
        <h3>Doctor Checks</h3>
        {(report?.doctor?.checks || []).map(check => <div className={`sec-row ${check.ok ? 'ok' : 'bad'}`} key={check.id}><strong>{check.label}</strong><span>{check.detail}</span></div>)}
      </section>
      <section>
        <h3>App Permissions</h3>
        {(report?.permissions || []).map(p => <div className="sec-row" key={p.appId}><strong>{p.appId}</strong><span>{p.permissions.join(', ')}</span></div>)}
      </section>
    </div>
  );
}
function Card({ title, value, detail }) { return <div className="security-card"><span>{title}</span><strong>{value}</strong><em>{detail}</em></div>; }
