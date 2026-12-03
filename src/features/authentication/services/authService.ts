import { getApiConfigDiagnostics } from '../../../app/config/apiConfig.ts';
import type { AuthCredentials, AuthResponse, AuthUser } from '../../../types/auth.ts';
import { apiClient, setApiAccessToken, getApiAccessToken } from '../../../services/api/apiClient.ts';

const USER_KEY = 'washdoor_auth_user';
const TOKEN_KEY = 'washdoor_auth_access_token';

function clearLegacyAuthStorage(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('washdoor_dev_local_session');
  } catch {
    // Browser storage unavailable.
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

  setApiAccessToken(authResponse?.token || null);

  const user: AuthUser | null = authResponse ? {
    id: authResponse.id ?? '',
    username: authResponse.username,
    email: authResponse.email ?? '',
    roles: authResponse.roles || [],
    permissions: authResponse.permissions || [],
  } : null;

  return user;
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
