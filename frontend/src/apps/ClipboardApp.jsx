import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './ClipboardApp.css';

export default function ClipboardApp() {
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const load = () => api.getClipboard().then(res => setItems(res.clipboard || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const save = async () => { await api.setClipboard(text, 'Clipboard Manager'); setText(''); load(); };
  return (
    <div className="clipboard-app">
      <header><h2>Clipboard</h2><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></header>
      <section><textarea value={text} onChange={e => setText(e.target.value)} placeholder="Add clipboard text..." /><button className="btn btn-primary" onClick={save}>Save</button></section>
      {items.map(item => <div className="clip-row" key={item.id}><pre>{item.text}</pre><button onClick={() => navigator.clipboard?.writeText(item.text)}>Copy</button><span>{new Date(item.at).toLocaleString()}</span></div>)}
    </div>
  );
}
