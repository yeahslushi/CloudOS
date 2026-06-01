import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../utils/api';
import { useWM } from '../components/WindowManager';
import './CodeApp.css';

const LANG_MAP = {
  js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', html: 'html', css: 'css', json: 'json', md: 'markdown',
  sh: 'shell', bash: 'shell', txt: 'plaintext', yaml: 'yaml', yml: 'yaml',
  xml: 'xml', sql: 'sql', rs: 'rust', go: 'go', java: 'java', c: 'c', cpp: 'cpp',
  Dockerfile: 'dockerfile',
};

const joinPath = (base, name) => {
  const cleanBase = base === '/' ? '' : base;
  return `${cleanBase}/${name}`.replace(/\/+/g, '/');
};

const getLanguage = (path) => {
  const name = path?.split('/').pop() || '';
  if (LANG_MAP[name]) return LANG_MAP[name];
  const ext = name.split('.').pop()?.toLowerCase();
  return LANG_MAP[ext] || 'plaintext';
};

const defaultContent = `# OxideOS Workspace

Open a file from the explorer or create something new.

This is a lightweight VS Code-style layer for the browser OS:
- Monaco editing
- File explorer
- Problems and output panels
- Quick save with Ctrl+S
`;

export default function CodeApp({ initialPath, initialContent }) {
  const { openApp } = useWM();
  const [cwd, setCwd] = useState('/');
  const [files, setFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [activePath, setActivePath] = useState(initialPath || '/README.md');
  const [content, setContent] = useState(initialContent || defaultContent);
  const [savedContent, setSavedContent] = useState(initialContent || defaultContent);
  const [status, setStatus] = useState('Workspace ready');
  const [panel, setPanel] = useState('output');
  const [search, setSearch] = useState('');
  const [Editor, setEditor] = useState(null);
  const editorRef = useRef(null);

  const dirty = content !== savedContent;
  const language = getLanguage(activePath);

  const loadFiles = async (path = cwd) => {
    setLoadingFiles(true);
    try {
      const res = await api.listFiles(path);
      setFiles(res.files || []);
      setCwd(path);
      setStatus(`Loaded ${path}`);
    } catch (e) {
      setStatus(`Explorer error: ${e.message}`);
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    import('@monaco-editor/react')
      .then(mod => setEditor(() => mod.default))
      .catch(() => setEditor(null));
    loadFiles('/');
  }, []);

  const openFile = async (file) => {
    const path = joinPath(cwd, file.name);
    if (file.type === 'directory') {
      await loadFiles(path);
      return;
    }
    if (dirty && !confirm('Discard unsaved changes?')) return;
    try {
      const res = await api.readFile(path);
      setActivePath(path);
      setContent(res.content || '');
      setSavedContent(res.content || '');
      setStatus(`Opened ${path}`);
    } catch (e) {
      setStatus(`Open failed: ${e.message}`);
    }
  };

  const save = async () => {
    const path = activePath || prompt('Save as:', joinPath(cwd, 'untitled.txt'));
    if (!path) return;
    try {
      await api.writeFile(path, content);
      setActivePath(path);
      setSavedContent(content);
      setStatus(`Saved ${path}`);
      await loadFiles(cwd);
    } catch (e) {
      setStatus(`Save failed: ${e.message}`);
    }
  };

  const newFile = () => {
    if (dirty && !confirm('Discard unsaved changes?')) return;
    const path = prompt('New file path:', joinPath(cwd, 'untitled.txt'));
    if (!path) return;
    setActivePath(path);
    setContent('');
    setSavedContent('');
    setStatus(`New file ${path}`);
  };

  const createFolder = async () => {
    const path = prompt('New folder path:', joinPath(cwd, 'new-folder'));
    if (!path) return;
    try {
      await api.mkdir(path);
      setStatus(`Created ${path}`);
      await loadFiles(cwd);
    } catch (e) {
      setStatus(`Folder failed: ${e.message}`);
    }
  };

  const parentPath = useMemo(() => {
    if (cwd === '/') return '/';
    const parts = cwd.split('/').filter(Boolean);
    parts.pop();
    return `/${parts.join('/')}`.replace(/\/$/, '') || '/';
  }, [cwd]);

  const problems = useMemo(() => {
    const rows = [];
    if (dirty) rows.push({ level: 'warn', text: 'Unsaved changes in active editor' });
    if (language === 'json') {
      try { JSON.parse(content || '{}'); }
      catch (e) { rows.push({ level: 'error', text: e.message }); }
    }
    if (!rows.length) rows.push({ level: 'ok', text: 'No problems detected' });
    return rows;
  }, [content, dirty, language]);

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
  };

  return (
    <div className="code-app" onKeyDown={handleKeyDown}>
      <aside className="code-rail">
        <button className="active" title="Explorer">📄</button>
        <button title="Search">🔎</button>
        <button title="Source Control">⑂</button>
        <button title="Run">▶</button>
        <button title="Extensions">▦</button>
      </aside>

      <section className="code-sidebar">
        <div className="code-sidebar-title">
          <span>Explorer</span>
          <button onClick={() => loadFiles(cwd)} title="Refresh">↻</button>
        </div>
        <div className="code-actions">
          <button onClick={newFile}>New File</button>
          <button onClick={createFolder}>New Folder</button>
        </div>
        <button className="code-path" onClick={() => loadFiles(parentPath)}>../ {cwd}</button>
        <div className="code-tree">
          {loadingFiles && <div className="code-muted">Loading files...</div>}
          {!loadingFiles && files.filter(file => !search || file.name.toLowerCase().includes(search.toLowerCase())).map(file => (
            <button
              key={`${file.name}-${file.type}`}
              className={`code-file ${joinPath(cwd, file.name) === activePath ? 'active' : ''}`}
              onClick={() => openFile(file)}
            >
              <span>{file.type === 'directory' ? '📁' : '📄'}</span>
              <span>{file.name}</span>
            </button>
          ))}
          {!loadingFiles && files.length === 0 && <div className="code-muted">Empty folder</div>}
        </div>
      </section>

      <main className="code-main">
        <div className="code-tabs">
          <div className={`code-tab ${dirty ? 'dirty' : ''}`}>
            <span>{activePath?.split('/').pop() || 'Untitled'}</span>
            {dirty && <b>●</b>}
          </div>
          <button onClick={save}>Save</button>
        </div>

        <div className="code-commandbar">
          <span>⌘</span>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search files in current folder..." />
          <button onClick={() => openApp('terminal', {}, { multiInstance: true, title: `Terminal - ${cwd}`, icon: '🖥️' })}>Terminal</button>
          <button onClick={() => openApp('files', { initialPath: cwd })}>Files</button>
        </div>

        <div className="code-editor">
          {Editor ? (
            <Editor
              height="100%"
              language={language}
              value={content}
              onChange={value => setContent(value || '')}
              onMount={editor => { editorRef.current = editor; }}
              theme="vs-dark"
              options={{
                automaticLayout: true,
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                fontSize: 13,
                minimap: { enabled: true },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
                wordWrap: 'on',
                tabSize: 2,
              }}
            />
          ) : (
            <textarea className="code-textarea" value={content} onChange={e => setContent(e.target.value)} />
          )}
        </div>

        <div className="code-panel">
          <div className="code-panel-tabs">
            {['output', 'problems', 'terminal'].map(name => (
              <button key={name} className={panel === name ? 'active' : ''} onClick={() => setPanel(name)}>{name}</button>
            ))}
          </div>
          {panel === 'output' && <pre>{status}</pre>}
          {panel === 'problems' && (
            <div className="code-problems">
              {problems.map((p, i) => <div key={i} className={p.level}>{p.text}</div>)}
            </div>
          )}
          {panel === 'terminal' && <pre>Use the Terminal button above for a full xterm session. Current workspace: {cwd}</pre>}
        </div>

        <div className="code-status">
          <span>{language}</span>
          <span>{activePath}</span>
          <span>{dirty ? 'Unsaved' : 'Saved'}</span>
        </div>
      </main>
    </div>
  );
}
