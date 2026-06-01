import React, { useEffect, useMemo, useState } from 'react';
import './NotesApp.css';

const KEY = 'cloudos_notes_v2';
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export default function NotesApp() {
  const [notes, setNotes] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  });
  const [activeId, setActiveId] = useState(notes[0]?.id || '');
  const [query, setQuery] = useState('');

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(notes)); }, [notes]);

  const active = notes.find(n => n.id === activeId);
  const filtered = useMemo(() => notes.filter(n => `${n.title} ${n.body}`.toLowerCase().includes(query.toLowerCase())), [notes, query]);

  const createNote = () => {
    const n = { id: uid(), title: 'Untitled note', body: '', updatedAt: Date.now() };
    setNotes(ns => [n, ...ns]);
    setActiveId(n.id);
  };
  const update = (patch) => setNotes(ns => ns.map(n => n.id === activeId ? { ...n, ...patch, updatedAt: Date.now() } : n));
  const remove = () => {
    const next = notes.filter(n => n.id !== activeId);
    setNotes(next);
    setActiveId(next[0]?.id || '');
  };

  return (
    <div className="notes-app">
      <aside className="notes-sidebar">
        <div className="notes-top"><strong>Notes</strong><button className="btn btn-primary btn-sm" onClick={createNote}>+ New</button></div>
        <input placeholder="Search notes…" value={query} onChange={e => setQuery(e.target.value)} />
        <div className="notes-list">
          {filtered.map(n => <button key={n.id} className={`note-row ${n.id === activeId ? 'active' : ''}`} onClick={() => setActiveId(n.id)}>
            <span>{n.title || 'Untitled note'}</span>
            <small>{new Date(n.updatedAt).toLocaleString([], { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })}</small>
          </button>)}
          {!filtered.length && <div className="notes-empty">No notes yet.</div>}
        </div>
      </aside>
      <main className="notes-editor">
        {active ? <>
          <div className="notes-actions"><input className="note-title" value={active.title} onChange={e => update({ title: e.target.value })} /><button className="btn btn-danger btn-sm" onClick={remove}>Delete</button></div>
          <textarea value={active.body} onChange={e => update({ body: e.target.value })} placeholder="Write anything…" />
        </> : <div className="notes-welcome"><div>🗒️</div><h2>No note selected</h2><p>Create a note to start writing.</p><button className="btn btn-primary" onClick={createNote}>Create note</button></div>}
      </main>
    </div>
  );
}
