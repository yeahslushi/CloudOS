import React, { useState } from 'react';
import { api } from '../utils/api';
import './FirstRunWizard.css';

export default function FirstRunWizard({ user, onDone }) {
  const [theme, setTheme] = useState(user?.preferences?.theme || 'dark');
  const [wallpaper, setWallpaper] = useState(user?.preferences?.wallpaper || 'default');
  const [resolution, setResolution] = useState(user?.preferences?.displayResolution || '1366x768');
  const [browserHome, setBrowserHome] = useState('https://www.google.com');
  const finish = async () => {
    await api.updateOsSettings({ displayResolution: resolution, firstRunComplete: true });
    await api.updatePreferences({ theme, wallpaper, firstRunComplete: true });
    localStorage.setItem('cloudos_wallpaper', wallpaper);
    localStorage.setItem('cloudos_browser_homepage', browserHome);
    onDone?.();
  };
  return (
    <div className="first-run">
      <div className="first-run-panel">
        <h1>Welcome to OxideOS</h1>
        <p>Set up your desktop before we drop you in.</p>
        <label>Theme</label><select value={theme} onChange={e => setTheme(e.target.value)}><option>dark</option><option>light</option></select>
        <label>Wallpaper</label><select value={wallpaper} onChange={e => setWallpaper(e.target.value)}><option>default</option><option>hypr</option><option>aurora</option><option>ocean</option><option>forest</option></select>
        <label>Display size</label><select value={resolution} onChange={e => setResolution(e.target.value)}><option>1366x768</option><option>1600x900</option><option>1920x1080</option></select>
        <label>Browser homepage</label><input value={browserHome} onChange={e => setBrowserHome(e.target.value)} />
        <button className="btn btn-primary" onClick={finish}>Start CloudOS</button>
      </div>
    </div>
  );
}
