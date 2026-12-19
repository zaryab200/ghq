import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, setUnauthorizedHandler } from '../lib/api';
import { reconnectSocket, getSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    reconnectSocket();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api.get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, [logout]);

  // Server-pushed account changes
  useEffect(() => {
    if (!user) return undefined;
    const s = getSocket();
    const onSuspended = () => logout();
    const onOperatorStatus = () => api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => {});
    s.on('account:suspended', onSuspended);
    s.on('operator:status', onOperatorStatus);
    return () => { s.off('account:suspended', onSuspended); s.off('operator:status', onOperatorStatus); };
  }, [user, logout]);

  const handleAuth = useCallback((data) => {
    tokenStore.set(data.token);
    setUser(data.user);
    reconnectSocket();
    return data.user;
  }, []);

  const login = useCallback(async (email, password) => handleAuth((await api.post('/auth/login', { email, password })).data), [handleAuth]);
  const register = useCallback(async (payload) => handleAuth((await api.post('/auth/register', payload)).data), [handleAuth]);
  const refresh = useCallback(async () => { const r = await api.get('/auth/me'); setUser(r.data.user); return r.data.user; }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, refresh, setUser }), [user, loading, login, register, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

// eslint-disable-next-line react-refresh/only-export-components
export const dashboardPath = (user) =>
  !user ? '/login' : user.role === 'admin' ? '/admin' : user.role === 'operator' ? '/operator' : '/driver';
