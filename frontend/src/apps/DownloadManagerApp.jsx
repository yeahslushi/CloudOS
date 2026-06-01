import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import { useWM } from '../components/WindowManager';
import './DownloadManagerApp.css';

export default function DownloadManagerApp() {
  const { openApp } = useWM();
  const [downloads, setDownloads] = useState([]);
  const load = () => api.getBrowserDownloads().then(res => setDownloads(res.downloads || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  return (
    <div className="downloads-app">
      <header><h2>Downloads</h2><div><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button><button className="btn btn-danger btn-sm" onClick={async () => { await api.clearBrowserDownloads(); load(); }}>Clear</button></div></header>
      {!downloads.length && <div className="downloads-empty">No downloads yet.</div>}
      {downloads.map(item => (
        <div className="download-row" key={item.path}>
          <span>⬇️</span>
          <div><strong>{item.name}</strong><em>{fmt(item.size)} · {new Date(item.modifiedAt).toLocaleString()}</em></div>
          <a href={api.downloadUrl(item.path)}>Save</a>
          <button onClick={() => openApp('files', { initialPath: '/Downloads' })}>Show</button>
        </div>
      ))}
    </div>
  );
}
const fmt = (b=0) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b/1024).toFixed(1)} KB` : `${(b/1048576).toFixed(1)} MB`;
