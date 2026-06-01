const onlineUsers = new Map();

const userRoom = (userId) => `chirp:user:${userId}`;
const conversationRoom = (conversationId) => `chirp:conversation:${conversationId}`;

const emitPresence = (namespace, userId, online) => {
  namespace.emit('chirp:presence', {
    userId,
    online,
    at: new Date().toISOString(),
  });
};

const setupChirpSocket = (namespace) => {
  namespace.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(userRoom(userId));

    const count = (onlineUsers.get(userId) || 0) + 1;
    onlineUsers.set(userId, count);
    if (count === 1) emitPresence(namespace, userId, true);

    socket.on('chirp:join', ({ conversationId } = {}) => {
      if (conversationId) socket.join(conversationRoom(conversationId));
    });

    socket.on('chirp:leave', ({ conversationId } = {}) => {
      if (conversationId) socket.leave(conversationRoom(conversationId));
    });

    socket.on('chirp:typing', ({ conversationId, typing } = {}) => {
      if (!conversationId) return;
      socket.to(conversationRoom(conversationId)).emit('chirp:typing', {
        conversationId,
        userId,
        username: socket.user.username,
        typing: !!typing,
      });
    });

    socket.on('disconnect', () => {
      const next = Math.max(0, (onlineUsers.get(userId) || 1) - 1);
      if (next) onlineUsers.set(userId, next);
      else {
        onlineUsers.delete(userId);
        emitPresence(namespace, userId, false);
      }
    });
  });
};

const emitConversationEvent = (io, conversationId, event, payload) => {
  io.of('/chirp').to(conversationRoom(conversationId)).emit(event, payload);
};

const emitUserEvent = (io, userId, event, payload) => {
  io.of('/chirp').to(userRoom(userId)).emit(event, payload);
};

const isOnline = (userId) => onlineUsers.has(String(userId));

module.exports = {
  setupChirpSocket,
  emitConversationEvent,
  emitUserEvent,
  isOnline,
};
