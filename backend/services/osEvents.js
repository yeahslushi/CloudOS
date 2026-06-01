const path = require('path');
const fs = require('fs').promises;
const { randomUUID } = require('crypto');
const { getUserCloudOSDir, initUserStorage } = require('./storage');

const readJson = async (file, fallback) => {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
};

const writeJson = async (file, value) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value, null, 2), 'utf8');
};

const paths = async (userId) => {
  await initUserStorage(userId);
  const dir = path.join(getUserCloudOSDir(userId), 'os');
  return {
    notifications: path.join(dir, 'notifications.json'),
    activity: path.join(dir, 'activity.json'),
    clipboard: path.join(dir, 'clipboard.json'),
    index: path.join(dir, 'file-index.json'),
  };
};

const emit = (userId, event, payload) => {
  if (process.env.NODE_ENV === 'test' || process.env.CLOUDOS_DISABLE_SOCKET_EMIT === '1') return;
  try {
    const { io } = require('../server');
    io?.to(`user:${userId}`).emit(event, payload);
  } catch {}
};

const addActivity = async (userId, event) => {
  const p = await paths(userId);
  const items = await readJson(p.activity, []);
  const item = {
    id: randomUUID(),
    at: new Date().toISOString(),
    category: event.category || 'system',
    title: event.title || 'Activity',
    body: event.body || '',
    data: event.data || {},
  };
  const next = [item, ...items].slice(0, 500);
  await writeJson(p.activity, next);
  emit(userId, 'os:activity', { item });
  return item;
};

const addNotification = async (userId, notification) => {
  const p = await paths(userId);
  const items = await readJson(p.notifications, []);
  const item = {
    id: randomUUID(),
    at: new Date().toISOString(),
    read: false,
    icon: notification.icon || '🔔',
    title: notification.title || 'CloudOS',
    body: notification.body || '',
    appId: notification.appId || 'system',
    actions: notification.actions || [],
    data: notification.data || {},
  };
  const next = [item, ...items].slice(0, 250);
  await writeJson(p.notifications, next);
  emit(userId, 'os:notification', { notification: item });
  await addActivity(userId, {
    category: 'notification',
    title: item.title,
    body: item.body,
    data: { notificationId: item.id, appId: item.appId },
  });
  return item;
};

const listNotifications = async (userId) => readJson((await paths(userId)).notifications, []);
const listActivity = async (userId) => readJson((await paths(userId)).activity, []);

const markNotificationRead = async (userId, id) => {
  const p = await paths(userId);
  const items = await readJson(p.notifications, []);
  const next = items.map(item => item.id === id ? { ...item, read: true } : item);
  await writeJson(p.notifications, next);
  return next;
};

const clearNotifications = async (userId) => {
  const p = await paths(userId);
  await writeJson(p.notifications, []);
  return [];
};

const setClipboard = async (userId, value) => {
  const p = await paths(userId);
  const items = await readJson(p.clipboard, []);
  const item = {
    id: randomUUID(),
    at: new Date().toISOString(),
    type: value.type || 'text',
    text: String(value.text || '').slice(0, 20000),
    source: value.source || 'CloudOS',
  };
  const next = [item, ...items.filter(existing => existing.text !== item.text)].slice(0, 50);
  await writeJson(p.clipboard, next);
  emit(userId, 'os:clipboard', { item });
  return item;
};

const getClipboard = async (userId) => readJson((await paths(userId)).clipboard, []);

module.exports = {
  addActivity,
  addNotification,
  listNotifications,
  listActivity,
  markNotificationRead,
  clearNotifications,
  setClipboard,
  getClipboard,
};
