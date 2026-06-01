import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './ProfileApp.css';

export default function ProfileApp() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => { api.getOsProfile().then(res => { setData(res); setForm(res.profile.preferences?.profile || {}); }); }, []);
  const save = async () => {
    try { const res = await api.updateOsProfile(form); setData(d => ({ ...d, profile: res.profile })); setMsg('Profile saved'); }
    catch (err) { setMsg(err.message); }
  };
  const exportBackup = async () => {
    const res = await fetch('/api/os/backup', { headers: { Authorization: `Bearer ${api.token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'cloudos-backup-manifest.json'; a.click();
    URL.revokeObjectURL(url);
  };
  const profile = data?.profile;
  return (
    <div className="profile-app">
      <header><div className="profile-avatar">{form.avatar || profile?.username?.[0]?.toUpperCase()}</div><div><h2>{form.displayName || profile?.username}</h2><p>{profile?.email}</p></div></header>
      {msg && <div className="profile-msg">{msg}</div>}
      <section>
        <label>Display name</label><input value={form.displayName || ''} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} />
        <label>Avatar text</label><input value={form.avatar || ''} onChange={e => setForm(f => ({ ...f, avatar: e.target.value.slice(0, 2) }))} />
        <label>Status</label><input value={form.status || ''} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} />
        <label>Privacy</label><select value={form.privacy || 'contacts'} onChange={e => setForm(f => ({ ...f, privacy: e.target.value }))}><option>public</option><option>contacts</option><option>private</option></select>
        <button className="btn btn-primary" onClick={save}>Save Profile</button>
      </section>
      <section>
        <h3>Storage</h3>
        <p>{fmt(data?.storage?.total || 0)} · {data?.storage?.files || 0} files · {data?.storage?.directories || 0} folders</p>
      </section>
      <section>
        <h3>Backup / Export</h3>
        <button className="btn btn-ghost" onClick={exportBackup}>Export Backup Manifest</button>
      </section>
    </div>
  );
}
const fmt = (b=0) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b/1024).toFixed(1)} KB` : b < 1073741824 ? `${(b/1048576).toFixed(1)} MB` : `${(b/1073741824).toFixed(2)} GB`;
