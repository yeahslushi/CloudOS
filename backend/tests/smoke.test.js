const assert = require('assert');
const os = require('os');
const path = require('path');

process.env.USER_DATA_DIR = path.join(os.tmpdir(), `cloudos-test-${Date.now()}`);
process.env.NODE_ENV = 'test';
process.env.CLOUDOS_DISABLE_SOCKET_EMIT = '1';

const { getAppCatalog, findCatalogApp } = require('../services/appCatalog');
const { validateInstall } = require('../services/installManager');
const { normalizeTargetUrl } = require('../services/proxyTools');
const { initUserStorage, safeJoin } = require('../services/storage');
const { convertToCloudPackage, readCloudPackage } = require('../services/cloudPackage');
const { buildFileIndex } = require('../services/fileIndexer');
const { addNotification, listNotifications, setClipboard, getClipboard } = require('../services/osEvents');

(async () => {
  const catalog = getAppCatalog();
  assert(catalog.some((app) => app.appId === 'chirp'), 'catalog includes Chirp');
  assert(catalog.some((app) => app.category === 'Games'), 'catalog includes Games category');

  validateInstall(findCatalogApp('chirp'));
  assert.throws(() => validateInstall({ appId: 'bad', installProvider: 'curl-pipe-sh' }), /not allowed/);

  assert.strictEqual(normalizeTargetUrl('example.com').href, 'https://example.com/');
  assert.throws(() => normalizeTargetUrl('file:///etc/passwd'), /Only http and https/);

  await initUserStorage('user-a');
  const downloads = await safeJoin('user-a', '/Downloads/test.txt');
  assert(downloads.includes(`${path.sep}Downloads${path.sep}`), 'safeJoin stays inside user Downloads');
  await assert.rejects(() => safeJoin('user-a', '../../etc/passwd'), /Path traversal/);

  const debPath = await safeJoin('user-a', '/Downloads/example.deb');
  require('fs').writeFileSync(debPath, 'not a real deb, just package import test');
  const cld = await convertToCloudPackage('user-a', '/Downloads/example.deb');
  assert(cld.path.endsWith('.cld'), 'converter creates .cld file');
  const manifest = await readCloudPackage('user-a', cld.path);
  assert.strictEqual(manifest.installProvider, 'deb-review');
  const index = await buildFileIndex('user-a');
  assert(index.count > 0, 'file index contains files');
  await addNotification('user-a', { title: 'Test notification' });
  assert((await listNotifications('user-a')).length > 0, 'notification persisted');
  await setClipboard('user-a', { text: 'hello' });
  assert.strictEqual((await getClipboard('user-a'))[0].text, 'hello');

  console.log('CloudOS smoke tests passed');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
