const activeUsers = new Map();

const NODE_ID = process.env.CLOUDOS_NODE_ID || process.env.HOSTNAME || 'cloudos-us-1';
const NODE_REGION = process.env.CLOUDOS_NODE_REGION || 'US';
const NODE_LABEL = process.env.CLOUDOS_NODE_LABEL || `${NODE_REGION} Node`;
const NODE_MAX_USERS = Number.parseInt(process.env.CLOUDOS_NODE_MAX_USERS || '0', 10);
const NODE_PUBLIC_URL = process.env.CLOUDOS_NODE_PUBLIC_URL || '';
const NODE_FALLBACK_URL = process.env.CLOUDOS_FALLBACK_URL || '';

const now = () => Date.now();
const ACTIVE_TTL = Number.parseInt(process.env.CLOUDOS_NODE_ACTIVE_TTL_MS || '120000', 10);

const prune = () => {
  const cutoff = now() - ACTIVE_TTL;
  for (const [userId, meta] of activeUsers.entries()) {
    if (meta.lastSeen < cutoff && meta.sockets <= 0) activeUsers.delete(userId);
  }
};

const touchUser = (userId, deltaSockets = 0) => {
  if (!userId) return;
  prune();
  const key = String(userId);
  const existing = activeUsers.get(key) || { sockets: 0, firstSeen: now() };
  activeUsers.set(key, {
    ...existing,
    sockets: Math.max(0, existing.sockets + deltaSockets),
    lastSeen: now(),
  });
};

const canAcceptUser = (userId) => {
  prune();
  if (!NODE_MAX_USERS || activeUsers.has(String(userId))) return true;
  return activeUsers.size < NODE_MAX_USERS;
};

const getNodeStatus = () => {
  prune();
  return {
    id: NODE_ID,
    label: NODE_LABEL,
    region: NODE_REGION,
    publicUrl: NODE_PUBLIC_URL,
    fallbackUrl: NODE_FALLBACK_URL,
    maxUsers: NODE_MAX_USERS || null,
    activeUsers: activeUsers.size,
    availableSlots: NODE_MAX_USERS ? Math.max(0, NODE_MAX_USERS - activeUsers.size) : null,
    saturated: NODE_MAX_USERS ? activeUsers.size >= NODE_MAX_USERS : false,
  };
};

const attachSocketCapacity = (socket, next) => {
  const userId = socket.user?._id?.toString();
  if (!userId) return next();
  if (!canAcceptUser(userId)) {
    return next(new Error('This edge node is full'));
  }
  touchUser(userId, 1);
  socket.on('disconnect', () => touchUser(userId, -1));
  return next();
};

module.exports = {
  getNodeStatus,
  attachSocketCapacity,
  touchUser,
};
