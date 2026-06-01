import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../utils/api';
import { useWM } from '../components/WindowManager';
import './FilesApp.css';

const FILE_ICONS = {
  directory:'📁', txt:'📄', md:'📝', js:'📜', jsx:'📜', ts:'📜', tsx:'📜',
  json:'📋', html:'🌐', css:'🎨', png:'🖼️', jpg:'🖼️', jpeg:'🖼️', gif:'🖼️',
  svg:'🖼️', mp4:'🎬', mp3:'🎵', wav:'🎵', pdf:'📕', zip:'🗜️', tar:'🗜️',
  gz:'🗜️', sh:'⚙️', py:'🐍', rb:'💎', go:'🐹', rs:'🦀', c:'⚙️', cpp:'⚙️',
  exe:'💾', deb:'📦', default:'📄',
  oxe:'💠', cld:'☁️', appimage:'📦', flatpakref:'📦',
};
const getIcon = (f) => f.type === 'directory' ? '📁' : (FILE_ICONS[f.extension?.toLowerCase()] || '📄');
const fmtSize = (b) => !b ? '—' : b < 1024 ? b+' B' : b < 1048576 ? (b/1024).toFixed(1)+' KB' : (b/1048576).toFixed(1)+' MB';
const fmtDate = (d) => new Date(d).toLocaleDateString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});

const PREVIEW_EXTS = new Set(['png','jpg','jpeg','gif','svg','webp','bmp','pdf','mp4','webm']);
const TEXT_EXTS    = new Set(['txt','md','js','jsx','ts','tsx','json','html','css','sh','py','rb','go','rs','c','cpp','h','yaml','yml','xml','csv','log','conf','ini','oxe']);
const CLD_IMPORT_EXTS = new Set(['exe', 'deb', 'appimage', 'sh', 'flatpakref', 'desktop', 'oxe']);

export default function FilesApp({ initialPath }) {
  const { openApp } = useWM();
  const [curPath, setCurPath]     = useState(initialPath || '/');
  const [files, setFiles]         = useState([]);
  const [loading, setLoading]     = useState(false);
  const [selected, setSelected]   = useState(new Set());
  const [lastClick, setLastClick] = useState(null);
  const [viewMode, setViewMode]   = useState('list');
  const [ctxMenu, setCtxMenu]     = useState(null);
  const [renaming, setRenaming]   = useState(null);
  const [renameVal, setRenameVal] = useState('');
  const [newFolderMode, setNewFolderMode] = useState(false);
  const [newFileMode, setNewFileMode] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [error, setError]         = useState('');
  const [preview, setPreview]     = useState(null);    // { file, content }
  const [dragging, setDragging]   = useState(false);
  const [sortBy, setSortBy]       = useState('name');
  const [sortDir, setSortDir]     = useState(1);
  const uploadRef = useRef();

  const token = localStorage.getItem('cloudos_token') || '';

  const load = useCallback(async (p) => {
    setLoading(true); setError(''); setSelected(new Set()); setRenaming(null);
    try {
      const { files: f } = await api.listFiles(p);
      f.sort((a,b) => {
        if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
        if (sortBy === 'name')     return a.name.localeCompare(b.name) * sortDir;
        if (sortBy === 'size')     return (a.size - b.size) * sortDir;
        if (sortBy === 'modified') return (new Date(a.modified) - new Date(b.modified)) * sortDir;
        return 0;
      });
      setFiles(f); setCurPath(p);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [sortBy, sortDir]);

  useEffect(() => { load(curPath); }, []);

  const navigate = (file) => { if (file.type === 'directory') load(file.path); };

  const goUp = () => {
    const parts = curPath.split('/').filter(Boolean); parts.pop();
    load('/' + parts.join('/') || '/');
  };

  const breadcrumbs = () => {
    const parts = curPath.split('/').filter(Boolean);
    return [{ label: '🏠 Home', path: '/' },
      ...parts.map((p,i) => ({ label: p, path: '/'+parts.slice(0,i+1).join('/') }))];
  };

  // Multi-select with shift+click
  const handleRowClick = (e, file) => {
    e.stopPropagation();
    if (e.shiftKey && lastClick) {
      const names = files.map(f => f.name);
      const a = names.indexOf(lastClick), b = names.indexOf(file.name);
      const range = names.slice(Math.min(a,b), Math.max(a,b)+1);
      setSelected(new Set(range));
    } else if (e.ctrlKey || e.metaKey) {
      const ns = new Set(selected);
      ns.has(file.name) ? ns.delete(file.name) : ns.add(file.name);
      setSelected(ns);
    } else {
      setSelected(new Set([file.name]));
    }
    setLastClick(file.name);
  };

  const handleRowDblClick = (file) => {
    if (file.type === 'directory') { navigate(file); return; }
    openFile(file);
  };

  const openFile = async (file) => {
    const ext = file.extension?.toLowerCase();
    if (ext === 'cld') {
      try {
        const { package: manifest } = await api.inspectCld(file.path);
        setPreview({ file, type: 'cld', manifest });
      } catch (e) {
        setError(`Cannot inspect ${file.name}: ${e.message}`);
      }
      return;
    }
    if (ext === 'oxe') {
      try {
        const { content } = await api.readFile(file.path);
        const program = JSON.parse(content);
        if (program.type !== 'oxide-executable' || !program.appId) throw new Error('Invalid Oxide executable');
        openApp(program.appId, program.props || {}, { multiInstance: true, title: program.name || file.name, icon: program.icon || '💠' });
      } catch (e) {
        setError(`Cannot launch ${file.name}: ${e.message}`);
      }
      return;
    }
    if (PREVIEW_EXTS.has(ext)) {
      const url = `/api/files/preview?path=${encodeURIComponent(file.path)}&token=${token}`;
      setPreview({ file, url, type: ext === 'pdf' ? 'pdf' : ext === 'mp4' || ext === 'webm' ? 'video' : 'image' });
      return;
    }
    if (TEXT_EXTS.has(ext) || !file.extension) {
      try {
        const { content } = await api.readFile(file.path);
        setPreview({ file, content, type: 'text' });
      } catch (e) { setError(e.message); }
      return;
    }
    downloadFile(file);
  };

  const downloadFile = (file) => {
    const url = `/api/files/download?path=${encodeURIComponent(file.path)}&token=${token}`;
    const a = document.createElement('a');
    a.href = url; a.download = file.name; a.click();
  };

  const deleteSelected = async () => {
    const targets = files.filter(f => selected.has(f.name));
    if (!targets.length) return;
    const msg = targets.length === 1 ? `Move "${targets[0].name}" to Trash?` : `Move ${targets.length} items to Trash?`;
    if (!confirm(msg)) return;
    for (const f of targets) {
      try { await api.trashFile(f.path); } catch (e) { setError(e.message); }
    }
    load(curPath);
  };

  const createFile = async () => {
    if (!newFileName.trim()) return;
    const sep = curPath.endsWith('/') ? '' : '/';
    try {
      await api.touchFile(curPath + sep + newFileName.trim(), '');
      setNewFileMode(false);
      setNewFileName('');
      load(curPath);
    } catch (e) { setError(e.message); }
  };

  const convertSelectedToCld = async (file) => {
    try {
      const result = await api.convertToCld(file.path);
      setError('');
      setPreview({ file: { name: result.path.split('/').pop(), path: result.path }, type: 'cld', manifest: result.package });
      load('/Applications');
    } catch (e) {
      setError(`Conversion failed: ${e.message}`);
    }
  };

  const startRename = (file) => { setRenaming(file.name); setRenameVal(file.name); };
  const doRename = async (file) => {
    const sep = curPath.endsWith('/') ? '' : '/';
    const newPath = curPath + sep + renameVal;
    try { await api.renameFile(file.path, newPath); setRenaming(null); load(curPath); }
    catch (e) { setError(e.message); }
  };

  const createFolder = async () => {
    if (!newFolderName.trim()) return;
    const sep = curPath.endsWith('/') ? '' : '/';
    try { await api.mkdir(curPath + sep + newFolderName.trim()); setNewFolderMode(false); setNewFolderName(''); load(curPath); }
    catch (e) { setError(e.message); }
  };

  // Drag-and-drop upload
  const handleDrop = async (e) => {
    e.preventDefault(); setDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (!dropped.length) return;
    const fd = new FormData();
    fd.append('uploadPath', curPath);
    dropped.forEach(f => fd.append('files', f));
    try {
      await fetch('/api/files/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      load(curPath);
    } catch (e) { setError('Upload failed: ' + e.message); }
  };

  const sortCol = (col) => {
    if (sortBy === col) setSortDir(d => -d); else { setSortBy(col); setSortDir(1); }
    setTimeout(() => load(curPath), 0);
  };

  const selFile = selected.size === 1 ? files.find(f => f.name === [...selected][0]) : null;

  const ctxItems = (file) => file ? [
    file.type === 'directory'
      ? { label: '📂  Open', action: () => navigate(file) }
      : { label: '👁️  Preview / Open', action: () => openFile(file) },
    file.type === 'file'
      ? { label: '⬇️  Download', action: () => downloadFile(file) }
      : null,
    file.type === 'file' && (TEXT_EXTS.has(file.extension?.toLowerCase()) || !file.extension)
      ? { label: '💻  Open in Code', action: async () => {
          const { content } = await api.readFile(file.path);
          openApp('code', { initialPath: file.path, initialContent: content }, { multiInstance: true, title: `Code - ${file.name}`, icon: '💻' });
        } }
      : null,
    file.type === 'file' && (TEXT_EXTS.has(file.extension?.toLowerCase()) || !file.extension)
      ? { label: '📝  Open in Editor', action: async () => {
          const { content } = await api.readFile(file.path);
          openApp('editor', { initialPath: file.path, initialContent: content }, { multiInstance: true, title: file.name, icon: '📝' });
        } }
      : null,
    file.type === 'file' && CLD_IMPORT_EXTS.has(file.extension?.toLowerCase())
      ? { label: '☁️  Convert to .cld', action: () => convertSelectedToCld(file) }
      : null,
    { label: '✏️  Rename', action: () => startRename(file) },
    { separator: true },
    { label: '🗑️  Move to Trash', danger: true, action: () => { setSelected(new Set([file.name])); deleteSelected(); } },
  ].filter(Boolean) : [
    { label: '📁  New Folder', action: () => setNewFolderMode(true) },
    { label: '📄  New File', action: () => setNewFileMode(true) },
    { label: '📄  Upload Files', action: () => uploadRef.current?.click() },
    { separator: true },
    { label: '↻  Refresh', action: () => load(curPath) },
  ];

  return (
    <div className="files-app"
      onClick={() => { setCtxMenu(null); setSelected(new Set()); }}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {dragging && <div className="files-drop-overlay">Drop files to upload</div>}

      {/* Toolbar */}
      <div className="files-toolbar">
        <button className="icon-btn" onClick={goUp} disabled={curPath === '/'} title="Up">⬆</button>
        <button className="icon-btn" onClick={() => load(curPath)} title="Refresh">↻</button>
        <div className="files-breadcrumbs">
          {breadcrumbs().map((b,i) => (
            <span key={b.path}>
              {i > 0 && <span className="breadcrumb-sep">/</span>}
              <button className="breadcrumb-btn" onClick={() => load(b.path)}>{b.label}</button>
            </span>
          ))}
        </div>
        <div style={{flex:1}}/>
        <input ref={uploadRef} type="file" multiple hidden onChange={async (e) => {
          const fd = new FormData(); fd.append('uploadPath', curPath);
          Array.from(e.target.files).forEach(f => fd.append('files', f));
          await fetch('/api/files/upload', { method:'POST', headers:{ Authorization:`Bearer ${token}` }, body: fd });
          load(curPath); e.target.value = '';
        }} />
        <button className="icon-btn" title="Upload" onClick={() => uploadRef.current?.click()}>⬆️</button>
        <button className="icon-btn" title="New Folder" onClick={() => setNewFolderMode(true)}>📁</button>
        <button className="icon-btn" title="New File" onClick={() => setNewFileMode(true)}>📄</button>
        <button className="icon-btn" title="Applications" onClick={() => load('/Applications')}>☁️</button>
        <button className="icon-btn" title="Trash" onClick={() => load('/.Trash/files')}>🗑️</button>
        {selected.size > 0 && <button className="icon-btn danger-btn" title="Delete selected" onClick={deleteSelected}>🗑️</button>}
        {selFile?.type === 'file' && CLD_IMPORT_EXTS.has(selFile.extension?.toLowerCase()) && <button className="icon-btn" title="Convert to .cld" onClick={() => convertSelectedToCld(selFile)}>☁️</button>}
        {selFile?.type === 'file' && <button className="icon-btn" title="Download" onClick={() => downloadFile(selFile)}>⬇️</button>}
        <button className="icon-btn" title="Toggle view" onClick={() => setViewMode(v => v==='list'?'grid':'list')}>
          {viewMode==='list'?'⊞':'☰'}
        </button>
      </div>

      {error && <div className="files-error">{error} <button onClick={() => setError('')}>✕</button></div>}

      {newFolderMode && (
        <div className="files-newdir">
          <input autoFocus value={newFolderName} onChange={e => setNewFolderName(e.target.value)}
            placeholder="New folder name"
            onKeyDown={e => { if (e.key==='Enter') createFolder(); if (e.key==='Escape') setNewFolderMode(false); }} />
          <button className="btn btn-primary btn-sm" onClick={createFolder}>Create</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setNewFolderMode(false)}>Cancel</button>
        </div>
      )}

      {newFileMode && (
        <div className="files-newdir">
          <input autoFocus value={newFileName} onChange={e => setNewFileName(e.target.value)}
            placeholder="New file name"
            onKeyDown={e => { if (e.key==='Enter') createFile(); if (e.key==='Escape') setNewFileMode(false); }} />
          <button className="btn btn-primary btn-sm" onClick={createFile}>Create</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setNewFileMode(false)}>Cancel</button>
        </div>
      )}

      <div className={`files-body ${viewMode}`} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setCtxMenu({ x:e.clientX, y:e.clientY, file:null }); }}>
        {loading ? <div className="files-loading"><div className="files-spinner"/>Loading…</div>
        : files.length === 0 ? <div className="files-empty">📂 Empty folder — drop files here to upload</div>
        : viewMode === 'list' ? (
          <table className="files-table">
            <thead>
              <tr>
                <th onClick={() => sortCol('name')} className="sortable">Name {sortBy==='name'&&(sortDir>0?'↑':'↓')}</th>
                <th onClick={() => sortCol('size')} className="sortable">Size {sortBy==='size'&&(sortDir>0?'↑':'↓')}</th>
                <th onClick={() => sortCol('modified')} className="sortable">Modified {sortBy==='modified'&&(sortDir>0?'↑':'↓')}</th>
                <th style={{width:80}}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map(file => (
                <tr key={file.name}
                  className={selected.has(file.name) ? 'selected' : ''}
                  onClick={e => handleRowClick(e, file)}
                  onDoubleClick={() => handleRowDblClick(file)}
                  onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setSelected(new Set([file.name])); setCtxMenu({ x:e.clientX, y:e.clientY, file }); }}
                >
                  <td className="file-name-cell">
                    <span className="file-icon">{getIcon(file)}</span>
                    {renaming === file.name ? (
                      <input autoFocus className="rename-input" value={renameVal}
                        onChange={e => setRenameVal(e.target.value)}
                        onKeyDown={e => { if(e.key==='Enter') doRename(file); if(e.key==='Escape') setRenaming(null); }}
                        onBlur={() => setRenaming(null)} onClick={e => e.stopPropagation()} />
                    ) : <span className="file-name">{file.name}</span>}
                  </td>
                  <td className="file-size">{fmtSize(file.size)}</td>
                  <td className="file-date">{fmtDate(file.modified)}</td>
                  <td className="file-actions" onClick={e => e.stopPropagation()}>
                    {file.type === 'file' && (
                      <button className="icon-btn sm" title="Download" onClick={() => downloadFile(file)}>⬇️</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="files-grid">
            {files.map(file => (
              <div key={file.name}
                className={`file-tile ${selected.has(file.name)?'selected':''}`}
                onClick={e => handleRowClick(e, file)}
                onDoubleClick={() => handleRowDblClick(file)}
                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setSelected(new Set([file.name])); setCtxMenu({ x:e.clientX, y:e.clientY, file }); }}
              >
                <div className="file-tile-icon">{getIcon(file)}</div>
                <div className="file-tile-name">{file.name}</div>
                {file.type === 'file' && (
                  <button className="file-tile-dl" title="Download" onClick={e => { e.stopPropagation(); downloadFile(file); }}>⬇️</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="files-statusbar">
        <span>{files.length} item{files.length!==1?'s':''}</span>
        {selected.size > 0 && <span> • {selected.size} selected</span>}
        {selFile && <span style={{marginLeft:'auto', color:'var(--text-muted)'}}>{fmtSize(selFile.size)}</span>}
      </div>

      {/* Context menu */}
      {ctxMenu && (
        <div className="files-ctx-menu fade-in" style={{ left:ctxMenu.x, top:ctxMenu.y }} onClick={e => e.stopPropagation()}>
          {ctxItems(ctxMenu.file).map((item,i) =>
            item.separator
              ? <div key={i} className="ctx-sep"/>
              : <button key={i} className={item.danger?'danger':''} onClick={() => { item.action(); setCtxMenu(null); }}>{item.label}</button>
          )}
        </div>
      )}

      {/* Preview panel */}
      {preview && (
        <div className="files-preview-overlay" onClick={() => setPreview(null)}>
          <div className="files-preview-box" onClick={e => e.stopPropagation()}>
            <div className="preview-header">
              <span>{preview.file.name}</span>
              <div style={{display:'flex',gap:8}}>
                {preview.file.type==='file' && (
                  <button className="btn btn-primary btn-sm" onClick={() => downloadFile(preview.file)}>⬇️ Download</button>
                )}
                {preview.type==='text' && (
                  <button className="btn btn-ghost btn-sm" onClick={() => openApp('code', { initialPath: preview.file.path, initialContent: preview.content }, { multiInstance: true, title: `Code - ${preview.file.name}`, icon: '💻' })}>💻 Code</button>
                )}
                <button className="icon-btn" onClick={() => setPreview(null)}>✕</button>
              </div>
            </div>
            <div className="preview-body">
              {preview.type==='image' && <img src={preview.url} alt={preview.file.name} style={{maxWidth:'100%',maxHeight:'100%',objectFit:'contain'}}/>}
              {preview.type==='video' && <video src={preview.url} controls style={{maxWidth:'100%'}}/>}
              {preview.type==='pdf'   && <iframe src={preview.url} style={{width:'100%',height:'100%',border:'none'}}/>}
              {preview.type==='text'  && <pre className="preview-text">{preview.content}</pre>}
              {preview.type==='cld'  && (
                <div className="cld-preview">
                  <div className="cld-preview-icon">{preview.manifest.icon || '☁️'}</div>
                  <h3>{preview.manifest.name}</h3>
                  <p>{preview.manifest.install?.notes || 'CloudOS package descriptor'}</p>
                  <dl>
                    <dt>Provider</dt><dd>{preview.manifest.installProvider}</dd>
                    <dt>Source</dt><dd>{preview.manifest.source?.originalName}</dd>
                    <dt>SHA-256</dt><dd>{preview.manifest.source?.sha256}</dd>
                    <dt>Display</dt><dd>{preview.manifest.display?.requiresGui ? 'GUI app' : 'File/app descriptor'}</dd>
                  </dl>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
