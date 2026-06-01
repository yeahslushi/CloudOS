const VPN_PRESETS = [
  {
    id: 'pterodactyl-au-wireguard-socks',
    name: 'Pterodactyl AU WireGuard Gateway',
    type: 'SOCKS5',
    proxy: process.env.VPN_GATEWAY_SOCKS_URL || 'socks5://vpn-gateway:1080',
    description: 'Use a WireGuard sidecar as a SOCKS5 exit for Browser and container apps.',
    trust: 'VPN-backed',
    env: [
      'VPN_PROVIDER=wireguard',
      'WG_CONF_DIR=/config/wireguard',
      'SOCKS_PORT=1080',
      'HTTP_PROXY_PORT=8888',
    ],
  },
  {
    id: 'pterodactyl-au-wireguard-http',
    name: 'Pterodactyl AU HTTP Gateway',
    type: 'HTTP',
    proxy: process.env.VPN_GATEWAY_HTTP_URL || 'http://vpn-gateway:8888',
    description: 'HTTP proxy route exposed by the VPN sidecar for Chromium-compatible clients.',
    trust: 'VPN-backed',
    env: [
      'VPN_PROVIDER=wireguard',
      'WG_CONF_DIR=/config/wireguard',
      'HTTP_PROXY_PORT=8888',
    ],
  },
  {
    id: 'privacy-tor-http',
    name: 'Tor Privacy HTTP',
    type: 'HTTP',
    proxy: 'http://privacy-gateway:8118',
    description: 'Existing compose privacy profile: Privoxy over Tor.',
    trust: 'Private',
  },
  {
    id: 'privacy-tor-socks',
    name: 'Tor Privacy SOCKS',
    type: 'SOCKS5',
    proxy: 'socks5://privacy-gateway:9050',
    description: 'Existing compose privacy profile: direct Tor SOCKS route.',
    trust: 'Private',
  },
];

const getVpnStatus = () => ({
  enabled: process.env.VPN_GATEWAY_ENABLED === '1',
  provider: process.env.VPN_PROVIDER || 'wireguard',
  socksUrl: process.env.VPN_GATEWAY_SOCKS_URL || 'socks5://vpn-gateway:1080',
  httpUrl: process.env.VPN_GATEWAY_HTTP_URL || 'http://vpn-gateway:8888',
  note: 'Browser routing uses proxy URLs. Full container routing should be handled by the host, Docker network, or the vpn-gateway sidecar.',
});

const getRouteCheck = async () => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch('https://api.ipify.org?format=json', { signal: controller.signal });
    const data = await res.json();
    return { ok: true, ip: data.ip, checkedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: err.message, checkedAt: new Date().toISOString() };
  } finally {
    clearTimeout(timeout);
  }
};

const getVpnPresets = () => VPN_PRESETS;

module.exports = { getVpnPresets, getVpnStatus, getRouteCheck };
