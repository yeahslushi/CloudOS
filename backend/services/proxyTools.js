const dns = require('dns').promises;
const net = require('net');

const normalizeTargetUrl = (raw) => {
  const value = String(raw || '').trim();
  if (!value) throw new Error('Missing target URL');
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  const parsed = new URL(withScheme);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only http and https URLs are supported');
  return parsed;
};

const isPrivateIp = (address) => {
  if (!address) return true;
  if (address === '::1') return true;
  if (address.startsWith('fe80:') || address.startsWith('fc') || address.startsWith('fd')) return true;
  if (address.startsWith('::ffff:')) return isPrivateIp(address.slice(7));
  const family = net.isIP(address);
  if (family === 4) {
    const parts = address.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  }
  return false;
};

const assertPublicTarget = async (target) => {
  if (process.env.WEB_PROXY_ALLOW_PRIVATE === '1') return target;

  const hostname = target.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw new Error('Private proxy targets are blocked');
  }

  const literalFamily = net.isIP(hostname);
  const addresses = literalFamily
    ? [{ address: hostname, family: literalFamily }]
    : await dns.lookup(hostname, { all: true, verbatim: false });

  if (!addresses.length || addresses.some((item) => isPrivateIp(item.address))) {
    throw new Error('Private proxy targets are blocked');
  }
  return target;
};

const proxyMetrics = {
  startedAt: new Date().toISOString(),
  requests: 0,
  cacheHits: 0,
  blocked: 0,
  failures: 0,
  lastRequestAt: null,
  lastError: null,
  totalMs: 0,
  recent: [],
};

const recordProxyMetric = ({ ms = 0, cacheHit = false, blocked = false, failed = false, error = '', url = '', engine = 'oxide', status = 0, redirects = [] } = {}) => {
  proxyMetrics.requests += 1;
  proxyMetrics.lastRequestAt = new Date().toISOString();
  proxyMetrics.totalMs += Number(ms) || 0;
  if (cacheHit) proxyMetrics.cacheHits += 1;
  if (blocked) proxyMetrics.blocked += 1;
  if (failed) proxyMetrics.failures += 1;
  if (error) proxyMetrics.lastError = String(error).slice(0, 240);
  proxyMetrics.recent.unshift({
    at: proxyMetrics.lastRequestAt,
    engine,
    url: String(url || '').slice(0, 400),
    host: (() => { try { return new URL(url).host; } catch { return ''; } })(),
    status,
    ms: Math.round(Number(ms) || 0),
    cacheHit: !!cacheHit,
    blocked: !!blocked,
    failed: !!failed,
    redirects: redirects.map((item) => String(item).slice(0, 400)).slice(0, 8),
    error: error ? String(error).slice(0, 240) : '',
  });
  proxyMetrics.recent = proxyMetrics.recent.slice(0, 80);
};

const getProxyRuntimeStatus = () => ({
  ...proxyMetrics,
  enabled: process.env.WEB_PROXY_ENABLED !== '0',
  timeoutMs: Number(process.env.WEB_PROXY_TIMEOUT_MS || 25000),
  rateLimitPerMin: Number(process.env.WEB_PROXY_RATE_LIMIT_PER_MIN || 120),
  privateTargetsAllowed: process.env.WEB_PROXY_ALLOW_PRIVATE === '1',
  avgMs: proxyMetrics.requests ? Math.round(proxyMetrics.totalMs / proxyMetrics.requests) : 0,
});

const loadProxyPasses = () => {
  const raw = process.env.WEB_PROXY_PASSES || '[]';
  try {
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items
      .filter((item) => item && item.id && item.url)
      .map((item) => ({
        id: String(item.id).toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 64),
        label: String(item.label || item.id).slice(0, 80),
        url: String(item.url).slice(0, 800),
        engine: ['oxide', 'scramjet', 'ultraviolet', 'chromium'].includes(item.engine) ? item.engine : 'oxide',
        description: String(item.description || '').slice(0, 240),
      }));
  } catch {
    return [];
  }
};

module.exports = {
  normalizeTargetUrl,
  assertPublicTarget,
  recordProxyMetric,
  getProxyRuntimeStatus,
  loadProxyPasses,
};
