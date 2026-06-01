import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './ActivityTimelineApp.css';

export default function ActivityTimelineApp() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.getActivity().then(res => setItems(res.activity || [])).catch(() => {}); }, []);
  return (
    <div className="activity-app">
      <header><h2>Activity Timeline</h2><button className="btn btn-ghost btn-sm" onClick={() => api.getActivity().then(res => setItems(res.activity || []))}>Refresh</button></header>
      {!items.length && <div className="activity-empty">No activity recorded yet.</div>}
      {items.map(item => (
        <div className="activity-row" key={item.id}>
          <span>{icon(item.category)}</span>
          <div><strong>{item.title}</strong><p>{item.body}</p><em>{new Date(item.at).toLocaleString()}</em></div>
        </div>
      ))}
    </div>
  );
}
const icon = c => ({ files:'📄', install:'📦', notification:'🔔', launch:'🚀', disk:'💽' }[c] || '•');
