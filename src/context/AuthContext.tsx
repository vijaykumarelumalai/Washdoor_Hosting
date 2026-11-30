import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { isDevLocalLoginEnabled } from '../config/devAuth.ts';
import { bootstrapAuthToken, clearAuthSession, fetchCurrentUser, getStoredAuthUser, login as loginApi, logout as logoutApi, refreshSession } from '../services/authService';
import { clearDevLocalSession, isDevLocalUser, isStoredDevLocalSession, loginDevLocal, restoreDevLocalSession } from '../services/devLocalAuthService';
import { setApiRefreshHandler, setApiUnauthorizedHandler } from '../services/apiClient';
import type { AuthCredentials, AuthUser } from '../types/auth.ts';

interface AuthProviderProps {
  children: ReactNode;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (credentials: AuthCredentials) => Promise<AuthUser>;
  logout: () => Promise<void>;
  hasRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredAuthUser() ?? (isDevLocalLoginEnabled() ? restoreDevLocalSession() : null));
  const [loading, setLoading] = useState(true);
  const userRef = useRef<AuthUser | null>(user);

  const applyUser = useCallback((nextUser: AuthUser | null) => {
    userRef.current = nextUser;
    setUser(nextUser);
  }, []);

  useEffect(() => {
    bootstrapAuthToken();
    setApiRefreshHandler(async () => {
      if (isDevLocalUser(userRef.current)) return false;
      const { user: refreshedUser } = await refreshSession();
      applyUser(refreshedUser);
      return true;
    });
    setApiUnauthorizedHandler(() => {
      if (isDevLocalUser(userRef.current)) return;
      clearAuthSession();
      clearDevLocalSession();
      applyUser(null);
    });

    let mounted = true;
    (async () => {
      try {
        const devUser = isDevLocalLoginEnabled() ? restoreDevLocalSession() : null;
        if (devUser) {
          if (mounted) applyUser(devUser);
          return;
        }

        const token = bootstrapAuthToken();
        if (token) {
          const { user: current } = await fetchCurrentUser();
          if (mounted) applyUser(current);
        } else {
          try {
            const { user: refreshed } = await refreshSession();
            if (mounted) applyUser(refreshed);
          } catch {
            if (mounted) applyUser(null);
          }
        }
      } catch {
        if (mounted) applyUser(null);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [applyUser]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    login: async (credentials) => {
      const devUser = isDevLocalLoginEnabled() ? loginDevLocal(credentials) : null;
      if (devUser) {
        applyUser(devUser);
        return devUser;
      }

      const { user: loggedIn } = await loginApi(credentials);
      clearDevLocalSession();
      applyUser(loggedIn);
      return loggedIn as AuthUser;
    },
    logout: async () => {
      if (isDevLocalLoginEnabled() && (isDevLocalUser(userRef.current) || isStoredDevLocalSession())) {
        clearDevLocalSession();
        applyUser(null);
        return;
      }

      try {
        await logoutApi();
      } finally {
        clearDevLocalSession();
        applyUser(null);
      }
    },
    hasRole: (role) => Boolean(user?.roles?.includes(role)),
  }), [user, loading, applyUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
