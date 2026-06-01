import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './AutoFixCenter.css';

export default function AutoFixCenter() {
  const [issue, setIssue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  useEffect(() => {
    let lastMessage = '';
    let lastAt = 0;

    const inspect = async (message, source = 'client') => {
      const text = String(message || '');
      if (!text || !api.token) return;
      const now = Date.now();
      if (text === lastMessage && now - lastAt < 5000) return;
      lastMessage = text;
      lastAt = now;
      try {
        const { issue: nextIssue } = await api.analyzeBug({ message: text, source });
        setIssue({ ...nextIssue, raw: text, source });
        setResult('');
      } catch {}
    };

    const onError = (event) => inspect(event.message || event.error?.message, 'window-error');
    const onReject = (event) => inspect(event.reason?.message || event.reason, 'promise-rejection');
    const onRuntime = (event) => inspect(event.detail?.message, event.detail?.source || 'runtime');

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    window.addEventListener('cloudos:runtime-error', onRuntime);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onReject);
      window.removeEventListener('cloudos:runtime-error', onRuntime);
    };
  }, []);

  if (!issue) return null;

  const applyFix = async () => {
    setBusy(true);
    try {
      const fix = await api.applyDebugFix(issue.fix);
      if (fix.clientAction === 'clear-browser-route') {
        localStorage.removeItem('cloudos_browser_proxy');
        window.dispatchEvent(new CustomEvent('cloudos:browser-proxy-change', { detail: { proxy: '' } }));
      }
      setResult(fix.message || 'Fix complete');
    } catch (e) {
      setResult(`Fix failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="autofix-panel">
      <div className="autofix-icon">🩺</div>
      <div className="autofix-body">
        <strong>{issue.title}</strong>
        <p>{issue.summary}</p>
        <code>{issue.raw?.slice(0, 160)}</code>
        {result && <span>{result}</span>}
      </div>
      <div className="autofix-actions">
        <button onClick={applyFix} disabled={busy}>{busy ? 'Fixing...' : issue.fixLabel}</button>
        <button onClick={() => setIssue(null)}>Dismiss</button>
      </div>
    </div>
  );
}

export class AutoFixBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error) {
    window.dispatchEvent(new CustomEvent('cloudos:runtime-error', {
      detail: { message: error?.message || String(error), source: 'react-boundary' },
    }));
  }

  render() {
    if (this.state.crashed) {
      return (
        <div className="autofix-crash">
          <strong>OxideOS caught a UI crash.</strong>
          <span>The debug doctor has opened a repair prompt.</span>
          <button onClick={() => this.setState({ crashed: false })}>Try Resume</button>
        </div>
      );
    }
    return this.props.children;
  }
}
