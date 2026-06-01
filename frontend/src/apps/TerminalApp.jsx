import React, { useEffect, useRef } from 'react';
import { getTerminalSocket } from '../utils/socket';
import { useWM } from '../components/WindowManager';
import './TerminalApp.css';

export default function TerminalApp({ isActive }) {
  const { openApp } = useWM();
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitAddonRef = useRef(null);
  const socketRef = useRef(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    let term, fitAddon;

    const init = async () => {
      const { Terminal } = await import('xterm');
      const { FitAddon } = await import('xterm-addon-fit');
      const { WebLinksAddon } = await import('xterm-addon-web-links');
      await import('xterm/css/xterm.css');

      term = new Terminal({
        theme: {
          background: '#0d1117',
          foreground: '#c9d1d9',
          cursor: '#58a6ff',
          selectionBackground: 'rgba(88,166,255,0.3)',
          black: '#484f58', red: '#ff7b72', green: '#3fb950',
          yellow: '#d29922', blue: '#58a6ff', magenta: '#bc8cff',
          cyan: '#39c5cf', white: '#b1bac4',
          brightBlack: '#6e7681', brightRed: '#ffa198', brightGreen: '#56d364',
          brightYellow: '#e3b341', brightBlue: '#79c0ff', brightMagenta: '#d2a8ff',
          brightCyan: '#56d4dd', brightWhite: '#f0f6fc',
        },
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        fontSize: 13,
        lineHeight: 1.4,
        cursorBlink: true,
        cursorStyle: 'block',
        allowTransparency: true,
        scrollback: 5000,
      });

      fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.loadAddon(new WebLinksAddon());
      term.open(containerRef.current);
      fitAddon.fit();

      termRef.current = term;
      fitAddonRef.current = fitAddon;

      // Connect socket
      const socket = getTerminalSocket();
      socketRef.current = socket;

      socket.emit('terminal:create', { cols: term.cols, rows: term.rows });

      socket.on('terminal:ready', ({ pid }) => {
        term.writeln(`\x1b[32m CloudOS Terminal (PID: ${pid})\x1b[0m`);
        term.writeln('');
      });

      socket.on('terminal:data', (data) => term.write(data));

      socket.on('terminal:error', ({ message }) => {
        term.writeln(`\x1b[31mError: ${message}\x1b[0m`);
      });

      socket.on('terminal:exit', ({ exitCode }) => {
        term.writeln(`\r\n\x1b[33m[Process exited with code ${exitCode}]\x1b[0m`);
      });

      term.onData((data) => socket.emit('terminal:input', data));

      term.onResize(({ cols, rows }) => {
        socket.emit('terminal:resize', { cols, rows });
      });
    };

    init().catch(console.error);

    return () => {
      if (termRef.current) { termRef.current.dispose(); termRef.current = null; }
    };
  }, []);

  // Fit on resize
  useEffect(() => {
    if (!fitAddonRef.current) return;
    const ro = new ResizeObserver(() => {
      try { fitAddonRef.current?.fit(); } catch (_) {}
    });
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="terminal-app">
      <div className="terminal-toolbar">
        <span style={{ color: '#3fb950', fontSize: 11, fontFamily: 'var(--font-mono)' }}>
          ● shell
        </span>
        <button className="terminal-chip" onClick={() => socketRef.current?.emit('terminal:input', 'fastfetch || neofetch || uname -a\n')}>system</button>
        <button className="terminal-chip" onClick={() => socketRef.current?.emit('terminal:input', 'git status\n')}>git</button>
        <button className="terminal-chip" onClick={() => socketRef.current?.emit('terminal:input', 'ls -la\n')}>ls</button>
        <button className="terminal-chip" onClick={() => openApp('terminal', {}, { multiInstance: true, title: 'Terminal', icon: '🖥️' })}>new</button>
        <button className="icon-btn" title="Clear" onClick={() => termRef.current?.clear()}>
          🗑️
        </button>
      </div>
      <div ref={containerRef} className="terminal-container" />
    </div>
  );
}
