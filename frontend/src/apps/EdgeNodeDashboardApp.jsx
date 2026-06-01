import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './EdgeNodeDashboardApp.css';

export default function EdgeNodeDashboardApp() {
  const [node, setNode] = useState(null);
  const [health, setHealth] = useState(null);
  const load = async () => {
    const [n, h] = await Promise.allSettled([api.getNodeStatus(), api.getHealthCenter()]);
    if (n.status === 'fulfilled') setNode(n.value.node);
    if (h.status === 'fulfilled') setHealth(h.value);
  };
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);

  return (
    <div className="edge-app">
      <header><h2>Edge Node</h2><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></header>
      <div className="edge-grid">
        <Card label="Region" value={node?.region || 'local'} detail={node?.label || 'CloudOS node'} />
        <Card label="Capacity" value={node?.maxUsers ? `${node.activeUsers}/${node.maxUsers}` : 'Unlimited'} detail="Active sessions" />
        <Card label="Health" value={health?.overall || 'checking'} detail={`${health?.checks?.length || 0} checks`} />
        <Card label="Fallback" value={node?.fallbackUrl ? 'Ready' : 'None'} detail={node?.fallbackUrl || 'No failover URL'} />
      </div>
      <section>
        <h3>Runtime</h3>
        {(health?.checks || []).slice(0, 10).map((check) => (
          <div className={`edge-row ${check.status}`} key={check.id}><strong>{check.label}</strong><span>{check.detail}</span></div>
        ))}
      </section>
    </div>
  );
}

function Card({ label, value, detail }) {
  return <div className="edge-card"><span>{label}</span><strong>{value}</strong><em>{detail}</em></div>;
}
