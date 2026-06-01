import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './PackageInstallerApp.css';

export default function PackageInstallerApp({ packagePath }) {
  const [manifest, setManifest] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!packagePath) return;
    api.inspectCld(packagePath).then(res => setManifest(res.package)).catch(err => setMessage(err.message));
  }, [packagePath]);

  const install = async () => {
    setBusy(true);
    try {
      const res = await api.installCld(packagePath);
      setMessage(`Installed. Launcher created at ${res.launcherPath}${res.warnings?.length ? ` (${res.warnings.join(' ')})` : ''}`);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!packagePath) return <div className="pkg-installer empty">No package selected.</div>;

  return (
    <div className="pkg-installer">
      {!manifest ? <div className="pkg-installer empty">{message || 'Loading package...'}</div> : (
        <>
          <header>
            <div className="pkg-installer-icon">{manifest.icon || '☁️'}</div>
            <div>
              <h2>{manifest.name}</h2>
              <p>{manifest.source?.originalName}</p>
            </div>
          </header>
          <section>
            <h3>Package Details</h3>
            <dl>
              <dt>Provider</dt><dd>{manifest.installProvider}</dd>
              <dt>Version</dt><dd>{manifest.version}</dd>
              <dt>Source hash</dt><dd>{manifest.source?.sha256}</dd>
              <dt>Display</dt><dd>{manifest.display?.requiresGui ? 'GUI app/window expected' : 'CloudOS launcher/file package'}</dd>
            </dl>
          </section>
          <section>
            <h3>Permissions</h3>
            <div className="pkg-perms">{(manifest.permissions || []).map(p => <span key={p}>{p}</span>)}</div>
          </section>
          <section className="pkg-warning">
            {manifest.install?.notes || 'CloudOS will install a launcher and keep the original imported file in your home folder.'}
          </section>
          {message && <div className="pkg-message">{message}</div>}
          <footer>
            <button className="btn btn-primary" disabled={busy} onClick={install}>{busy ? 'Installing...' : 'Install'}</button>
          </footer>
        </>
      )}
    </div>
  );
}
