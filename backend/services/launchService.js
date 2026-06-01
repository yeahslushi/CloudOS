const path = require('path');
const { readCloudPackage } = require('./cloudPackage');

const TEXT_EXTS = new Set(['txt', 'md', 'json', 'js', 'jsx', 'ts', 'tsx', 'css', 'html', 'log', 'csv', 'xml', 'yml', 'yaml']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp']);
const MEDIA_EXTS = new Set(['mp4', 'webm', 'mp3', 'wav', 'ogg']);

const resolveLaunch = async (user, target = {}) => {
  const type = target.type || (target.url ? 'url' : target.path ? 'file' : 'app');
  if (type === 'url') {
    return { action: 'open-app', appType: 'browser', props: { url: target.url }, title: target.url, icon: '🌐' };
  }
  if (type === 'app') {
    return { action: 'open-app', appType: target.appId, props: target.props || {}, title: target.title, icon: target.icon };
  }
  if (type === 'chirp-contact') {
    return { action: 'open-app', appType: 'chirp', props: { username: target.username }, title: `Chirp - ${target.username}`, icon: '💬' };
  }
  if (type === 'linux-app') {
    return { action: 'open-app', appType: 'container', props: { launch: target.exec }, title: target.name, icon: '🪟' };
  }
  if (type === 'file') {
    const ext = path.extname(target.path || '').slice(1).toLowerCase();
    if (ext === 'cld') {
      let pkg = null;
      try { pkg = await readCloudPackage(user._id.toString(), target.path); } catch {}
      return { action: 'open-app', appType: 'package-installer', props: { packagePath: target.path }, title: pkg?.name || path.basename(target.path), icon: pkg?.icon || '☁️' };
    }
    if (TEXT_EXTS.has(ext) || !ext) return { action: 'open-app', appType: 'editor', props: { initialPath: target.path }, title: path.basename(target.path), icon: '📝' };
    if (IMAGE_EXTS.has(ext) || MEDIA_EXTS.has(ext) || ext === 'pdf') return { action: 'open-app', appType: 'preview', props: { path: target.path }, title: path.basename(target.path), icon: '👁️' };
    return { action: 'open-app', appType: 'files', props: { initialPath: path.posix.dirname(target.path) || '/' }, title: 'File Inspector', icon: '📄' };
  }
  throw new Error('Unsupported launch target');
};

module.exports = { resolveLaunch };
