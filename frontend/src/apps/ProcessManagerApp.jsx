import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { useWM } from '../components/WindowManager';
import './ProcessManagerApp.css';

export default function ProcessManagerApp() {
  const { allWindows, closeWindow, bringToFront } = useWM();
  const [data, setData] = useState(null);

  const load = () => api.getProcesses().then(setData).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);

  return (
    <div className="proc-app">
      <header><h2>Process Manager</h2><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></header>
      <section>
        <h3>CloudOS Windows</h3>
        {allWindows.map(win => (
          <div className="proc-row" key={win.id}>
            <div><strong>{win.icon} {win.title}</strong><span>{win.appType} · workspace {win.workspace + 1}</span></div>
            <button onClick={() => bringToFront(win.id)}>Focus</button>
            <button className="danger" onClick={() => closeWindow(win.id)}>Close</button>
          </div>
        ))}
      </section>
      <section>
        <h3>Linux Workspace</h3>
        <div className="proc-card">{data?.container?.status || 'stopped'} · CPU {data?.container?.cpu || '—'} · MEM {data?.container?.mem || '—'}</div>
        {(data?.container?.processes || []).map(p => <div className="proc-row" key={p.pid}><div><strong>{p.command}</strong><span>pid {p.pid}</span></div><em>{p.cpu}% CPU · {p.mem}% MEM</em></div>)}
      </section>
      <section>
        <h3>Tracked Linux Apps</h3>
        {(data?.linuxApps || []).slice(0, 20).map(app => <div className="proc-row" key={app.desktopFile}><div><strong>{app.name}</strong><span>{app.exec}</span></div></div>)}
      </section>
      <section>
        <h3>Running Installs</h3>
        {(data?.installs || []).map(job => <div className="proc-row" key={job.jobId}><div><strong>{job.app?.name || job.appId}</strong><span>{job.status}</span></div><progress max="100" value={job.progress || 0} /></div>)}
      </section>
    </div>
  );
}
