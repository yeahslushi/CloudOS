import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './ProxyInspectorApp.css';

export default function ProxyInspectorApp() {
  const [status, setStatus] = useState(null);
  const [engines, setEngines] = useState([]);
  const [passes, setPasses] = useState([]);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const [s, e, p] = await Promise.all([api.getProxyStatus(), api.getProxyEngines(), api.getProxyPasses()]);
      setStatus(s.proxy);
      setEngines(e.engines || []);
      setPasses(p.passes || []);
      setMsg('');
    } catch (err) {
      setMsg(err.message || 'Proxy status unavailable');
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="proxy-inspector">
      <header>
        <div>
          <h2>Proxy Inspector</h2>
          <p>Routing health, engine availability, latency, cache, and blocked targets</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button>
      </header>

      {msg && <div className="proxy-msg">{msg}</div>}

      <div className="proxy-grid">
        <Card label="Status" value={status?.enabled ? 'Enabled' : 'Disabled'} detail={`${status?.requests || 0} requests`} />
        <Card label="Average" value={`${status?.avgMs || 0}ms`} detail="Proxy response time" />
        <Card label="Cache" value={`${status?.cacheHits || 0}`} detail={`${status?.cacheEntries || 0} entries`} />
        <Card label="Blocked" value={`${status?.blocked || 0}`} detail="Private/internal targets" />
        <Card label="Failures" value={`${status?.failures || 0}`} detail={status?.lastError || 'No recent error'} />
      </div>

      <section>
        <h3>Engines</h3>
        <div className="engine-list">
          {engines.map((engine) => (
            <div className={`engine-row ${engine.available ? 'ok' : 'bad'}`} key={engine.id}>
              <div>
                <strong>{engine.label}</strong>
                <span>{engine.description}</span>
              </div>
              <em>{engine.mode}{engine.version ? ` · ${engine.version}` : ''}</em>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3>Custom Passes</h3>
        <div className="pass-list">
          {passes.map((pass) => (
            <button key={pass.id} onClick={() => window.open(api.proxyPassUrl(pass.id), '_blank', 'noopener,noreferrer')}>
              <strong>{pass.label}</strong>
              <span>{pass.url}</span>
              <em>{pass.engine}</em>
            </button>
          ))}
          {!passes.length && <p className="proxy-empty">No custom passes configured. Add WEB_PROXY_PASSES in .env.</p>}
        </div>
      </section>

      <section>
        <h3>Recent Requests</h3>
        <div className="request-list">
          {(status?.recent || []).map((item, index) => (
            <div className={`request-row ${item.blocked ? 'blocked' : item.failed ? 'failed' : ''}`} key={`${item.at}-${index}`}>
              <div>
                <strong>{item.host || item.url || 'request'}</strong>
                <span>{item.url}</span>
              </div>
              <em>{item.engine} · {item.status || '-'} · {item.ms}ms{item.cacheHit ? ' · cache' : ''}</em>
            </div>
          ))}
          {!status?.recent?.length && <p className="proxy-empty">No proxy requests recorded yet.</p>}
        </div>
      </section>

      <footer>
        Human verification pages and drag challenges usually require the full Chromium Browser app. The HTML bridge can inspect and route, but it should not bypass verification.
      </footer>
    </div>
  );
}

function Card({ label, value, detail }) {
  return <div className="proxy-card"><span>{label}</span><strong>{value}</strong><em>{detail}</em></div>;
}
