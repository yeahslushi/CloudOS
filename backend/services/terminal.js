const { startContainer } = require('./container');

const terminalSessions = new Map();
const CLOUDOS_HOME = '/home/cloudos';

const setupTerminalSocket = (namespace) => {
  namespace.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    const username = socket.user.username;
    let pty = null;

    socket.on('terminal:create', async (opts = {}) => {
      if (terminalSessions.has(userId)) {
        const existing = terminalSessions.get(userId);
        try { existing.pty.kill(); } catch {}
        terminalSessions.delete(userId);
      }

      try {
        const nodePty = require('node-pty');
        const info = await startContainer(userId, socket.handshake.auth?.token || '');
        const container = info.containerId;

        pty = nodePty.spawn('docker', [
          'exec',
          '-it',
          '-w',
          CLOUDOS_HOME,
          '-e',
          `HOME=${CLOUDOS_HOME}`,
          '-e',
          `USER=${username}`,
          '-e',
          'TERM=xterm-256color',
          '-e',
          'COLORTERM=truecolor',
          container,
          'bash',
          '--login',
        ], {
          name: 'xterm-256color',
          cols: opts.cols || 100,
          rows: opts.rows || 28,
          cwd: '/',
          env: {
            ...process.env,
            TERM: 'xterm-256color',
            COLORTERM: 'truecolor',
          },
        });

        terminalSessions.set(userId, { pty, socketId: socket.id });

        pty.onData((data) => socket.emit('terminal:data', data));
        pty.onExit(({ exitCode }) => {
          socket.emit('terminal:exit', { exitCode });
          terminalSessions.delete(userId);
        });

        socket.emit('terminal:ready', { pid: pty.pid, cwd: CLOUDOS_HOME });
      } catch (err) {
        console.error('[TERMINAL] Spawn error:', err.message);
        socket.emit('terminal:error', { message: `Failed to start terminal: ${err.message}` });
      }
    });

    socket.on('terminal:input', (data) => pty?.write(data));
    socket.on('terminal:resize', ({ cols, rows }) => {
      try { pty?.resize(cols, rows); } catch {}
    });

    socket.on('disconnect', () => {
      setTimeout(() => {
        const session = terminalSessions.get(userId);
        if (session && session.socketId === socket.id) {
          try { session.pty.kill(); } catch {}
          terminalSessions.delete(userId);
        }
      }, 10 * 60 * 1000);
    });
  });
};

module.exports = { setupTerminalSocket };