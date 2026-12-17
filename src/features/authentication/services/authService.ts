import { getApiConfigDiagnostics } from '../../../app/config/apiConfig.ts';
import type { AuthCredentials, AuthResponse, AuthorizedStore, AuthUser } from '../../../types/auth.ts';
import { apiClient, setApiAccessToken, getApiAccessToken } from '../../../services/api/apiClient.ts';

const USER_KEY = 'washdoor_auth_user';
const TOKEN_KEY = 'washdoor_auth_access_token';
const OBSOLETE_PREVIEW_KEYS = [
  'washdoor_dev_local_session',
  'washdoor_dev_preview',
  'washdoor_demo_preview',
];

function clearLegacyAuthStorage(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    for (const key of OBSOLETE_PREVIEW_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Browser storage unavailable.
  }
}

interface DecodedJwtMetadata {
  tenantId?: string;
  permissions: string[];
}

function decodeJwtMetadata(token: string | null | undefined): DecodedJwtMetadata {
  if (!token) return { permissions: [] };
  const parts = String(token).split('.');
  if (parts.length < 2 || !parts[1]) return { permissions: [] };
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = typeof atob === 'function'
      ? atob(padded)
      : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(json) as Record<string, unknown>;
    const rawTenant = payload.tenant_id ?? payload.tenantId;
    const rawPerms = payload.permission ?? payload.permissions;
    return {
      tenantId: typeof rawTenant === 'string' && rawTenant.trim() ? rawTenant.trim() : undefined,
      permissions: Array.isArray(rawPerms) ? rawPerms.map((p) => String(p)).filter(Boolean) : [],
    };
  } catch {
    return { permissions: [] };
  }
}

let refreshInFlight: Promise<{
  response: AuthResponse;
  user: AuthUser | null;
}> | null = null;

export function getStoredAuthUser(): AuthUser | null {
  return null;
}

export function storeAuthSession(authResponse: AuthResponse | null | undefined): AuthUser | null {
  clearLegacyAuthStorage();

  const token = authResponse?.token || null;
  setApiAccessToken(token);

  if (!authResponse) return null;

  const jwtMeta = decodeJwtMetadata(token);
  const mergedPermissions = Array.from(
    new Set([
      ...(authResponse.permissions || []),
      ...jwtMeta.permissions,
    ]),
  );

  return {
    id: authResponse.id ?? '',
    username: authResponse.username,
    email: authResponse.email ?? '',
    tenantId: authResponse.tenantId ?? jwtMeta.tenantId,
    roles: authResponse.roles || [],
    permissions: mergedPermissions,
  };
}

export async function fetchAuthorizedUserStores(userId: string | number): Promise<{
  authorizedStoreIds: string[];
  authorizedStores: AuthorizedStore[];
}> {
  if (!userId || !getApiAccessToken()) {
    return { authorizedStoreIds: [], authorizedStores: [] };
  }

  const [accessRows, storesPage] = await Promise.all([
    apiClient
      .get(`/user-store-access/users/${encodeURIComponent(String(userId))}`)
      .catch(() => []),
    apiClient
      .get('/store-settings?pageNumber=1&pageSize=100')
      .catch(() => null),
  ]);

  const accessList = Array.isArray(accessRows)
    ? accessRows as Array<{ storeId?: string }>
    : [];
  const storeItems = storesPage && typeof storesPage === 'object' && 'items' in storesPage
    ? ((storesPage as { items?: Array<{ id?: string; storeKey?: string; shopName?: string; storeBranch?: string; active?: boolean }> }).items ?? [])
    : [];

  const activeStores: AuthorizedStore[] = storeItems
    .filter((s) => Boolean(s.id) && s.active !== false)
    .map((s) => ({
      id: String(s.id),
      name: String(s.storeBranch || s.shopName || s.storeKey || s.id),
      code: s.storeKey,
    }));

  const grantedIds = accessList
    .map((entry) => entry.storeId)
    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);

  if (grantedIds.length > 0) {
    const grantedSet = new Set(grantedIds);
    return {
      authorizedStoreIds: grantedIds,
      authorizedStores: activeStores.filter((store) => grantedSet.has(store.id)),
    };
  }

  return {
    authorizedStoreIds: activeStores.map((store) => store.id),
    authorizedStores: activeStores,
  };
}

export function clearAuthSession(): void {
  clearLegacyAuthStorage();
  setApiAccessToken(null);
}

export function getStoredAccessToken(): string | null {
  return getApiAccessToken();
}

export async function login(credentials: AuthCredentials): Promise<{ response: AuthResponse; user: AuthUser | null }> {
  const payload = {
    email: String(credentials.email || '').trim(),
    password: String(credentials.password || ''),
  };
  const response = await apiClient.post('/auth/login', payload, { auth: false }) as AuthResponse;
  const user = storeAuthSession(response);
  return { response, user };
}

export function refreshSession(): Promise<{
  response: AuthResponse;
  user: AuthUser | null;
}> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const response = await apiClient.post(
        '/auth/refresh-token',
        {},
        { auth: false }
      ) as AuthResponse;

      if (!response?.token) {
        throw new Error('Access token missing from refresh response.');
      }

      const user = storeAuthSession(response);
      return { response, user };
    } catch (error) {
      const status = (error as { status?: number })?.status;

      if (status === 401) {
        clearAuthSession();
      }

      throw error;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export async function logout(): Promise<void> {
  try {
    await apiClient.post('/auth/logout', {}, { auth: false });
  } finally {
    clearAuthSession();
  }
}

export async function fetchCurrentUser(): Promise<{ response: AuthResponse; user: AuthUser | null }> {
  const response = await apiClient.get('/auth/me') as AuthResponse;
  const user = storeAuthSession({ ...response, token: getStoredAccessToken() });
  return { response, user };
}

export function getAuthDiagnostics() {
  return {
    ...getApiConfigDiagnostics(),
    hasAccessToken: !!getStoredAccessToken(),
  };
}

export function bootstrapAuthToken(): string | null {
  clearLegacyAuthStorage();
  return getApiAccessToken();
}
