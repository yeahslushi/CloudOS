# Proxy And Browser

CloudOS has two web browsing paths:

- Browser app: server-side Chromium streamed to the desktop with persistent cookies, storage, downloads, history, bookmarks, and capped backend tabs.
- Web proxy: `/api/proxy/page` and `/api/proxy/fetch` for lightweight proxy-backed app/game entries.

## Safety Boundary

The browser uses normal Chromium behavior. CloudOS does not implement CAPTCHA bypassing, bot-detection bypasses, fingerprint spoofing for abuse, or credential theft tooling.

## Proxy Behavior

- Accepts only `http` and `https` targets.
- Adds reasonable browser headers.
- Uses upstream redirects.
- Preserves content type.
- Streams non-HTML responses when possible.
- Injects minimal navigation helpers only for HTML pages.
- Rate limits `/page` and `/fetch`.
- Returns graceful 502/504 HTML error pages.

## Limits

HTML rewriting proxies cannot fully support every CSP, service worker, module script, WebSocket, or cross-origin storage pattern. Prefer the Browser app for complex sites.

`BROWSER_MAX_TABS` caps per-user Chromium pages to avoid unbounded memory growth.
