import React, { useState, useRef, useCallback } from 'react';
import { api } from '../utils/api';
import './EditorApp.css';

const LANG_MAP = {
  js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', html: 'html', css: 'css', json: 'json', md: 'markdown',
  sh: 'shell', bash: 'shell', txt: 'plaintext', yaml: 'yaml', yml: 'yaml',
  xml: 'xml', sql: 'sql', rs: 'rust', go: 'go', java: 'java', c: 'c', cpp: 'cpp',
};

const getLang = (filename) => {
  const ext = filename?.split('.').pop()?.toLowerCase();
  return LANG_MAP[ext] || 'plaintext';
};

export default function EditorApp({ initialPath, initialContent }) {
  const [filePath, setFilePath] = useState(initialPath || null);
  const [content, setContent] = useState(initialContent || '// Welcome to CloudOS Editor\n// Open a file or start typing\n');
  const [saved, setSaved] = useState(true);
  const [status, setStatus] = useState('');
  const [showOpen, setShowOpen] = useState(false);
  const [openPath, setOpenPath] = useState('');
  const [monacoLoaded, setMonacoLoaded] = useState(false);
  const editorRef = useRef(null);

  const handleEditorMount = (editor) => {
    editorRef.current = editor;
    setMonacoLoaded(true);
  };

  const handleChange = (val) => {
    setContent(val);
    setSaved(false);
  };

  const save = useCallback(async () => {
    if (!filePath) {
      const p = prompt('Save as (path from home root):', '/untitled.txt');
      if (!p) return;
      setFilePath(p);
    }
    const path = filePath || '/untitled.txt';
    try {
      await api.writeFile(path, content);
      setSaved(true);
      setStatus(`Saved: ${path}`);
      setTimeout(() => setStatus(''), 2000);
    } catch (e) {
      setStatus('Error: ' + e.message);
    }
  }, [filePath, content]);

  const openFile = async () => {
    if (!openPath.trim()) return;
    try {
      const { content: c } = await api.readFile(openPath.trim());
      setContent(c);
      setFilePath(openPath.trim());
      setSaved(true);
      setShowOpen(false);
      setOpenPath('');
    } catch (e) {
      setStatus('Error: ' + e.message);
    }
  };

  const newFile = () => {
    if (!saved && !confirm('Discard unsaved changes?')) return;
    setContent('');
    setFilePath(null);
    setSaved(true);
  };

  // Keyboard shortcut
  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      save();
    }
  };

  const lang = getLang(filePath);

  return (
    <div className="editor-app" onKeyDown={handleKeyDown}>
      {/* Menu bar */}
      <div className="editor-menubar">
        <button className="editor-menu-btn" onClick={newFile}>New</button>
        <button className="editor-menu-btn" onClick={() => setShowOpen(true)}>Open</button>
        <button className="editor-menu-btn" onClick={save}>Save {!saved && '●'}</button>
        <div className="editor-divider" />
        <span className="editor-lang-badge">{lang}</span>
        <div style={{ flex: 1 }} />
        <span className="editor-filepath">{filePath || 'Untitled'}{!saved ? ' ●' : ''}</span>
      </div>

      {/* Open dialog */}
      {showOpen && (
        <div className="editor-open-bar">
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Open file:</span>
          <input
            autoFocus value={openPath}
            onChange={e => setOpenPath(e.target.value)}
            placeholder="/path/to/file.txt"
            onKeyDown={e => { if (e.key === 'Enter') openFile(); if (e.key === 'Escape') setShowOpen(false); }}
          />
          <button className="btn btn-primary btn-sm" onClick={openFile}>Open</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowOpen(false)}>Cancel</button>
        </div>
      )}

      {/* Monaco Editor (lazy loaded) */}
      <div className="editor-body">
        <MonacoWrapper
          value={content}
          language={lang}
          onChange={handleChange}
          onMount={handleEditorMount}
        />
      </div>

      {/* Status bar */}
      <div className="editor-statusbar">
        <span style={{ color: saved ? 'var(--success)' : 'var(--warning)' }}>
          {saved ? '✓ Saved' : '● Unsaved'}
        </span>
        {status && <span style={{ marginLeft: 12, color: 'var(--text-muted)' }}>{status}</span>}
        <div style={{ flex: 1 }} />
        <span className="editor-hint">Ctrl+S to save</span>
      </div>
    </div>
  );
}

// Separate lazy wrapper for Monaco
function MonacoWrapper({ value, language, onChange, onMount }) {
  const [Editor, setEditor] = useState(null);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    import('@monaco-editor/react').then(mod => {
      setEditor(() => mod.default);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="editor-loading">Loading editor…</div>;
  if (!Editor) {
    // Fallback to textarea
    return (
      <textarea
        className="editor-textarea"
        value={value}
        onChange={e => onChange(e.target.value)}
        spellCheck={false}
      />
    );
  }

  return (
    <Editor
      height="100%"
      language={language}
      value={value}
      onChange={onChange}
      onMount={onMount}
      theme="vs-dark"
      options={{
        fontSize: 13,
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        fontLigatures: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        lineNumbers: 'on',
        wordWrap: 'on',
        tabSize: 2,
        automaticLayout: true,
        padding: { top: 8 },
        smoothScrolling: true,
        cursorBlinking: 'smooth',
      }}
    />
  );
}
