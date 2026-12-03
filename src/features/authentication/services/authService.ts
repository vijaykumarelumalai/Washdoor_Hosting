import { getApiConfigDiagnostics } from '../../../app/config/apiConfig.ts';
import type { AuthCredentials, AuthResponse, AuthUser } from '../../../types/auth.ts';
import { apiClient, setApiAccessToken } from '../../../services/api/apiClient.ts';

const USER_KEY = 'washdoor_auth_user';
const TOKEN_KEY = 'washdoor_auth_access_token';

let refreshInFlight: Promise<{
  response: AuthResponse;
  user: AuthUser | null;
}> | null = null;

export function getStoredAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storeAuthSession(authResponse: AuthResponse | null | undefined): AuthUser | null {
  if (authResponse?.token) {
    localStorage.setItem(TOKEN_KEY, authResponse.token);
    setApiAccessToken(authResponse.token);
  }
  const user: AuthUser | null = authResponse ? {
    id: authResponse.id ?? '',
    username: authResponse.username,
    email: authResponse.email ?? '',
    roles: authResponse.roles || [],
    permissions: authResponse.permissions || [],
  } : null;
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  setApiAccessToken(null);
}

export function getStoredAccessToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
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

export function bootstrapAuthToken() {
  const token = getStoredAccessToken();
  if (token) setApiAccessToken(token);
  return token;
}
