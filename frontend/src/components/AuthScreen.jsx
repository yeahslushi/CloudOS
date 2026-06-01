import React, { useState } from 'react';
import { api } from '../utils/api';
import './AuthScreen.css';

export default function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      let data;
      if (mode === 'login') {
        data = await api.login(form.username, form.password);
      } else {
        if (!form.email) { setError('Email is required'); setLoading(false); return; }
        data = await api.register(form.username, form.email, form.password);
      }
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-bg">
        {[...Array(20)].map((_, i) => (
          <div key={i} className="auth-star" style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 3}s`,
            width: `${1 + Math.random() * 2}px`,
            height: `${1 + Math.random() * 2}px`,
          }} />
        ))}
      </div>
      <div className="auth-card fade-in">
        <div className="auth-logo">
          <span className="auth-logo-icon">☁️</span>
          <h1>CloudOS</h1>
          <p>Your personal cloud computer</p>
        </div>
        <div className="auth-tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>Sign In</button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); }}>Create Account</button>
        </div>
        <form onSubmit={submit}>
          <div className="auth-field">
            <label>Username {mode === 'login' ? 'or Email' : ''}</label>
            <input value={form.username} onChange={set('username')} placeholder={mode === 'login' ? 'username or email' : 'username'} required autoFocus />
          </div>
          {mode === 'register' && (
            <div className="auth-field">
              <label>Email</label>
              <input type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" required />
            </div>
          )}
          <div className="auth-field">
            <label>Password</label>
            <input type="password" value={form.password} onChange={set('password')} placeholder="••••••••" required minLength={6} />
          </div>
          {error && <div className="auth-error">{error}</div>}
          <button type="submit" className="auth-submit btn btn-primary" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
        <div className="auth-footer">
          {mode === 'login'
            ? <><span>No account?</span> <button className="link-btn" onClick={() => setMode('register')}>Register</button></>
            : <><span>Already have an account?</span> <button className="link-btn" onClick={() => setMode('login')}>Sign in</button></>}
        </div>
      </div>
    </div>
  );
}
