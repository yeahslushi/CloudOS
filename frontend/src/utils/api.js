const BASE = '/api';

class ApiClient {
  constructor() {
    this.token = localStorage.getItem('cloudos_token');
  }
  setToken(t) {
    this.token = t;
    t ? localStorage.setItem('cloudos_token', t) : localStorage.removeItem('cloudos_token');
  }
  async request(method, path, body = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      cache: 'no-store',
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }
  get(path)         { return this.request('GET',    path); }
  post(path, body)  { return this.request('POST',   path, body); }
  patch(path, body) { return this.request('PATCH',  path, body); }
  delete(path)      { return this.request('DELETE', path); }

  // Auth
  async login(username, password) {
    const data = await this.post('/auth/login', { username, password });
    this.setToken(data.token); return data;
  }
  async register(username, email, password) {
    const data = await this.post('/auth/register', { username, email, password });
    this.setToken(data.token); return data;
  }
  async me() { return this.get('/auth/me'); }
  logout()   { this.setToken(null); }

  // Files — use /api/files?path= (the router handles GET /)
  listFiles(path = '/')   { return this.get(`/files?path=${encodeURIComponent(path)}`); }
  readFile(path)          { return this.get(`/files/read?path=${encodeURIComponent(path)}`); }
  writeFile(path, content){ return this.post('/files/write', { path, content }); }
  touchFile(path, content = '') { return this.post('/files/touch', { path, content }); }
  mkdir(path)             { return this.post('/files/mkdir', { path }); }
  deleteFile(path)        { return this.delete(`/files?path=${encodeURIComponent(path)}`); }
  trashFile(path)         { return this.post('/files/trash', { path }); }
  listTrash()             { return this.get('/files/trash'); }
  restoreTrash(trashedName) { return this.post('/files/restore', { trashedName }); }
  moveFile(from, to)      { return this.post('/files/move', { from, to }); }
  renameFile(from, to)    { return this.post('/files/rename', { from, to }); }
  copyFile(from, to)      { return this.post('/files/copy', { from, to }); }
  convertToCld(path)      { return this.post('/packages/convert', { path }); }
  inspectCld(path)        { return this.get(`/packages/inspect?path=${encodeURIComponent(path)}`); }
  installCld(path)        { return this.post('/packages/install', { path }); }

  // Download URL (not a fetch — returns a direct href for <a> tags)
  downloadUrl(path) {
    return `/api/files/download?path=${encodeURIComponent(path)}&token=${this.token}`;
  }
  previewUrl(path) {
    return `/api/files/preview?path=${encodeURIComponent(path)}&token=${this.token}`;
  }

  // Apps
  getApps()             { return this.get('/apps'); }
  getAppCatalog()       { return this.get('/apps/catalog'); }
  installApp(appId)     { return this.post('/users/apps/install', { appId }); }
  queueInstall(appId)   { return this.post('/install', { appId }); }
  getInstalls()         { return this.get('/install'); }
  getInstall(id)        { return this.get(`/install/${encodeURIComponent(id)}`); }

  // Games
  getGames()            { return this.get('/games'); }
  getGameLibrary()      { return this.get('/games/library'); }
  installGame(gameId)   { return this.post('/games/install', { gameId }); }

  // Container / app store
  startContainer()      { return this.post('/container/start'); }
  stopContainer()       { return this.post('/container/stop'); }
  getContainerStatus()  { return this.get('/container/status'); }
  getContainerApps()    { return this.get('/container/apps'); }
  getContainerCatalog() { return this.get('/container/catalog'); }
  searchContainerPackages(q) { return this.get(`/container/search?q=${encodeURIComponent(q)}`); }
  installContainerApp(appId) { return this.post('/container/install', { appId }); }
  installFlatpak(flatpakId) { return this.post('/container/install', { flatpakId }); }
  getContainerMetrics() { return this.get('/container/metrics'); }
  getGamingDiagnostics() { return this.get('/container/gaming'); }
  getSoberDiagnostics()  { return this.get('/container/sober/diagnostics'); }
  repairSober()          { return this.post('/container/sober/repair'); }
  launchSober()          { return this.post('/container/sober/launch'); }
  getContainerLog(file)  { return this.get(`/container/logs?file=${encodeURIComponent(file)}`); }
  getLaunchedApps()      { return this.get('/container/launched-apps'); }
  stopLaunchedApp(id)    { return this.post(`/container/launched-apps/${encodeURIComponent(id)}/stop`); }

  // Network
  getVpnPresets()       { return this.get('/network/vpn/presets'); }
  checkVpnRoute()       { return this.get('/network/vpn/check'); }
  getProxyPresets()     { return this.get('/proxy/presets'); }
  getProxyEngines()     { return this.get('/proxy/engines'); }
  getProxyStatus()      { return this.get('/proxy/status'); }
  getProxyPasses()      { return this.get('/proxy/passes'); }
  proxyPageUrl(url)     { return `/api/proxy/page?url=${encodeURIComponent(url)}&token=${encodeURIComponent(this.token || '')}`; }
  proxyPassUrl(id)      { return `/api/proxy/pass/${encodeURIComponent(id)}?token=${encodeURIComponent(this.token || '')}`; }

  // Browser
  getBrowserHistory()   { return this.get('/browser/history'); }
  addBrowserHistory(url, title) { return this.post('/browser/history', { url, title }); }
  clearBrowserHistory() { return this.delete('/browser/history'); }
  getBrowserBookmarks() { return this.get('/browser/bookmarks'); }
  addBrowserBookmark(url, title) { return this.post('/browser/bookmarks', { url, title }); }
  removeBrowserBookmark(id) { return this.delete(`/browser/bookmarks/${id}`); }
  getBrowserDownloads() { return this.get('/browser/downloads'); }
  clearBrowserDownloads() { return this.delete('/browser/downloads'); }

  // Chirp
  getChirpProfile()     { return this.get('/chirp/profile'); }
  getChirpContacts()    { return this.get('/chirp/contacts'); }
  addChirpContact(username) { return this.post('/chirp/contacts', { username }); }
  acceptChirpContact(id) { return this.post(`/chirp/contacts/${id}/accept`); }
  blockChirpContact(id) { return this.post(`/chirp/contacts/${id}/block`); }
  getChirpConversations() { return this.get('/chirp/conversations'); }
  startChirpDirect(username) { return this.post('/chirp/conversations/direct', { username }); }
  createChirpGroup(title, usernames) { return this.post('/chirp/conversations/group', { title, usernames }); }
  getChirpMessages(id)  { return this.get(`/chirp/conversations/${encodeURIComponent(id)}/messages`); }
  sendChirpMessage(id, body) { return this.post(`/chirp/conversations/${encodeURIComponent(id)}/messages`, { body }); }
  markChirpRead(id)     { return this.post(`/chirp/conversations/${encodeURIComponent(id)}/read`); }
  reportChirp(data)     { return this.post('/chirp/reports', data); }

  // Debug doctor
  getDoctorReport()     { return this.get('/debug/doctor'); }
  analyzeBug(data)      { return this.post('/debug/analyze', data); }
  applyDebugFix(fix)    { return this.post('/debug/fix', { fix }); }

  // OS health
  getHealth()           { return this.get('/health'); }
  getNodeStatus()       { return this.get('/node/status'); }

  // Admin
  getUsers()            { return this.get('/admin/users'); }
  updateUser(id, data)  { return this.patch(`/admin/users/${id}`, data); }
  deleteUser(id)        { return this.delete(`/admin/users/${id}`); }
  publishApp(data)      { return this.post('/admin/apps', data); }
  getAdminStats()       { return this.get('/admin/stats'); }
  getAdminContainers()  { return this.get('/admin/containers'); }
  adminContainerAction(userId, action) { return this.post(`/admin/containers/${userId}/${action}`); }
  rebuildWorkspaceImage() { return this.post('/admin/workspace-image/rebuild'); }

  // Preferences
  updatePreferences(p)  { return this.patch('/users/preferences', p); }

  // OS surfaces
  globalSearch(q)        { return this.get(`/os/search?q=${encodeURIComponent(q)}`); }
  getOsProfile()         { return this.get('/os/profile'); }
  updateOsProfile(p)     { return this.patch('/os/profile', p); }
  updateOsSettings(p)    { return this.patch('/os/settings', p); }
  getPermissions()       { return this.get('/os/permissions'); }
  grantPermissions(appId, permissions) { return this.post('/os/permissions/grant', { appId, permissions }); }
  revokePermissions(appId) { return this.delete(`/os/permissions/${encodeURIComponent(appId)}`); }
  getProcesses()         { return this.get('/os/processes'); }
  getAdminOps()          { return this.get('/os/admin-ops'); }
  backupUrl()            { return `/api/os/backup?token=${this.token}`; }
  resolveLaunch(target)  { return this.post('/os/launch', target); }
  getNotifications()     { return this.get('/os/notifications'); }
  createNotification(n)  { return this.post('/os/notifications', n); }
  markNotificationRead(id) { return this.post(`/os/notifications/${encodeURIComponent(id)}/read`); }
  clearNotifications()   { return this.delete('/os/notifications'); }
  getActivity()          { return this.get('/os/activity'); }
  getClipboard()         { return this.get('/os/clipboard'); }
  setClipboard(text, source = 'CloudOS') { return this.post('/os/clipboard', { text, source, type: 'text' }); }
  getFileIndex()         { return this.get('/os/index'); }
  rebuildFileIndex()     { return this.post('/os/index/rebuild'); }
  getDiskUsage()         { return this.get('/os/disk'); }
  cleanupDisk(target)    { return this.post('/os/disk/cleanup', { target }); }
  getSecurityReport()    { return this.get('/os/security'); }
  getHealthCenter()      { return this.get('/os/health-center'); }

  // Weather
  getWeather(params = {}) {
    const q = new URLSearchParams(params).toString();
    return this.get(`/weather/current${q ? `?${q}` : ''}`);
  }
  searchWeather(q)       { return this.get(`/weather/search?q=${encodeURIComponent(q)}`); }
}

export const api = new ApiClient();
