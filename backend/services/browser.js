/**
 * Browser service — standards-compliant Chromium + high-performance streaming
 * Shared per-user persistence:
 * - Chromium profile lives in /home/<user>/.cloudos/chromium-profile (via storage helper)
 * - History/bookmarks app data lives in browserStorage
 */
const path = require('path');
const { getUserBrowserProfileDir, getUserHomeDir, initUserStorage } = require('./storage');
const { addHistoryEntry, addDownloadEntry } = require('./browserStorage');
const fs = require('fs');

const browserSessions = new Map();
let puppeteerInstance = null;

const getPuppeteer = () => {
  if (puppeteerInstance) return puppeteerInstance;
  puppeteerInstance = require('puppeteer');
  return puppeteerInstance;
};

const VIEWPORT = {
  width: parseInt(process.env.BROWSER_VIEWPORT_WIDTH || '1280', 10),
  height: parseInt(process.env.BROWSER_VIEWPORT_HEIGHT || '720', 10),
};

const DEFAULT_PROXY = process.env.BROWSER_PROXY || process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
const PROXY_BYPASS = process.env.BROWSER_PROXY_BYPASS || 'localhost,127.0.0.1,.local';
const LOW_LATENCY = String(process.env.LATENCY_MODE || '').toLowerCase() === 'low' || process.env.BROWSER_STREAM_MODE === 'screencast';
const ALLOWED_PROXY_PROTOCOLS = new Set(['http:', 'https:', 'socks4:', 'socks5:']);
const MAX_TABS = Number(process.env.BROWSER_MAX_TABS || 10);

const TARGET_FPS = parseInt(process.env.BROWSER_SCREENSHOT_FPS || (LOW_LATENCY ? '45' : '24'), 10);
const FRAME_MS = Math.round(1000 / TARGET_FPS);
const IDLE_FPS = 5;
const IDLE_MS = Math.round(1000 / IDLE_FPS);
const IDLE_AFTER = 2500;
const PUPPETEER_KEY_ALIASES = {
  Return: 'Enter',
  Esc: 'Escape',
  Del: 'Delete',
  Left: 'ArrowLeft',
  Right: 'ArrowRight',
  Up: 'ArrowUp',
  Down: 'ArrowDown',
  Prior: 'PageUp',
  Next: 'PageDown',
  Space: ' ',
};

const CHROME_EXECUTABLE_CANDIDATES = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  process.env.CHROME_BIN,
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
].filter(Boolean);

const getChromeExecutablePath = () => CHROME_EXECUTABLE_CANDIDATES.find((candidate) => {
  try {
    fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
});

const normalizeProxy = (proxy) => {
  const value = String(proxy || '').trim();
  if (!value) return '';
  if (value.length > 240 || /[\s"'`$\\]/.test(value)) {
    throw new Error('Proxy URL contains unsupported characters');
  }
  const parsed = new URL(value);
  if (!ALLOWED_PROXY_PROTOCOLS.has(parsed.protocol)) {
    throw new Error('Proxy URL must use http, https, socks4, or socks5');
  }
  return parsed.toString();
};

const hashBuf = (buf) => {
  let h = 0x811c9dc5;
  const step = Math.max(1, Math.floor(buf.length / 512));
  for (let i = 0; i < buf.length; i += step) {
    h = Math.imul(h ^ buf[i], 0x01000193);
  }
  return h >>> 0;
};

const persistCurrentPage = async (userId, page) => {
  try {
    const url = page.url();
    if (!url || url === 'about:blank') return;

    let title = url;
    try {
      title = await page.title();
    } catch {}

    await addHistoryEntry(userId, {
      url,
      title: title || url,
    });
  } catch {}
};

const getPageTitle = async (page) => {
  try {
    const title = await page.title();
    return title || page.url() || 'New Tab';
  } catch {
    return 'New Tab';
  }
};

const getFavicon = async (page) => {
  try {
    return await page.evaluate(() => {
      const icon = document.querySelector('link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]');
      return icon ? new URL(icon.getAttribute('href'), document.baseURI).href : '';
    });
  } catch {
    return '';
  }
};

const serializeTab = (tab) => ({
  id: tab.id,
  url: tab.page?.url?.() || tab.url || 'about:blank',
  title: tab.title || 'New Tab',
  favicon: tab.favicon || '',
  loading: !!tab.loading,
  crashed: !!tab.crashed,
  error: tab.error || '',
});

const setActiveTab = (session, tabId) => {
  const tab = session.tabs.get(tabId) || Array.from(session.tabs.values())[0];
  if (!tab) return null;
  session.activeTabId = tab.id;
  session.page = tab.page;
  session.cdp = tab.cdp;
  return tab;
};

const getActiveTab = (session) => {
  if (!session) return null;
  return setActiveTab(session, session.activeTabId);
};

const emitTabs = (socket, session) => {
  if (!session) return;
  socket.emit('browser:tabs', {
    activeTabId: session.activeTabId,
    tabs: Array.from(session.tabs.values()).map(serializeTab),
  });
};

const launchBrowser = async (userId, proxy = DEFAULT_PROXY) => {
  await initUserStorage(userId);
  const activeProxy = normalizeProxy(proxy || DEFAULT_PROXY);

  const dataDir = getUserBrowserProfileDir(userId);
  const downloadDir = path.join(getUserHomeDir(userId), 'Downloads');
  const pup = getPuppeteer();
  const executablePath = getChromeExecutablePath();
  await fs.promises.mkdir(downloadDir, { recursive: true });

  const browser = await pup.launch({
    headless: 'new',
    executablePath,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-accelerated-2d-canvas',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-ipc-flooding-protection',
      '--force-color-profile=srgb',
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      `--user-data-dir=${dataDir}`,
      '--lang=en-US,en',
      ...(activeProxy ? [`--proxy-server=${activeProxy}`, `--proxy-bypass-list=${PROXY_BYPASS}`] : []),
    ],
    defaultViewport: VIEWPORT,
    ignoreHTTPSErrors: true,
    protocolTimeout: 60000,
  });

  const session = {
    browser,
    proxy: activeProxy,
    tabs: new Map(),
    activeTabId: null,
    page: null,
    cdp: null,
  };

  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  const firstTab = {
    id: `tab-${Date.now()}`,
    page,
    cdp,
    title: 'New Tab',
    favicon: '',
    loading: false,
    crashed: false,
    error: '',
  };
  session.tabs.set(firstTab.id, firstTab);
  setActiveTab(session, firstTab.id);

  await cdp.send('Page.enable');
  await cdp.send('Network.enable');
  try {
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: downloadDir,
      eventsEnabled: true,
    });
  } catch {
    try {
      await cdp.send('Page.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: downloadDir,
      });
    } catch {}
  }

  cdp.on('Browser.downloadWillBegin', (event) => {
    addDownloadEntry(userId, {
      name: event.suggestedFilename,
      sourceUrl: event.url,
      state: 'started',
    }).catch(() => {});
  });

  if (process.env.BROWSER_BLOCK_HEAVY_ASSETS === '1') {
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const type = req.resourceType();
      if (['media', 'font'].includes(type)) return req.abort();
      return req.continue();
    });
  }

  await page.setUserAgent(
    process.env.BROWSER_USER_AGENT ||
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  );
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });

  return session;
};

const setupBrowserSocket = (namespace) => {
  namespace.on('connection', (socket) => {
    const userId = socket.user._id.toString();

    let frameTimer = null;
    let moveTimer = null;
    let pendingMove = null;
    let lastHash = 0;
    let lastInput = 0;
    let navigating = false;
    let quality = 72;
    let currentInterval = FRAME_MS;
    let session = null;
    const tabListeners = new Map();

    const active = () => getActiveTab(session);

    const scheduleMove = (x, y) => {
      pendingMove = { x, y };

      if (!moveTimer) {
        moveTimer = setTimeout(async () => {
          moveTimer = null;
          const tab = active();
          if (pendingMove && tab) {
            try {
              await tab.cdp.send('Input.dispatchMouseEvent', {
                type: 'mouseMoved',
                x: pendingMove.x,
                y: pendingMove.y,
                button: 'none',
              });
            } catch {}
            pendingMove = null;
          }
        }, 16);
      }
    };

    const stopStream = () => {
      if (frameTimer) {
        clearInterval(frameTimer);
        frameTimer = null;
      }
    };

    const stopScreencast = async () => {
      if (!session?._screencasting) return;
      try { await (session._screencastCdp || session.cdp)?.send('Page.stopScreencast'); } catch {}
      session._screencasting = false;
      session._screencastCdp = null;
    };

    const startStream = async (page, sock) => {
      stopStream();
      await stopScreencast();

      if (LOW_LATENCY) {
        session._screencasting = true;
        session._screencastCdp = session.cdp;
        session._screencastHandler = async (frame) => {
          try {
            await session.cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
            const buf = Buffer.from(frame.data, 'base64');
            const h = hashBuf(buf);
            if (h !== lastHash) {
              lastHash = h;
              sock.emit('browser:frame', buf);
            }
          } catch {}
        };
        session.cdp.removeAllListeners('Page.screencastFrame');
        session.cdp.on('Page.screencastFrame', session._screencastHandler);
        await session.cdp.send('Page.startScreencast', {
          format: 'jpeg',
          quality,
          maxWidth: VIEWPORT.width,
          maxHeight: VIEWPORT.height,
          everyNthFrame: 1,
        });
        return;
      }

      const tick = async () => {
        if (navigating || !session) return;
        const idle = Date.now() - lastInput > IDLE_AFTER;
        const wantInterval = idle ? IDLE_MS : FRAME_MS;
        if (wantInterval !== currentInterval) {
          currentInterval = wantInterval;
          stopStream();
          frameTimer = setInterval(tick, currentInterval);
          return;
        }
        try {
          const buf = await page.screenshot({ type: 'jpeg', quality: idle ? 50 : quality, encoding: 'binary' });
          const h = hashBuf(buf);
          if (h !== lastHash) { lastHash = h; sock.emit('browser:frame', buf); }
        } catch {}
      };
      currentInterval = FRAME_MS;
      frameTimer = setInterval(tick, FRAME_MS);
    };

    const emitCurrentUrlAndPersist = async () => {
      const tab = active();
      if (!tab) return;
      tab.url = tab.page.url();
      tab.title = await getPageTitle(tab.page);
      tab.favicon = await getFavicon(tab.page);
      tab.loading = false;
      socket.emit('browser:url', { url: tab.url, tabId: tab.id, title: tab.title, favicon: tab.favicon });
      emitTabs(socket, session);
      await persistCurrentPage(userId, tab.page);
    };

    const attachTabListeners = (tab) => {
      if (!session || !tab || tabListeners.has(tab.id)) return;
      const onFrameNavigated = async (frame) => {
        if (frame === tab.page.mainFrame()) {
          navigating = false;
          tab.url = tab.page.url();
          tab.title = await getPageTitle(tab.page);
          tab.favicon = await getFavicon(tab.page);
          tab.loading = false;
          if (session.activeTabId === tab.id) {
            socket.emit('browser:url', { url: tab.url, tabId: tab.id, title: tab.title, favicon: tab.favicon });
          }
          emitTabs(socket, session);
          await persistCurrentPage(userId, tab.page);
        }
      };
      const onRequest = () => {
        tab.loading = true;
        emitTabs(socket, session);
      };
      const onLoad = async () => {
        tab.loading = false;
        tab.title = await getPageTitle(tab.page);
        tab.favicon = await getFavicon(tab.page);
        emitTabs(socket, session);
      };
      const onError = (err) => {
        tab.loading = false;
        tab.error = err.message;
        emitTabs(socket, session);
      };
      const onClose = () => {
        tab.crashed = true;
        emitTabs(socket, session);
      };
      tab.page.on('framenavigated', onFrameNavigated);
      tab.page.on('request', onRequest);
      tab.page.on('load', onLoad);
      tab.page.on('pageerror', onError);
      tab.page.on('error', onError);
      tab.page.on('close', onClose);
      tabListeners.set(tab.id, { onFrameNavigated, onRequest, onLoad, onError, onClose });
    };

    const detachTabListeners = (tab) => {
      const handlers = tabListeners.get(tab.id);
      if (!handlers) return;
      try {
        tab.page.off('framenavigated', handlers.onFrameNavigated);
        tab.page.off('request', handlers.onRequest);
        tab.page.off('load', handlers.onLoad);
        tab.page.off('pageerror', handlers.onError);
        tab.page.off('error', handlers.onError);
        tab.page.off('close', handlers.onClose);
      } catch {}
      tabListeners.delete(tab.id);
    };

    const createTab = async (url = 'https://www.google.com') => {
      if (!session) return null;
      if (session.tabs.size >= MAX_TABS) {
        throw new Error(`Maximum tab limit reached (${MAX_TABS})`);
      }
      const page = await session.browser.newPage();
      await page.setViewport(VIEWPORT);
      await page.setUserAgent(
        process.env.BROWSER_USER_AGENT ||
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      );
      await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
      const cdp = await page.createCDPSession();
      await cdp.send('Page.enable');
      await cdp.send('Network.enable');
      const tab = {
        id: `tab-${Date.now()}-${Math.round(Math.random() * 1000)}`,
        page,
        cdp,
        title: 'New Tab',
        favicon: '',
        loading: false,
        crashed: false,
        error: '',
      };
      session.tabs.set(tab.id, tab);
      attachTabListeners(tab);
      setActiveTab(session, tab.id);
      await startStream(tab.page, socket);
      if (url) {
        tab.loading = true;
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((err) => {
          tab.error = err.message;
          socket.emit('browser:error', { message: 'Navigation failed: ' + err.message, tabId: tab.id });
        });
      }
      await emitCurrentUrlAndPersist();
      emitTabs(socket, session);
      return tab;
    };

    socket.on('browser:start', async (opts = {}) => {
      try {
        if (browserSessions.has(userId)) {
          session = browserSessions.get(userId);
          try {
            await session.browser.version();
          } catch {
            browserSessions.delete(userId);
            session = null;
          }
        }

        if (!session) {
          session = await launchBrowser(userId, opts.proxy || DEFAULT_PROXY);
          browserSessions.set(userId, session);

          await session.page.goto('https://www.google.com', {
            waitUntil: 'domcontentloaded',
          });

          await persistCurrentPage(userId, session.page);
        }
        for (const tab of session.tabs.values()) attachTabListeners(tab);

        socket.emit('browser:ready', { viewport: VIEWPORT, streamMode: LOW_LATENCY ? 'screencast' : 'screenshot', proxy: session.proxy || '' });
        emitTabs(socket, session);
        socket.emit('browser:url', { url: session.page.url(), tabId: session.activeTabId });
        await startStream(session.page, socket);
      } catch (err) {
        socket.emit('browser:error', {
          message: 'Browser start failed: ' + err.message,
        });
      }
    });

    socket.on('browser:navigate', async ({ url }) => {
      const tab = active();
      if (!tab || !url) return;

      navigating = true;
      tab.loading = true;
      tab.error = '';
      emitTabs(socket, session);

      let nav = String(url).trim();
      if (!nav.startsWith('http://') && !nav.startsWith('https://')) {
        nav = nav.includes('.')
          ? `https://${nav}`
          : `https://www.google.com/search?q=${encodeURIComponent(nav)}`;
      }

      try {
        await tab.page.goto(nav, {
          waitUntil: 'domcontentloaded',
          timeout: 30000,
        });
        await emitCurrentUrlAndPersist();
      } catch (err) {
        socket.emit('browser:error', {
          message: 'Navigation failed: ' + err.message,
          tabId: tab.id,
        });
        tab.error = err.message;
      } finally {
        navigating = false;
        tab.loading = false;
        emitTabs(socket, session);
      }
    });

    socket.on('browser:new-tab', async ({ url } = {}) => {
      try {
        await createTab(url || 'https://www.google.com');
      } catch (err) {
        socket.emit('browser:error', { message: 'New tab failed: ' + err.message });
      }
    });

    socket.on('browser:switch-tab', async ({ tabId } = {}) => {
      try {
        const tab = setActiveTab(session, tabId);
        if (!tab) return;
        lastHash = 0;
        socket.emit('browser:url', { url: tab.page.url(), tabId: tab.id, title: tab.title, favicon: tab.favicon });
        emitTabs(socket, session);
        await startStream(tab.page, socket);
      } catch (err) {
        socket.emit('browser:error', { message: 'Tab switch failed: ' + err.message });
      }
    });

    socket.on('browser:close-tab', async ({ tabId } = {}) => {
      if (!session || !tabId || session.tabs.size <= 1) return;
      const tab = session.tabs.get(tabId);
      if (!tab) return;
      detachTabListeners(tab);
      session.tabs.delete(tabId);
      try { await tab.page.close(); } catch {}
      if (session.activeTabId === tabId) {
        const next = Array.from(session.tabs.values())[0];
        setActiveTab(session, next?.id);
        if (next) {
          socket.emit('browser:url', { url: next.page.url(), tabId: next.id, title: next.title, favicon: next.favicon });
          await startStream(next.page, socket);
        }
      }
      emitTabs(socket, session);
    });

    socket.on('browser:click', async ({ x, y, button = 'left' }) => {
      const tab = active();
      if (!tab) return;
      lastInput = Date.now();
      quality = 80;

      try {
        const btn = ['left', 'middle', 'right'].includes(button) ? button : 'left';

        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button: btn,
          clickCount: 1,
        });

        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button: btn,
          clickCount: 1,
        });
      } catch {}
    });

    socket.on('browser:dblclick', async ({ x, y }) => {
      const tab = active();
      if (!tab) return;
      lastInput = Date.now();

      try {
        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button: 'left',
          clickCount: 2,
        });

        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button: 'left',
          clickCount: 2,
        });
      } catch {}
    });

    socket.on('browser:mouse-move', ({ x, y }) => {
      lastInput = Date.now();
      scheduleMove(x, y);
    });

    socket.on('browser:mouse-down', async ({ x, y, button = 'left' }) => {
      const tab = active();
      if (!tab) return;
      lastInput = Date.now();

      try {
        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button,
          clickCount: 1,
        });
      } catch {}
    });

    socket.on('browser:mouse-up', async ({ x, y, button = 'left' }) => {
      const tab = active();
      if (!tab) return;

      try {
        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button,
          clickCount: 1,
        });
      } catch {}
    });

    socket.on('browser:scroll', async ({ x, y, deltaX, deltaY }) => {
      const tab = active();
      if (!tab) return;
      lastInput = Date.now();

      try {
        await tab.cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x,
          y,
          deltaX: deltaX || 0,
          deltaY: deltaY || 0,
          modifiers: 0,
          pointerType: 'mouse',
        });
      } catch {}
    });

    socket.on('browser:keydown', async ({ key, code, modifiers = 0, text }) => {
      const tab = active();
      if (!tab) return;
      lastInput = Date.now();

      try {
        if (text && String(text).length === 1 && !modifiers) {
          await tab.cdp.send('Input.insertText', { text });
          return;
        }
        const keyName = PUPPETEER_KEY_ALIASES[key] || key;
        await tab.page.keyboard.down(keyName);
      } catch {}
    });

    socket.on('browser:keyup', async ({ key, code, modifiers = 0 }) => {
      const tab = active();
      if (!tab) return;

      try {
        const keyName = PUPPETEER_KEY_ALIASES[key] || key;
        await tab.page.keyboard.up(keyName);
      } catch {}
    });

    socket.on('browser:type', async ({ text }) => {
      const tab = active();
      if (!tab) return;
      lastInput = Date.now();

      for (const ch of text || '') {
        try {
          await tab.cdp.send('Input.dispatchKeyEvent', {
            type: 'char',
            text: ch,
          });
        } catch {}
      }
    });

    const nav = (fn) => async () => {
      const tab = active();
      if (!tab) return;

      navigating = true;
      tab.loading = true;
      emitTabs(socket, session);
      try {
        await fn(tab);
        await emitCurrentUrlAndPersist();
      } catch {}
      finally {
        navigating = false;
        tab.loading = false;
        emitTabs(socket, session);
      }
    };

    socket.on('browser:back', nav((tab) => tab.page.goBack({ waitUntil: 'domcontentloaded' })));
    socket.on('browser:forward', nav((tab) => tab.page.goForward({ waitUntil: 'domcontentloaded' })));
    socket.on('browser:refresh', nav((tab) => tab.page.reload({ waitUntil: 'domcontentloaded' })));


    socket.on('browser:set-proxy', async ({ proxy }) => {
      const nextProxy = normalizeProxy(proxy || '');
      try {
        stopStream();
        await stopScreencast();
        await closeBrowserSession(userId);
        session = await launchBrowser(userId, nextProxy || DEFAULT_PROXY);
        browserSessions.set(userId, session);
        for (const tab of session.tabs.values()) attachTabListeners(tab);
        await session.page.goto('https://www.google.com', { waitUntil: 'domcontentloaded' });
        socket.emit('browser:ready', { viewport: VIEWPORT, streamMode: LOW_LATENCY ? 'screencast' : 'screenshot', proxy: session.proxy || '' });
        emitTabs(socket, session);
        socket.emit('browser:url', { url: session.page.url(), tabId: session.activeTabId });
        await startStream(session.page, socket);
      } catch (err) {
        socket.emit('browser:error', { message: 'Proxy switch failed: ' + err.message });
      }
    });

    socket.on('browser:reset-session', async ({ proxy }) => {
      const nextProxy = normalizeProxy(proxy || '');
      try {
        stopStream();
        await stopScreencast();
        await closeBrowserSession(userId);
        session = await launchBrowser(userId, nextProxy || DEFAULT_PROXY);
        browserSessions.set(userId, session);
        for (const tab of session.tabs.values()) attachTabListeners(tab);
        try {
          const cookies = await session.page.cookies();
          if (cookies.length) await session.page.deleteCookie(...cookies);
        } catch {}
        await session.page.goto('https://www.google.com', { waitUntil: 'domcontentloaded' });
        socket.emit('browser:ready', { viewport: VIEWPORT, streamMode: LOW_LATENCY ? 'screencast' : 'screenshot', proxy: session.proxy || '' });
        emitTabs(socket, session);
        socket.emit('browser:url', { url: session.page.url(), tabId: session.activeTabId });
        socket.emit('browser:route-info', { ok: true, ip: '', message: 'New identity ready' });
        await startStream(session.page, socket);
      } catch (err) {
        socket.emit('browser:error', { message: 'Identity reset failed: ' + err.message });
      }
    });

    socket.on('browser:get-cdp-endpoint', () => {
      if (session) {
        socket.emit('browser:cdp-endpoint', {
          endpoint: session.browser.wsEndpoint(),
        });
      }
    });

    socket.on('browser:set-quality', async ({ q }) => {
      if (q >= 20 && q <= 100) quality = q;
      if (session?._screencasting) {
        try {
          await session.cdp.send('Page.stopScreencast');
          await session.cdp.send('Page.startScreencast', { format: 'jpeg', quality, maxWidth: VIEWPORT.width, maxHeight: VIEWPORT.height, everyNthFrame: 1 });
        } catch {}
      }
    });

    socket.on('browser:test-route', async () => {
      const tab = active();
      if (!tab) return;
      try {
        const result = await tab.page.evaluate(async () => {
          const res = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
          return res.json();
        });
        socket.emit('browser:route-info', { ok: true, ip: result?.ip || '' });
      } catch (err) {
        socket.emit('browser:route-info', { ok: false, message: err.message });
      }
    });

    socket.on('disconnect', () => {
      stopStream();
      stopScreencast();

      if (moveTimer) {
        clearTimeout(moveTimer);
        moveTimer = null;
      }
    });
  });
};

const closeBrowserSession = async (userId) => {
  const session = browserSessions.get(userId);
  if (!session) return;

  try {
    await session.browser.close();
  } catch {}

  browserSessions.delete(userId);
};

module.exports = {
  setupBrowserSocket,
  closeBrowserSession,
  getChromeExecutablePath,
  normalizeProxy,
};
