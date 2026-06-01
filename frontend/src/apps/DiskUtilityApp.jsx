import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './DiskUtilityApp.css';

export default function DiskUtilityApp() {
  const [disk, setDisk] = useState(null);
  const load = () => api.getDiskUsage().then(setDisk).catch(() => {});
  useEffect(() => { load(); }, []);
  const clean = async target => { await api.cleanupDisk(target); load(); };
  return (
    <div className="disk-app">
      <header><h2>Disk Utility</h2><button className="btn btn-ghost btn-sm" onClick={load}>Scan</button></header>
      <section><h3>Storage</h3><progress max={disk?.quota || 1} value={disk?.usage?.total || 0} /><p>{fmt(disk?.usage?.total)} used of {fmt(disk?.quota)}</p></section>
      <section><h3>Cleanup</h3><div className="disk-row"><span>Downloads</span><strong>{fmt(disk?.cleanup?.downloads)}</strong><button onClick={() => clean('downloads')}>Clear</button></div><div className="disk-row"><span>Trash</span><strong>{fmt(disk?.cleanup?.trash)}</strong><button onClick={() => clean('trash')}>Empty</button></div></section>
      <section><h3>Index</h3><button className="btn btn-primary" onClick={() => api.rebuildFileIndex().then(load)}>Rebuild File Index</button></section>
    </div>
  );
}
const fmt = (b=0) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b/1024).toFixed(1)} KB` : b < 1073741824 ? `${(b/1048576).toFixed(1)} MB` : `${(b/1073741824).toFixed(2)} GB`;
