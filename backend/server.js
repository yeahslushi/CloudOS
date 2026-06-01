require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const { Server } = require('socket.io');
const mongoose = require('mongoose');

const authRoutes      = require('./routes/auth');
const userRoutes      = require('./routes/users');
const fileRoutes      = require('./routes/files');
const appRoutes       = require('./routes/apps');
const adminRoutes     = require('./routes/admin');
const containerRoutes = require('./routes/container');
const browserRoutes   = require('./routes/browser');
const nodeRoutes      = require('./routes/node');
const networkRoutes   = require('./routes/network');
const debugRoutes     = require('./routes/debug');
const gameRoutes      = require('./routes/games');
const proxyRoutes     = require('./routes/proxy');
const installRoutes   = require('./routes/install');
const chirpRoutes     = require('./routes/chirp');
const packageRoutes   = require('./routes/packages');
const osRoutes        = require('./routes/os');
const weatherRoutes   = require('./routes/weather');
const { router: proxyEngineRoutes, mountProxyEngineAssets } = require('./routes/proxyEngines');

const { setupTerminalSocket } = require('./services/terminal');
const { setupBrowserSocket }  = require('./services/browser');
const { setupChirpSocket }    = require('./services/chirpRealtime');
const { authenticateSocket }  = require('./middleware/auth');
const { getNodeStatus, attachSocketCapacity } = require('./services/nodeCapacity');

const app    = express();
const server = http.createServer(app);

// Export io early so container route can reference it
const io = new Server(server, {
  cors: {
    origin: process.env.NODE_ENV === 'development' ? '*' : false,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  maxHttpBufferSize: 2e7,   // 20MB — needed for binary browser frames
  pingTimeout: 60000,
  pingInterval: 25000,
});
module.exports.io = io;     // referenced by container route

// DB — support both MONGODB_URI and MONGO_URI for compatibility
const MONGO = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cloudos';
mongoose.connect(MONGO)
  .then(() => console.log('[DB] MongoDB connected:', MONGO.replace(/\/\/.*@/, '//')))
  .catch(err => console.error('[DB] Connection error:', err.message));

// Middleware
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cors({ origin: process.env.NODE_ENV === 'development' ? '*' : false, credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

// Static
mountProxyEngineAssets(app);
app.use(express.static(path.join(__dirname, '../frontend/dist'), {
  maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  immutable: process.env.NODE_ENV === 'production',
}));

// API
app.use('/api/auth',      authRoutes);
app.use('/api/users',     userRoutes);
app.use('/api/files',     fileRoutes);
app.use('/api/apps',      appRoutes);
app.use('/api/admin',     adminRoutes);
app.use('/api/container', containerRoutes);
app.use('/api/browser',   browserRoutes);
app.use('/api/node',      nodeRoutes);
app.use('/api/network',   networkRoutes);
app.use('/api/debug',     debugRoutes);
app.use('/api/games',     gameRoutes);
app.use('/api/proxy',     proxyRoutes);
app.use('/api/install',   installRoutes);
app.use('/api/chirp',     chirpRoutes);
app.use('/api/packages',  packageRoutes);
app.use('/api/os',        osRoutes);
app.use('/api/weather',   weatherRoutes);
app.use('/api/proxy',     proxyEngineRoutes);

app.get('/api/health', (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    uptime: process.uptime(),
    latencyMode: process.env.LATENCY_MODE || 'balanced',
    memory: {
      rss: mem.rss,
      heapUsed: mem.heapUsed,
      heapTotal: mem.heapTotal,
    },
    node: getNodeStatus(),
  });
});

// SPA fallback
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../frontend/dist/index.html')));

// Socket namespaces
const terminalNS = io.of('/terminal');
terminalNS.use(authenticateSocket);
terminalNS.use(attachSocketCapacity);
setupTerminalSocket(terminalNS);

const browserNS = io.of('/browser');
browserNS.use(authenticateSocket);
browserNS.use(attachSocketCapacity);
setupBrowserSocket(browserNS);

const chirpNS = io.of('/chirp');
chirpNS.use(authenticateSocket);
setupChirpSocket(chirpNS);

io.use(authenticateSocket);
io.use(attachSocketCapacity);
io.on('connection', (socket) => {
  socket.join(`user:${socket.user?._id}`);
  socket.on('disconnect', () => {});
});

const PORT = process.env.PORT || 35509;
server.listen(PORT, () => {
  console.log(`[SERVER] CloudOS running on http://localhost:${PORT}`);
  console.log('[SERVER] Node status:', getNodeStatus());
});

module.exports = { app, server, io };
