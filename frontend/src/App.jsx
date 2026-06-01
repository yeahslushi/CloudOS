import React, { useState, useEffect, createContext, useContext } from 'react';
import { api } from './utils/api';
import { disconnectAll } from './utils/socket';
import AuthScreen from './components/AuthScreen';
import Desktop from './components/Desktop';
import AutoFixCenter, { AutoFixBoundary } from './components/AutoFixCenter';
import BootScreen from './components/desktop/BootScreen';
import FirstRunWizard from './components/FirstRunWizard';

export const AppContext = createContext(null);

export const useApp = () => useContext(AppContext);

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const token = localStorage.getItem('cloudos_token');
    if (token) {
      api.me()
        .then(({ user }) => {
          setUser(user);
          setTheme(user.preferences?.theme || 'dark');
        })
        .catch(() => {
          api.logout();
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const login = (userData) => {
    setUser(userData);
    setTheme(userData.preferences?.theme || 'dark');
  };

  const logout = () => {
    api.logout();
    disconnectAll();
    setUser(null);
  };

  const updateTheme = async (newTheme) => {
    setTheme(newTheme);
    try { await api.updatePreferences({ theme: newTheme }); } catch (_) {}
  };

  if (loading) {
    return <BootScreen />;
  }

  return (
    <AppContext.Provider value={{ user, setUser, login, logout, theme, updateTheme }}>
      <AutoFixBoundary>
        {user ? <Desktop /> : <AuthScreen onLogin={login} />}
      </AutoFixBoundary>
      {user && !user.preferences?.firstRunComplete && <FirstRunWizard user={user} onDone={() => setUser(u => ({ ...u, preferences: { ...u.preferences, firstRunComplete: true } }))} />}
      {user && <AutoFixCenter />}
    </AppContext.Provider>
  );
}
