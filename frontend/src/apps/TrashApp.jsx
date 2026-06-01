import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './TrashApp.css';

export default function TrashApp() {
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState('');
  const load = () => api.listTrash().then(res => setItems(res.items || [])).catch(err => setMsg(err.message));
  useEffect(() => { load(); }, []);
  const restore = async (item) => {
    try { await api.restoreTrash(item.trashedName); setMsg(`Restored ${item.originalPath}`); load(); }
    catch (err) { setMsg(err.message); }
  };
  return (
    <div className="trash-app">
      <header><h2>Trash</h2><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></header>
      {msg && <div className="trash-msg">{msg}</div>}
      {!items.length && <div className="trash-empty">Trash is empty.</div>}
      {items.map(item => (
        <div className="trash-row" key={item.trashedName}>
          <span>{item.type === 'directory' ? '📁' : '📄'}</span>
          <div><strong>{item.originalPath}</strong><em>Deleted {new Date(item.deletedAt).toLocaleString()}</em></div>
          <button onClick={() => restore(item)}>Restore</button>
        </div>
      ))}
    </div>
  );
}
