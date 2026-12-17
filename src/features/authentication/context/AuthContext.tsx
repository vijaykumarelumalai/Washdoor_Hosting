import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  bootstrapAuthToken,
  clearAuthSession,
  fetchAuthorizedUserStores,
  fetchCurrentUser,
  login as loginApi,
  logout as logoutApi,
  refreshSession,
} from '../services/authService';
import { setApiRefreshHandler, setApiUnauthorizedHandler } from '@/services/api/apiClient';
import type { AuthCredentials, AuthUser } from '@/types/auth.ts';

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
const OBSOLETE_SESSION_KEYS = [
  'washdoor_dev_local_session',
  'washdoor_dev_preview',
  'washdoor_demo_preview',
];

function clearLegacySession(): void {
  try {
    for (const key of OBSOLETE_SESSION_KEYS) {
      localStorage.removeItem(key);
    }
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

  const hydrateStoreAccess = useCallback(async (authenticatedUser: AuthUser | null): Promise<AuthUser | null> => {
    if (!authenticatedUser?.id) return authenticatedUser;
    try {
      const { authorizedStoreIds, authorizedStores } = await fetchAuthorizedUserStores(authenticatedUser.id);
      const enriched: AuthUser = {
        ...authenticatedUser,
        authorizedStoreIds,
        authorizedStores,
      };
      if (userRef.current && String(userRef.current.id) === String(authenticatedUser.id)) {
        applyUser(enriched);
      }
      return enriched;
    } catch {
      return authenticatedUser;
    }
  }, [applyUser]);

  useEffect(() => {
    clearLegacySession();

    setApiRefreshHandler(async () => {
      const { user: refreshedUser } = await refreshSession();
      applyUser(refreshedUser);
      void hydrateStoreAccess(refreshedUser);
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
          if (mounted) {
            applyUser(current);
            void hydrateStoreAccess(current);
          }
        } else {
          try {
            const { user: refreshed } = await refreshSession();
            if (mounted) {
              applyUser(refreshed);
              void hydrateStoreAccess(refreshed);
            }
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
  }, [applyUser, hydrateStoreAccess]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    login: async (credentials) => {
      clearLegacySession();
      const { user: loggedIn } = await loginApi(credentials);
      applyUser(loggedIn);
      const enriched = await hydrateStoreAccess(loggedIn);
      return (enriched ?? loggedIn) as AuthUser;
    },
    logout: async () => {
      try {
        await logoutApi();
      } finally {
        clearAuthSession();
        clearLegacySession();
        applyUser(null);
      }
    },
    hasRole: (role) => Boolean(user?.roles?.includes(role)),
  }), [user, loading, applyUser, hydrateStoreAccess]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
