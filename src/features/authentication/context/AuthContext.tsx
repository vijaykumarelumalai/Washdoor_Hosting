import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { bootstrapAuthToken, clearAuthSession, fetchCurrentUser, login as loginApi, logout as logoutApi, refreshSession } from '../services/authService';
import { setApiRefreshHandler, setApiUnauthorizedHandler } from '@/services/api/apiClient';
import type { AuthCredentials, AuthUser } from '@/types/auth.ts';
import { DEV_PREVIEW_USER, isDevLoginPreviewActive } from '../devPreview';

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
const LEGACY_SESSION_KEY = 'washdoor_dev_local_session';

function clearLegacySession(): void {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    return;
  }
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const userRef = useRef<AuthUser | null>(user);

  const applyUser = useCallback((nextUser: AuthUser | null) => {
    userRef.current = nextUser;
    setUser(nextUser);
  }, []);

  useEffect(() => {
    clearLegacySession();

    /* TEMPORARY DEV-ONLY PREVIEW: Avoid hitting /auth/me or /auth/refresh-token
     * when isolated development preview is active. Production builds always skip
     * this block and run the full JWT/CSRF session bootstrap below.
     * To restore normal login behavior in dev, set TEMP_DEV_PREVIEW_ENABLED = false in ../devPreview.ts. */
    if (isDevLoginPreviewActive()) {
      applyUser(DEV_PREVIEW_USER);
      setLoading(false);
      return undefined;
    }

    setApiRefreshHandler(async () => {
      const { user: refreshedUser } = await refreshSession();
      applyUser(refreshedUser);
      return true;
    });
    setApiUnauthorizedHandler(() => {
      clearAuthSession();
      clearLegacySession();
      applyUser(null);
    });

    let mounted = true;
    (async () => {
      try {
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
      clearLegacySession();
      const { user: loggedIn } = await loginApi(credentials);
      applyUser(loggedIn);
      return loggedIn as AuthUser;
    },
    logout: async () => {
      if (isDevLoginPreviewActive()) {
        clearAuthSession();
        clearLegacySession();
        return;
      }
      try {
        await logoutApi();
      } finally {
        clearAuthSession();
        clearLegacySession();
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
