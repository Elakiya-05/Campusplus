import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isSessionEndedError, setAccessToken, setOnSessionExpired } from '../api/axios';
import { authService } from '../services/auth.service';
import { extractErrorMessage } from '../utils/errors';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setToken(null);
    setUser(null);
  }, []);

  // Set when the session could not be checked for a temporary reason (429, 5xx,
  // network). The user is not treated as logged out; protected pages offer a retry.
  const [sessionError, setSessionError] = useState(null);
  const mountedRef = useRef(true);

  const restoreSession = useCallback(async () => {
    setLoading(true);
    setSessionError(null);
    try {
      const data = await authService.refresh();
      if (!mountedRef.current) return;
      setAccessToken(data.accessToken);
      setToken(data.accessToken);
      setUser(data.user);
    } catch (err) {
      if (!mountedRef.current) return;
      clearSession();
      if (!isSessionEndedError(err)) {
        setSessionError(extractErrorMessage(err, 'Unable to verify your session right now.'));
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    mountedRef.current = true;
    setOnSessionExpired(clearSession);
    restoreSession();
    return () => {
      mountedRef.current = false;
    };
  }, [clearSession, restoreSession]);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    setSessionError(null);
    setAccessToken(data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    setSessionError(null);
    setAccessToken(data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const updatedUser = await authService.getMe();
    setUser(updatedUser);
    return updatedUser;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken: token,
        loading,
        isAuthenticated: Boolean(user && token),
        sessionError,
        retrySession: restoreSession,
        login,
        register,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
