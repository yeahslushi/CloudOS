import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import './NetworkApp.css';

const STORAGE_KEY = 'cloudos_browser_proxy';
const PROFILES_KEY = 'cloudos_network_profiles';

const DEFAULT_PROFILES = [
  {
    id: 'direct',
    name: 'Direct server route',
    type: 'Direct',
    proxy: '',
    description: 'Use the CloudOS server network without a proxy.',
    trust: 'Fastest',
  },
  {
    id: 'socks-local',
    name: 'Local SOCKS gateway',
    type: 'SOCKS5',
    proxy: 'socks5://127.0.0.1:1080',
    description: 'Works with SSH dynamic forwarding or a local VPN sidecar.',
    trust: 'Private',
  },
  {
    id: 'vpn-http-gateway',
    name: 'VPN gateway HTTP',
    type: 'HTTP',
    proxy: 'http://vpn-gateway:8888',
    description: 'Route Chromium traffic through the optional VPN sidecar HTTP proxy.',
    trust: 'VPN-backed',
  },
  {
    id: 'vpn-socks-gateway',
    name: 'VPN gateway SOCKS',
    type: 'VPN',
    proxy: 'socks5://vpn-gateway:1080',
    description: 'Route Chromium traffic through the optional VPN sidecar SOCKS proxy.',
    trust: 'VPN-backed',
  },
  {
    id: 'privacy-http',
    name: 'Privacy gateway HTTP',
    type: 'Proxy',
    proxy: 'http://privacy-gateway:8118',
    description: 'Optional docker compose privacy profile using Privoxy over Tor.',
    trust: 'Private',
  },
  {
    id: 'privacy-socks',
    name: 'Privacy gateway SOCKS',
    type: 'SOCKS5',
    proxy: 'socks5://privacy-gateway:9050',
    description: 'Direct SOCKS route through the optional privacy gateway sidecar.',
    trust: 'Private',
  },
];
const LEGACY_PROFILE_IDS = new Set(['http-gateway', 'wireguard-lan']);

const loadProfiles = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]');
    const custom = saved.filter(p => !DEFAULT_PROFILES.some(d => d.id === p.id) && !LEGACY_PROFILE_IDS.has(p.id));
    return [...DEFAULT_PROFILES, ...custom];
  } catch {
    return DEFAULT_PROFILES;
  }
};

const saveProxy = (proxy) => {
  localStorage.setItem(STORAGE_KEY, proxy);
  window.dispatchEvent(new CustomEvent('cloudos:browser-proxy-change', { detail: { proxy } }));
};

export default function NetworkApp() {
  const [profiles, setProfiles] = useState(loadProfiles);
  const [activeProxy, setActiveProxy] = useState(localStorage.getItem(STORAGE_KEY) || '');
  const [form, setForm] = useState({ name: '', type: 'SOCKS5', proxy: '', description: '' });
  const [message, setMessage] = useState('Browser route manager ready');
  const [vpnStatus, setVpnStatus] = useState(null);
  const [routeCheck, setRouteCheck] = useState(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    api.get('/network/vpn/presets').then(({ presets = [], status }) => {
      setVpnStatus(status);
      setProfiles(current => {
        const merged = [...current];
        presets.forEach(preset => {
          if (!merged.some(p => p.id === preset.id)) merged.push(preset);
        });
        return merged;
      });
    }).catch(() => {});
  }, []);

  const activeProfile = useMemo(
    () => profiles.find(p => p.proxy === activeProxy) || profiles[0],
    [profiles, activeProxy]
  );

  const persistProfiles = (next) => {
    setProfiles(next);
    localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
  };

  const activate = (profile) => {
    setActiveProxy(profile.proxy);
    saveProxy(profile.proxy);
    setMessage(`${profile.name} applied. Open Browser will use this route; running Browser windows update live.`);
  };

  const addProfile = (e) => {
    e.preventDefault();
    const next = {
      id: `custom-${Date.now()}`,
      name: form.name.trim(),
      type: form.type.trim() || 'Proxy',
      proxy: form.proxy.trim(),
      description: form.description.trim() || 'Custom browser route',
      trust: 'Custom',
    };
    if (!next.name) return;
    persistProfiles([...profiles, next]);
    setForm({ name: '', type: 'SOCKS5', proxy: '', description: '' });
    setMessage(`${next.name} saved`);
  };

  const removeProfile = (profile) => {
    if (DEFAULT_PROFILES.some(p => p.id === profile.id)) return;
    const next = profiles.filter(p => p.id !== profile.id);
    persistProfiles(next);
    if (activeProxy === profile.proxy) activate(next[0] || DEFAULT_PROFILES[0]);
  };

  const checkRoute = async () => {
    setChecking(true);
    try {
      const d = await api.checkVpnRoute();
      setRouteCheck(d);
      setMessage(d.ok ? `Server egress IP: ${d.ip}` : `Route check failed: ${d.error}`);
    } catch (e) {
      setMessage(`Route check failed: ${e.message}`);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="network-app">
      <section className="network-overview">
        <div>
          <div className="network-kicker">OxideOS networking</div>
          <h2>Browser VPN and proxy routing</h2>
          <p>Chromium can be routed through proxy or VPN gateway profiles. A full device VPN still belongs in the Docker/Linux host, but this gives the browser a real controlled route.</p>
        </div>
        <div className="network-card active-route">
          <span>Active route</span>
          <strong>{activeProfile?.name || 'Direct server route'}</strong>
          <code>{activeProxy || 'server default'}</code>
          <button className="btn btn-primary btn-sm" onClick={checkRoute} disabled={checking}>{checking ? 'Checking...' : 'Check IP'}</button>
          {routeCheck && <small>{routeCheck.ok ? routeCheck.ip : routeCheck.error}</small>}
        </div>
      </section>

      <div className="network-grid">
        <section className="network-card profile-list">
          <div className="network-section-head">
            <h3>Route Profiles</h3>
            <button onClick={() => activate(DEFAULT_PROFILES[0])}>Clear Route</button>
          </div>
          {profiles.map(profile => (
            <div key={profile.id} className={`network-profile ${profile.proxy === activeProxy ? 'selected' : ''}`}>
              <div className="profile-main">
                <div className="profile-icon">{profile.type === 'VPN' ? '🛡️' : profile.type === 'Direct' ? '🌐' : '⇄'}</div>
                <div>
                  <div className="profile-title">{profile.name}</div>
                  <div className="profile-desc">{profile.description}</div>
                  <code>{profile.proxy || 'no proxy'}</code>
                </div>
              </div>
              <div className="profile-actions">
                <span>{profile.trust}</span>
                <button onClick={() => activate(profile)}>{profile.proxy === activeProxy ? 'Active' : 'Use'}</button>
                {!DEFAULT_PROFILES.some(p => p.id === profile.id) && <button onClick={() => removeProfile(profile)}>Delete</button>}
              </div>
            </div>
          ))}
        </section>

        <section className="network-card">
          <h3>Add Gateway</h3>
          <form className="network-form" onSubmit={addProfile}>
            <label>Name<input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="My VPN exit" /></label>
            <label>Type<select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}><option>SOCKS5</option><option>HTTP</option><option>HTTPS</option><option>VPN</option></select></label>
            <label>Proxy URL<input value={form.proxy} onChange={e => setForm(f => ({ ...f, proxy: e.target.value }))} placeholder="socks5://host:1080" /></label>
            <label>Description<input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What this route is for" /></label>
            <button className="btn btn-primary" type="submit">Save Profile</button>
          </form>

          <div className="network-note">
            <strong>Linux host mode</strong>
            <p>For a true OS-wide VPN, run WireGuard/OpenVPN on the host or expose it as a SOCKS/HTTP gateway, then point this app at that gateway.</p>
          </div>

          {vpnStatus && (
            <div className="network-note vpn-note">
              <strong>Sidecar preset</strong>
              <p>{vpnStatus.provider} gateway: {vpnStatus.enabled ? 'enabled' : 'configured but profile not started'}</p>
              <code>{vpnStatus.socksUrl}</code>
              <code>{vpnStatus.httpUrl}</code>
            </div>
          )}
        </section>
      </div>

      <footer className="network-status">
        <span className={activeProxy ? 'online' : 'neutral'}>{activeProxy ? 'Protected browser route configured' : 'Direct route configured'}</span>
        <span>{message}</span>
      </footer>
    </div>
  );
}
