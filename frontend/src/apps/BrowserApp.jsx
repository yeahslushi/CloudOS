import React, { useEffect, useRef, useState, useCallback } from 'react';
import { getBrowserSocket } from '../utils/socket';
import { api } from '../utils/api';
import './BrowserApp.css';

const CDP_KEY_MAP = {
  'Backspace':'Backspace','Tab':'Tab','Enter':'Enter','Escape':'Escape',
  'Delete':'Delete','Home':'Home','End':'End','PageUp':'Prior','PageDown':'Next',
  'ArrowLeft':'Left','ArrowRight':'Right','ArrowUp':'Up','ArrowDown':'Down',
  'F1':'F1','F2':'F2','F3':'F3','F4':'F4','F5':'F5','F6':'F6',
  'F7':'F7','F8':'F8','F9':'F9','F10':'F10','F11':'F11','F12':'F12',
  ' ':'Space',
};

const MOD = (e) => (e.ctrlKey?8:0) | (e.altKey?1:0) | (e.shiftKey?2:0) | (e.metaKey?4:0);

const ROUTE_PRESETS = [
  { label: 'Direct', value: '' },
  { label: 'VPN SOCKS', value: 'socks5://vpn-gateway:1080' },
  { label: 'VPN HTTP', value: 'http://vpn-gateway:8888' },
  { label: 'Privacy HTTP', value: 'http://privacy-gateway:8118' },
  { label: 'Privacy SOCKS', value: 'socks5://privacy-gateway:9050' },
];

const normalizeTypedUrl = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  return trimmed.includes('.') ? `https://${trimmed}` : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
};

const formatSize = (bytes = 0) => {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit ? 1 : 0)} ${units[unit]}`;
};

const formatDate = (value) => {
  if (!value) return '';
  return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function BrowserApp() {
  const canvasRef    = useRef(null);
  const socketRef    = useRef(null);
  const ctxRef       = useRef(null);
  const imgRef       = useRef(new Image());
  const containerRef = useRef(null);

  const [url, setUrl] = useState('');
  const [inputUrl, setInputUrl] = useState('');
  const [status, setStatus] = useState('connecting');
  const [viewport, setViewport] = useState({ width:1280, height:720 });
  const [loading, setLoading] = useState(false);
  const [quality, setQuality] = useState(72);
  const [streamMode, setStreamMode] = useState('');
  const [proxy, setProxy] = useState(localStorage.getItem('cloudos_browser_proxy') || '');
  const [showProxy, setShowProxy] = useState(false);
  const [routeInfo, setRouteInfo] = useState('');
  const browserMode = 'stream';
  const [proxyEngine, setProxyEngine] = useState(localStorage.getItem('cloudos_browser_proxy_engine') || 'oxide');
  const [panel, setPanel] = useState('');
  const [history, setHistory] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [engines, setEngines] = useState([]);
  const [tabs, setTabs] = useState([]);
  const [activeTab, setActiveTab] = useState('');
  const initialized = useRef(false);
  const activeTabRef = useRef('tab-1');

  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);

  const loadBrowserData = useCallback(async () => {
    const [historyRes, bookmarksRes, downloadsRes, enginesRes] = await Promise.allSettled([
      api.getBrowserHistory(),
      api.getBrowserBookmarks(),
      api.getBrowserDownloads(),
      api.getProxyEngines(),
    ]);
    if (historyRes.status === 'fulfilled') setHistory(historyRes.value.history || []);
    if (bookmarksRes.status === 'fulfilled') setBookmarks(bookmarksRes.value.bookmarks || []);
    if (downloadsRes.status === 'fulfilled') setDownloads(downloadsRes.value.downloads || []);
    if (enginesRes.status === 'fulfilled') setEngines(enginesRes.value.engines || []);
  }, []);

  const handleFrame = useCallback((data) => {
    const blob = new Blob([data], { type: 'image/jpeg' });
    const drawViaImage = () => {
      const objUrl = URL.createObjectURL(blob);
      imgRef.current.onload = () => {
        const ctx = ctxRef.current;
        const canvas = canvasRef.current;
        if (ctx && canvas) ctx.drawImage(imgRef.current, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(objUrl);
      };
      imgRef.current.src = objUrl;
    };
    if ('createImageBitmap' in window) {
      createImageBitmap(blob).then(bitmap => {
        const ctx = ctxRef.current;
        const canvas = canvasRef.current;
        if (ctx && canvas) ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
      }).catch(drawViaImage);
      return;
    }
    drawViaImage();
  }, []);

  useEffect(() => {
    loadBrowserData();
    localStorage.setItem('cloudos_browser_mode', 'stream');
  }, [loadBrowserData]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const socket = getBrowserSocket();
    socketRef.current = socket;
    socket.binaryType = 'arraybuffer';

    socket.emit('browser:start', { proxy: localStorage.getItem('cloudos_browser_proxy') || '' });

    socket.on('browser:ready', ({ viewport: vp, streamMode: mode, proxy: activeProxy }) => {
      setViewport(vp);
      setStreamMode(mode || 'screenshot');
      if (typeof activeProxy === 'string') setProxy(activeProxy);
      setStatus('ready');
      const canvas = canvasRef.current;
      if (canvas) ctxRef.current = canvas.getContext('2d');
    });

    socket.on('browser:frame', handleFrame);

    socket.on('browser:url', ({ url: u, tabId, title, favicon }) => {
      setUrl(u);
      setInputUrl(u);
      if (tabId) {
        activeTabRef.current = tabId;
        setActiveTab(tabId);
      }
      let nextTitle = title || u;
      try { nextTitle = title || (u === 'about:blank' ? 'New Tab' : new URL(u).hostname || u); } catch {}
      setTabs(items => items.map(tab => tab.id === (tabId || activeTabRef.current) ? { ...tab, url: u, title: nextTitle, favicon } : tab));
      setLoading(false);
      setTimeout(loadBrowserData, 250);
    });

    socket.on('browser:tabs', ({ tabs: nextTabs = [], activeTabId }) => {
      setTabs(nextTabs);
      if (activeTabId) {
        activeTabRef.current = activeTabId;
        setActiveTab(activeTabId);
      }
    });

    socket.on('browser:error', ({ message }) => {
      setStatus('error:' + message);
      setLoading(false);
    });

    socket.on('browser:route-info', ({ ok, ip, message }) => {
      setRouteInfo(message || (ok ? `Route IP: ${ip || 'unknown'}` : 'Route check failed: unknown error'));
    });

    socket.on('connect_error', (e) => setStatus('error:Connection failed: ' + e.message));

    return () => {
      socket.off('browser:ready');
      socket.off('browser:frame', handleFrame);
      socket.off('browser:url');
      socket.off('browser:tabs');
      socket.off('browser:error');
      socket.off('browser:route-info');
    };
  }, [handleFrame, loadBrowserData]);

  useEffect(() => {
    const handler = (e) => {
      const nextProxy = e.detail?.proxy || '';
      setProxy(nextProxy);
      setLoading(true);
      socketRef.current?.emit('browser:set-proxy', { proxy: nextProxy });
    };
    window.addEventListener('cloudos:browser-proxy-change', handler);
    return () => window.removeEventListener('cloudos:browser-proxy-change', handler);
  }, []);

  useEffect(() => {
    socketRef.current?.emit('browser:set-quality', { q: quality });
  }, [quality]);

  const openTarget = useCallback(async (target) => {
    const next = normalizeTypedUrl(target);
    if (!next) return;
    setInputUrl(next);
    setUrl(next);
    setTabs(items => items.map(tab => {
      if (tab.id !== activeTab) return tab;
      let title = next;
      try { title = next.includes('google.com/search') ? 'Search' : new URL(next).hostname; } catch {}
      return { ...tab, url: next, title, loading: true, error: '' };
    }));
    setLoading(true);
    socketRef.current?.emit('browser:navigate', { url: next });
  }, [activeTab]);

  const newTab = () => {
    setLoading(true);
    socketRef.current?.emit('browser:new-tab', { url: 'https://google.com' });
  };

  const selectTab = (tab) => {
    activeTabRef.current = tab.id;
    setActiveTab(tab.id);
    setInputUrl(tab.url);
    setUrl(tab.url);
    setLoading(true);
    socketRef.current?.emit('browser:switch-tab', { tabId: tab.id });
  };

  const closeTab = (tabId, e) => {
    e.stopPropagation();
    socketRef.current?.emit('browser:close-tab', { tabId });
  };

  const navigate = (e) => {
    e?.preventDefault();
    openTarget(inputUrl);
  };

  const focusBrowserSurface = useCallback(() => {
    containerRef.current?.focus({ preventScroll: true });
  }, []);

  const toVP = useCallback((e) => {
    const canvas = canvasRef.current; if (!canvas) return {x:0,y:0};
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.round((e.clientX - r.left) * (viewport.width  / r.width)),
      y: Math.round((e.clientY - r.top)  * (viewport.height / r.height)),
    };
  }, [viewport]);

  const onCanvasClick      = useCallback(() => { focusBrowserSurface(); }, [focusBrowserSurface]);
  const onCanvasRightClick = useCallback(e => { e.preventDefault(); focusBrowserSurface(); }, [focusBrowserSurface]);
  const onCanvasDblClick   = useCallback(e => { focusBrowserSurface(); const p=toVP(e); socketRef.current?.emit('browser:dblclick',p); }, [focusBrowserSurface, toVP]);
  const onCanvasMouseMove  = useCallback(e => { if (e.buttons===0 && e.movementX===0 && e.movementY===0) return; const p=toVP(e); socketRef.current?.emit('browser:mouse-move',p); }, [toVP]);
  const onCanvasMouseDown  = useCallback(e => { focusBrowserSurface(); const p=toVP(e); const btn=['left','middle','right'][e.button]||'left'; socketRef.current?.emit('browser:mouse-down',{...p,button:btn}); }, [focusBrowserSurface, toVP]);
  const onCanvasMouseUp    = useCallback(e => { const p=toVP(e); const btn=['left','middle','right'][e.button]||'left'; socketRef.current?.emit('browser:mouse-up',{...p,button:btn}); }, [toVP]);
  const onCanvasWheel      = useCallback(e => { e.preventDefault(); const p=toVP(e); socketRef.current?.emit('browser:scroll',{...p,deltaX:e.deltaX,deltaY:e.deltaY}); }, [toVP]);

  const onKeyDown = useCallback(e => {
    if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) return;
    e.preventDefault();
    const key = CDP_KEY_MAP[e.key] || e.key;
    const code = e.code || e.key;
    const mod = MOD(e);
    const text = e.key.length === 1 && !e.ctrlKey && !e.metaKey ? e.key : '';
    socketRef.current?.emit('browser:keydown', { key, code, modifiers: mod, text });
  }, []);

  const onKeyUp = useCallback(e => {
    if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) return;
    e.preventDefault();
    socketRef.current?.emit('browser:keyup', { key: CDP_KEY_MAP[e.key]||e.key, code: e.code||e.key, modifiers: MOD(e) });
  }, []);

  const applyProxy = () => {
    localStorage.setItem('cloudos_browser_proxy', proxy.trim());
    setLoading(true);
    socketRef.current?.emit('browser:set-proxy', { proxy: proxy.trim() });
  };

  const testRoute = () => {
    setRouteInfo('Checking route...');
    socketRef.current?.emit('browser:test-route');
  };

  const newIdentity = () => {
    setRouteInfo('Resetting browser identity...');
    setLoading(true);
    socketRef.current?.emit('browser:reset-session', { proxy: proxy.trim() });
  };

  const setEngine = (engine) => {
    setProxyEngine(engine);
    localStorage.setItem('cloudos_browser_proxy_engine', engine);
  };

  const togglePanel = (nextPanel) => {
    setPanel(panel === nextPanel ? '' : nextPanel);
    loadBrowserData();
  };

  const addBookmark = async () => {
    const target = normalizeTypedUrl(url || inputUrl);
    if (!target) return;
    const res = await api.addBrowserBookmark(target, target);
    setBookmarks(res.bookmarks || []);
    setPanel('bookmarks');
  };

  const clearHistory = async () => {
    const res = await api.clearBrowserHistory();
    setHistory(res.history || []);
  };

  const clearDownloads = async () => {
    const res = await api.clearBrowserDownloads();
    setDownloads(res.downloads || []);
    loadBrowserData();
  };

  const isError = status.startsWith('error');
  const isReady = status === 'ready';
  const activeEngine = engines.find((engine) => engine.id === proxyEngine);

  const renderPanel = () => {
    if (!panel) return null;
    const rows = panel === 'history' ? history : panel === 'bookmarks' ? bookmarks : downloads;
    return (
      <aside className="browser-side-panel">
        <div className="browser-panel-head">
          <strong>{panel === 'history' ? 'History' : panel === 'bookmarks' ? 'Bookmarks' : 'Downloads'}</strong>
          <div>
            {panel === 'history' && <button onClick={clearHistory}>Clear</button>}
            {panel === 'downloads' && <button onClick={clearDownloads}>Clear</button>}
            <button onClick={() => setPanel('')}>Close</button>
          </div>
        </div>
        <div className="browser-panel-list">
          {!rows.length && <div className="browser-empty">Nothing here yet.</div>}
          {panel !== 'downloads' && rows.map((item) => (
            <button className="browser-list-item" key={item.id || item.url} onClick={() => openTarget(item.url)}>
              <span className="browser-list-title">{item.title || item.url}</span>
              <span className="browser-list-url">{item.url}</span>
              <span className="browser-list-meta">{formatDate(item.visitedAt || item.createdAt)}</span>
              {panel === 'bookmarks' && (
                <span
                  className="browser-list-remove"
                  onClick={async (e) => {
                    e.stopPropagation();
                    const res = await api.removeBrowserBookmark(item.id);
                    setBookmarks(res.bookmarks || []);
                  }}
                >
                  Remove
                </span>
              )}
            </button>
          ))}
          {panel === 'downloads' && rows.map((item) => (
            <a className="browser-list-item" key={item.id || item.path} href={api.downloadUrl(item.path)}>
              <span className="browser-list-title">{item.name}</span>
              <span className="browser-list-url">{item.path}</span>
              <span className="browser-list-meta">{formatSize(item.size)} • {formatDate(item.modifiedAt)}</span>
            </a>
          ))}
        </div>
      </aside>
    );
  };

  return (
    <div className="browser-app" tabIndex={0} onKeyDown={onKeyDown} onKeyUp={onKeyUp} ref={containerRef}>
      <div className="browser-tabs">
        {(tabs.length ? tabs : [{ id: 'loading', title: 'Starting...', url: '', favicon: '🌐', loading: true }]).map(tab => (
          <button key={tab.id} className={`browser-tab ${tab.id === activeTab ? 'active' : ''}`} onClick={() => selectTab(tab)} title={tab.url}>
            <span>{tab.favicon ? <img src={tab.favicon} alt="" /> : '🌐'}</span>
            <strong>{tab.title}</strong>
            {tab.loading && <i />}
            {tabs.length > 1 && <em onClick={(e) => closeTab(tab.id, e)}>×</em>}
          </button>
        ))}
        <button className="browser-new-tab" onClick={newTab} title="New tab">+</button>
      </div>
      <div className="browser-nav">
        <button className="brow-btn" onClick={() => socketRef.current?.emit('browser:back')} title="Back">◀</button>
        <button className="brow-btn" onClick={() => socketRef.current?.emit('browser:forward')} title="Forward">▶</button>
        <button className={`brow-btn ${loading?'spinning':''}`} onClick={() => { setLoading(true); socketRef.current?.emit('browser:refresh'); }} title="Refresh">↻</button>
        <form className="browser-url-form" onSubmit={navigate}>
          <div className="browser-url-bar">
            <span className="url-lock">{url.startsWith('https')?'🔒':'🔓'}</span>
            <input
              className="browser-url-input"
              value={inputUrl}
              onChange={e => setInputUrl(e.target.value)}
              placeholder="Search or enter URL..."
              onFocus={e => e.target.select()}
              onKeyDown={e => e.stopPropagation()}
            />
            {loading && <div className="url-spinner"/>}
          </div>
        </form>
        <button className="brow-btn" title="Home" onClick={() => openTarget('https://google.com')}>⌂</button>
        <button className="brow-btn" title="Bookmark page" onClick={addBookmark}>☆</button>
        <button className={`brow-btn ${panel === 'history' ? 'active' : ''}`} title="History" onClick={() => togglePanel('history')}>◷</button>
        <button className={`brow-btn ${panel === 'downloads' ? 'active' : ''}`} title="Downloads" onClick={() => togglePanel('downloads')}>⇩</button>
        <button className={`brow-btn ${panel === 'bookmarks' ? 'active' : ''}`} title="Bookmarks" onClick={() => togglePanel('bookmarks')}>★</button>
        <button className={`brow-btn ${showProxy ? 'active' : ''}`} title="Proxy settings" onClick={() => setShowProxy(v => !v)}>🛡️</button>
        <div className="browser-mode-toggle" title="Server-side Chromium render mode">
          <button className="active" type="button">Server Render</button>
        </div>
        <div className="brow-quality">
          <label>Q</label>
          <input type="range" min={30} max={95} value={quality} onChange={e => setQuality(+e.target.value)} title={`Quality: ${quality}`}/>
        </div>
      </div>

      {showProxy && (
        <div className="browser-proxy-panel">
          <div>
            <strong>Browser route</strong>
            <span>Browsing is rendered in server-side Chromium. Apply a route here to restart Chromium through VPN, Tor, or another proxy.</span>
          </div>
          <div className="browser-route-controls">
            <select value={proxy} onChange={e => setProxy(e.target.value)}>
              {ROUTE_PRESETS.map(p => <option key={p.label} value={p.value}>{p.label}</option>)}
              {!ROUTE_PRESETS.some(p => p.value === proxy) && <option value={proxy}>Custom</option>}
            </select>
            <input value={proxy} onChange={e => setProxy(e.target.value)} placeholder="http://vpn-gateway:8888 or socks5://vpn-gateway:1080" />
            <select value={proxyEngine} onChange={e => setEngine(e.target.value)} title="Proxy engine assets">
              <option value="oxide">Oxide Bridge</option>
              <option value="scramjet">Scramjet assets</option>
              <option value="ultraviolet">Ultraviolet assets</option>
            </select>
          </div>
          <div className="browser-route-actions">
            <button className="btn btn-primary btn-sm" onClick={applyProxy}>Apply</button>
            <button className="btn btn-ghost btn-sm" onClick={testRoute}>Test</button>
            <button className="btn btn-ghost btn-sm" onClick={newIdentity}>New Identity</button>
          </div>
          <div className="browser-route-info">
            {routeInfo || `${activeEngine?.label || 'Oxide Bridge'}: ${activeEngine?.available === false ? 'package missing' : activeEngine?.mode || 'ready'} • active renderer is server Chromium`}
          </div>
        </div>
      )}

      <div className="browser-main-area">
        <div className="browser-viewport">
          {browserMode === 'stream' && !isReady && !isError && (
            <div className="browser-overlay">
              <div className="browser-spinner"/>
              <p>Starting browser session...</p>
              <p className="browser-sub">Launching persistent Chromium session</p>
            </div>
          )}
          {browserMode === 'stream' && isError && (
            <div className="browser-overlay">
              <div style={{fontSize:36}}>⚠️</div>
              <p style={{color:'var(--danger)',margin:'10px 0'}}>{status.replace('error:','')}</p>
              <button className="btn btn-primary btn-sm" onClick={() => {
                setStatus('connecting');
                socketRef.current?.emit('browser:start');
              }}>Retry</button>
            </div>
          )}
          <canvas
            ref={canvasRef}
            className="browser-canvas"
            width={viewport.width}
            height={viewport.height}
            style={{ opacity: browserMode === 'stream' && isReady ? 1 : 0, pointerEvents: browserMode === 'stream' ? 'auto' : 'none', cursor: 'default' }}
            onClick={onCanvasClick}
            onContextMenu={onCanvasRightClick}
            onDoubleClick={onCanvasDblClick}
            onMouseMove={onCanvasMouseMove}
            onMouseDown={onCanvasMouseDown}
            onMouseUp={onCanvasMouseUp}
            onWheel={onCanvasWheel}
          />
        </div>
        {renderPanel()}
      </div>

      <div className="browser-statusbar">
        <span className={isReady ? 'stat-ok' : 'stat-muted'}>
          {isReady ? '● Server-side browsing active' : '○ Connecting...'}
        </span>
        <span className="stat-muted" style={{marginLeft:'auto'}}>
          {`Chromium • ${streamMode || 'stream'} • ${quality}% quality • ${proxy ? 'Proxy active' : 'Server route'} • ${activeEngine?.label || 'Oxide Bridge'} assets`}
        </span>
      </div>
    </div>
  );
}
