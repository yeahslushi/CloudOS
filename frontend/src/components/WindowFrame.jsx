import React, { useRef, useCallback, useState } from 'react';
import { useWM } from './WindowManager';
import AppRouter from './AppRouter';
import './WindowFrame.css';

export default function WindowFrame({ win }) {
  const {
    closeWindow, minimizeWindow, maximizeWindow, bringToFront, updateWindow,
    moveWindowToWorkspace, activeId, workspaces,
  } = useWM();
  const dragging = useRef(false);
  const resizing = useRef(false);
  const dragStart = useRef({});
  const [snapPreview, setSnapPreview] = useState(null);
  const isActive = activeId === win.id;

  const onTitlebarMouseDown = useCallback((e) => {
    if (e.button !== 0 || win.maximized) return;
    if (e.target.closest('.win-controls')) return;
    e.preventDefault();
    bringToFront(win.id);
    dragging.current = true;
    dragStart.current = { mx: e.clientX, my: e.clientY, wx: win.x, wy: win.y };

    const previewFor = (ev) => {
      const edge = 18;
      const desktopH = Math.max(260, window.innerHeight - 48);
      const halfW = Math.floor(window.innerWidth / 2);
      const halfH = Math.floor(desktopH / 2);
      if (ev.clientY <= edge) return { x: 8, y: 8, w: window.innerWidth - 16, h: desktopH - 16 };
      if (ev.clientX <= edge && ev.clientY <= window.innerHeight / 2) return { x: 8, y: 8, w: halfW - 12, h: halfH - 12 };
      if (ev.clientX <= edge && ev.clientY > window.innerHeight / 2) return { x: 8, y: halfH + 6, w: halfW - 12, h: halfH - 12 };
      if (ev.clientX >= window.innerWidth - edge && ev.clientY <= window.innerHeight / 2) return { x: halfW + 4, y: 8, w: halfW - 12, h: halfH - 12 };
      if (ev.clientX >= window.innerWidth - edge && ev.clientY > window.innerHeight / 2) return { x: halfW + 4, y: halfH + 6, w: halfW - 12, h: halfH - 12 };
      if (ev.clientX <= edge) return { x: 8, y: 8, w: halfW - 12, h: desktopH - 16 };
      if (ev.clientX >= window.innerWidth - edge) return { x: halfW + 4, y: 8, w: halfW - 12, h: desktopH - 16 };
      return null;
    };

    const onMove = (ev) => {
      if (!dragging.current) return;
      const nx = Math.max(-win.w + 80, dragStart.current.wx + ev.clientX - dragStart.current.mx);
      const ny = Math.max(0, dragStart.current.wy + ev.clientY - dragStart.current.my);
      dragStart.current.nx = nx;
      dragStart.current.ny = ny;
      setSnapPreview(previewFor(ev));
      updateWindow(win.id, { x: nx, y: ny });
    };
    const onUp = (ev) => {
      dragging.current = false;
      setSnapPreview(null);
      const edge = 18;
      const desktopH = Math.max(260, window.innerHeight - 48);
      if (ev.clientY <= edge) {
        maximizeWindow(win.id);
      } else if (ev.clientX <= edge && ev.clientY <= window.innerHeight / 2) {
        updateWindow(win.id, { maximized: false, x: 0, y: 0, w: Math.max(win.minW, Math.floor(window.innerWidth / 2)), h: Math.floor(desktopH / 2) });
      } else if (ev.clientX <= edge && ev.clientY > window.innerHeight / 2) {
        updateWindow(win.id, { maximized: false, x: 0, y: Math.floor(desktopH / 2), w: Math.max(win.minW, Math.floor(window.innerWidth / 2)), h: Math.floor(desktopH / 2) });
      } else if (ev.clientX >= window.innerWidth - edge && ev.clientY <= window.innerHeight / 2) {
        const w = Math.max(win.minW, Math.floor(window.innerWidth / 2));
        updateWindow(win.id, { maximized: false, x: window.innerWidth - w, y: 0, w, h: Math.floor(desktopH / 2) });
      } else if (ev.clientX >= window.innerWidth - edge && ev.clientY > window.innerHeight / 2) {
        const w = Math.max(win.minW, Math.floor(window.innerWidth / 2));
        updateWindow(win.id, { maximized: false, x: window.innerWidth - w, y: Math.floor(desktopH / 2), w, h: Math.floor(desktopH / 2) });
      } else if (ev.clientX <= edge) {
        updateWindow(win.id, {
          maximized: false,
          x: 0,
          y: 0,
          w: Math.max(win.minW, Math.floor(window.innerWidth / 2)),
          h: desktopH,
        });
      } else if (ev.clientX >= window.innerWidth - edge) {
        const w = Math.max(win.minW, Math.floor(window.innerWidth / 2));
        updateWindow(win.id, {
          maximized: false,
          x: window.innerWidth - w,
          y: 0,
          w,
          h: desktopH,
        });
      }
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [win, bringToFront, updateWindow]);

  const onResizeMouseDown = useCallback((e, dir) => {
    e.preventDefault(); e.stopPropagation();
    resizing.current = true;
    dragStart.current = { mx: e.clientX, my: e.clientY, wx: win.x, wy: win.y, ww: win.w, wh: win.h, dir };

    const onMove = (ev) => {
      if (!resizing.current) return;
      const { mx, my, wx, wy, ww, wh, dir } = dragStart.current;
      const dx = ev.clientX - mx, dy = ev.clientY - my;
      let nx = wx, ny = wy, nw = ww, nh = wh;
      if (dir.includes('e')) nw = Math.max(win.minW, ww + dx);
      if (dir.includes('s')) nh = Math.max(win.minH, wh + dy);
      if (dir.includes('w')) { nw = Math.max(win.minW, ww - dx); nx = wx + (ww - nw); }
      if (dir.includes('n')) { nh = Math.max(win.minH, wh - dy); ny = wy + (wh - nh); }
      updateWindow(win.id, { x: nx, y: ny, w: nw, h: nh });
    };
    const onUp = () => {
      resizing.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [win, updateWindow]);

  if (win.minimized) return null;

  const style = win.maximized
    ? { left: 0, top: 0, width: '100%', height: 'calc(100% - 0px)', zIndex: win.zIndex }
    : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.zIndex };

  return (
    <div
      className={`window-frame ${isActive ? 'active' : 'inactive'}`}
      style={style}
      onMouseDown={() => bringToFront(win.id)}
    >
      {snapPreview && <div className="snap-preview" style={{ left: snapPreview.x, top: snapPreview.y, width: snapPreview.w, height: snapPreview.h }} />}
      {/* Title bar */}
      <div
        className="win-titlebar"
        onMouseDown={onTitlebarMouseDown}
        onDoubleClick={() => maximizeWindow(win.id)}
      >
        <div className="win-icon">{win.icon}</div>
        <div className="win-title">{win.title}</div>
        <select
          className="win-workspace-select"
          value={win.workspace ?? 0}
          title="Move to workspace"
          onMouseDown={e => e.stopPropagation()}
          onChange={e => moveWindowToWorkspace(win.id, Number(e.target.value))}
        >
          {workspaces.map(ws => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
        </select>
        <div className="win-controls">
          <button
            className="win-btn minimize"
            onMouseDown={e => e.stopPropagation()}
            onClick={() => minimizeWindow(win.id)}
            title="Minimize"
          >
            <svg viewBox="0 0 12 2" width="12" height="2"><rect width="12" height="1.5" y="0.25" rx="1" fill="currentColor"/></svg>
          </button>
          <button
            className="win-btn maximize"
            onMouseDown={e => e.stopPropagation()}
            onClick={() => maximizeWindow(win.id)}
            title={win.maximized ? 'Restore' : 'Maximize'}
          >
            {win.maximized
              ? <svg viewBox="0 0 12 12" width="10" height="10"><path d="M3,1 L11,1 L11,9 M1,3 L9,3 L9,11 L1,11 Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/></svg>
              : <svg viewBox="0 0 12 12" width="10" height="10"><rect x="1" y="1" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3"/></svg>
            }
          </button>
          <button
            className="win-btn close"
            onMouseDown={e => e.stopPropagation()}
            onClick={() => closeWindow(win.id)}
            title="Close"
          >
            <svg viewBox="0 0 12 12" width="10" height="10">
              <line x1="2" y1="2" x2="10" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              <line x1="10" y1="2" x2="2"  y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
      </div>

      {/* App content */}
      <div className="win-content">
        <AppRouter appType={win.appType} props={win.props} winId={win.id} isActive={isActive} />
      </div>

      {/* Resize handles — only when not maximized */}
      {!win.maximized && ['n','ne','e','se','s','sw','w','nw'].map(dir => (
        <div key={dir} className={`resize-handle resize-${dir}`} onMouseDown={e => onResizeMouseDown(e, dir)} />
      ))}
    </div>
  );
}
