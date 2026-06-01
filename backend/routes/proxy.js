const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { normalizeProxy } = require('../services/browser');
const {
  normalizeTargetUrl,
  assertPublicTarget,
  recordProxyMetric,
  getProxyRuntimeStatus,
  loadProxyPasses,
} = require('../services/proxyTools');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const WEB_PROXY_ENABLED = process.env.WEB_PROXY_ENABLED !== '0';
const PROXY_TIMEOUT_MS = Number(process.env.WEB_PROXY_TIMEOUT_MS || 25000);
const PROXY_CACHE_TTL_MS = Number(process.env.WEB_PROXY_CACHE_TTL_MS || 15000);
const PROXY_CACHE_MAX_BYTES = Number(process.env.WEB_PROXY_CACHE_MAX_BYTES || 1024 * 1024);
const PROXY_MAX_REDIRECTS = Number(process.env.WEB_PROXY_MAX_REDIRECTS || 5);
const responseCache = new Map();

const proxyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.WEB_PROXY_RATE_LIMIT_PER_MIN || 120),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Proxy rate limit exceeded. Please slow down and retry.' },
});

const escapeHtml = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const renderErrorPage = (status, title, detail, target = '') => `<!doctype html>
<html><head><meta charset="utf-8"><title>${status} ${title}</title>
<style>
body{margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e5eefc;display:grid;place-items:center;min-height:100vh}
main{width:min(680px,calc(100vw - 40px));background:#11182b;border:1px solid #26324f;border-radius:14px;padding:28px;box-shadow:0 24px 80px #0006}
h1{margin:0 0 10px;font-size:24px}p{color:#aebbd4;line-height:1.55}code{background:#0a0f1d;border:1px solid #26324f;padding:3px 6px;border-radius:6px}
</style></head><body><main><h1>${status} ${escapeHtml(title)}</h1><p>${escapeHtml(detail)}</p>${target ? `<p><code>${escapeHtml(target)}</code></p>` : ''}</main></body></html>`;

const fetchWithTimeout = async (url, options = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const cacheKeyFor = (target, accept = '') => `${target.href}::${String(accept).slice(0, 120)}`;

const getCachedResponse = (key) => {
  const cached = responseCache.get(key);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return cached;
};

const setCachedResponse = (key, value) => {
  if (!PROXY_CACHE_TTL_MS || value.body.length > PROXY_CACHE_MAX_BYTES) return;
  responseCache.set(key, { ...value, expiresAt: Date.now() + PROXY_CACHE_TTL_MS });
  if (responseCache.size > 200) {
    const first = responseCache.keys().next().value;
    if (first) responseCache.delete(first);
  }
};

const fetchValidated = async (target, options = {}) => {
  let current = await assertPublicTarget(target);
  const redirects = [];
  for (let redirect = 0; redirect <= PROXY_MAX_REDIRECTS; redirect += 1) {
    const upstream = await fetchWithTimeout(current, { ...options, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(upstream.status)) return { upstream, finalUrl: current, redirects };
    const location = upstream.headers.get('location');
    if (!location) return { upstream, finalUrl: current };
    current = await assertPublicTarget(new URL(location, current));
    redirects.push(current.href);
  }
  throw new Error('Too many proxy redirects');
};

const resolveTokenUser = async (req, res, next) => {
  try {
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : '';
    const token = req.query.token || bearer || req.cookies?.token;
    if (!token) return res.status(401).send('Authentication required');

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user || !user.isActive) return res.status(401).send('User not found or inactive');
    req.user = user;
    req.proxyToken = token;
    next();
  } catch (err) {
    res.status(401).send(err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token');
  }
};

const injectProxyControls = (html, targetUrl, token) => {
  const escapedBase = targetUrl.href.replace(/"/g, '&quot;');
  const injected = `
<base href="${escapedBase}">
<meta name="referrer" content="no-referrer">
<script>
(() => {
  const toProxy = (href) => {
    try {
      const next = new URL(href, document.baseURI).href;
      return '/api/proxy/page?url=' + encodeURIComponent(next) + '&token=${encodeURIComponent(token)}';
    } catch { return href; }
  };
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest && event.target.closest('a[href]');
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    event.preventDefault();
    location.href = toProxy(anchor.getAttribute('href'));
  });
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form || !form.action || String(form.method || 'GET').toUpperCase() !== 'GET') return;
    event.preventDefault();
    const params = new URLSearchParams(new FormData(form));
    const next = new URL(form.getAttribute('action') || document.baseURI, document.baseURI);
    for (const [key, value] of params) next.searchParams.set(key, value);
    location.href = toProxy(next.href);
  });
})();
</script>`;

  const withoutMetaCsp = html.replace(/<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi, '');
  if (/<head[^>]*>/i.test(withoutMetaCsp)) {
    return withoutMetaCsp.replace(/<head([^>]*)>/i, `<head$1>${injected}`);
  }
  return injected + withoutMetaCsp;
};

router.get('/presets', authenticate, (req, res) => {
  const presets = [
    { id: 'direct', label: 'Direct', proxy: '', description: 'No explicit proxy.' },
    { id: 'vpn-socks', label: 'VPN SOCKS gateway', proxy: process.env.VPN_GATEWAY_SOCKS_URL || 'socks5://vpn-gateway:1080', description: 'Use the VPN sidecar SOCKS gateway when the VPN profile is running.' },
    { id: 'vpn-http', label: 'VPN HTTP gateway', proxy: process.env.VPN_GATEWAY_HTTP_URL || 'http://vpn-gateway:8888', description: 'Use the VPN sidecar HTTP gateway when available.' },
    { id: 'privacy-http', label: 'Privacy HTTP gateway', proxy: process.env.PRIVACY_GATEWAY_HTTP_URL || 'http://privacy-gateway:8118', description: 'Privoxy/Tor HTTP route from the privacy profile.' },
    { id: 'privacy-socks', label: 'Privacy SOCKS gateway', proxy: process.env.PRIVACY_GATEWAY_SOCKS_URL || 'socks5://privacy-gateway:9050', description: 'Tor SOCKS route from the privacy profile.' },
  ];
  res.json({ presets });
});

router.get('/status', authenticate, (req, res) => {
  res.json({ proxy: { ...getProxyRuntimeStatus(), cacheEntries: responseCache.size } });
});

router.get('/passes', authenticate, (req, res) => {
  res.json({ passes: loadProxyPasses() });
});

router.get('/pass/:id', resolveTokenUser, async (req, res) => {
  const pass = loadProxyPasses().find((item) => item.id === req.params.id);
  if (!pass) return res.status(404).type('html').send(renderErrorPage(404, 'Proxy Pass Not Found', 'This custom proxy pass is not configured.'));
  if (pass.engine === 'chromium') {
    return res.redirect(`/api/proxy/page?url=${encodeURIComponent(pass.url)}&token=${encodeURIComponent(req.proxyToken)}`);
  }
  return res.redirect(`/api/proxy/page?url=${encodeURIComponent(pass.url)}&token=${encodeURIComponent(req.proxyToken)}&engine=${encodeURIComponent(pass.engine)}`);
});

router.use('/page', proxyLimiter);
router.use('/fetch', proxyLimiter);

router.post('/validate', authenticate, (req, res) => {
  try {
    res.json({ ok: true, proxy: normalizeProxy(req.body?.proxy || '') });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/page', resolveTokenUser, async (req, res) => {
  const started = Date.now();
  try {
    if (!WEB_PROXY_ENABLED) return res.status(404).send('Oxide web proxy is disabled');
    const target = normalizeTargetUrl(req.query.url);
    console.log('[PROXY] page', req.user.username, target.href);

    const cacheKey = cacheKeyFor(target, req.headers.accept || '');
    const cached = getCachedResponse(cacheKey);
    if (cached) {
      recordProxyMetric({ ms: Date.now() - started, cacheHit: true, url: target.href, status: cached.status });
      res.status(cached.status);
      for (const [key, value] of Object.entries(cached.headers)) res.setHeader(key, value);
      res.setHeader('X-Oxide-Proxy-Cache', 'hit');
      if (cached.contentType.includes('text/html')) {
        res.type('html').send(injectProxyControls(cached.body.toString('utf8'), target, req.proxyToken));
      } else {
        res.type(cached.contentType).send(cached.body);
      }
      return;
    }

    const { upstream, finalUrl, redirects } = await fetchValidated(target, {
      headers: {
        'user-agent': USER_AGENT,
        'accept': req.headers.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': req.headers['accept-language'] || 'en-US,en;q=0.9',
      },
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.status(upstream.status);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Oxide-Proxy-Target', finalUrl.origin);
    res.setHeader('X-Oxide-Proxy-Cache', 'miss');
    res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
    res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.removeHeader('X-Frame-Options');

    if (!upstream.ok && upstream.status >= 400) {
      const upstreamText = contentType.includes('text/') ? (await upstream.text()).slice(0, 500) : '';
      res.type('html').send(renderErrorPage(upstream.status, 'Upstream Error', upstreamText || `The upstream site returned HTTP ${upstream.status}.`, target.href));
      return;
    }

    if (contentType.includes('text/html')) {
      const html = await upstream.text();
      setCachedResponse(cacheKey, {
        status: upstream.status,
        contentType,
        body: Buffer.from(html),
        headers: { 'Cache-Control': 'no-store' },
      });
      recordProxyMetric({ ms: Date.now() - started, url: finalUrl.href, status: upstream.status, redirects });
      res.type('html').send(injectProxyControls(html, finalUrl, req.proxyToken));
      return;
    }

    res.type(contentType);
    if (upstream.body && typeof upstream.body.pipeTo === 'function') {
      const reader = upstream.body.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
      res.end();
      recordProxyMetric({ ms: Date.now() - started, url: finalUrl.href, status: upstream.status, redirects });
      return;
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    setCachedResponse(cacheKey, {
      status: upstream.status,
      contentType,
      body,
      headers: { 'Cache-Control': 'no-store' },
    });
    recordProxyMetric({ ms: Date.now() - started, url: finalUrl.href, status: upstream.status, redirects });
    res.send(body);
  } catch (err) {
    recordProxyMetric({
      ms: Date.now() - started,
      failed: true,
      blocked: String(err.message || '').toLowerCase().includes('private proxy targets'),
      error: err.message,
      url: req.query.url,
    });
    const timedOut = err.name === 'AbortError';
    res.status(timedOut ? 504 : 502).type('html').send(renderErrorPage(
      timedOut ? 504 : 502,
      timedOut ? 'Proxy Timeout' : 'Proxy Error',
      timedOut ? 'The upstream site did not respond before the CloudOS proxy timeout.' : String(err.message || err),
      req.query.url
    ));
  }
});

router.post('/fetch', authenticate, async (req, res) => {
  const started = Date.now();
  try {
    if (!WEB_PROXY_ENABLED) return res.status(404).json({ error: 'Oxide web proxy is disabled' });
    const target = normalizeTargetUrl(req.body?.url);
    console.log('[PROXY] fetch', req.user.username, target.href);
    const { upstream, finalUrl, redirects } = await fetchValidated(target, {
      headers: { 'user-agent': USER_AGENT, 'accept': req.body?.accept || '*/*' },
    });
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const textLike = contentType.startsWith('text/') || contentType.includes('json') || contentType.includes('xml');
    const body = textLike ? await upstream.text() : Buffer.from(await upstream.arrayBuffer()).toString('base64');
    recordProxyMetric({ ms: Date.now() - started, url: finalUrl.href, status: upstream.status, redirects });
    res.json({ ok: upstream.ok, status: upstream.status, contentType, body, encoding: textLike ? 'utf8' : 'base64' });
  } catch (err) {
    recordProxyMetric({
      ms: Date.now() - started,
      failed: true,
      blocked: String(err.message || '').toLowerCase().includes('private proxy targets'),
      error: err.message,
      url: req.body?.url,
    });
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
