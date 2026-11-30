import { getDevLocalUser, getDevLocalUserId, isDevLocalCredentials, isDevLocalLoginEnabled, isDevLocalUser } from '../config/devAuth.ts';
import type { AuthCredentials, AuthUser } from '../types/auth.ts';
import { setApiAccessToken } from './apiClient.ts';

const SESSION_KEY = 'washdoor_dev_local_session';
const USER_KEY = 'washdoor_auth_user';
const TOKEN_KEY = 'washdoor_auth_access_token';

function readStoredSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (parsed?.id !== getDevLocalUserId() || parsed.authMode !== 'dev-local') return null;
    return getDevLocalUser();
  } catch {
    return null;
  }
}

export function loginDevLocal(credentials: AuthCredentials | null | undefined): AuthUser | null {
  if (!isDevLocalCredentials(credentials)) return null;

  const user = getDevLocalUser();
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  setApiAccessToken(null);
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

export function restoreDevLocalSession(): AuthUser | null {
  if (!isDevLocalLoginEnabled()) return null;
  return readStoredSession();
}

export function clearDevLocalSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function isStoredDevLocalSession(): boolean {
  return isDevLocalUser(readStoredSession());
}

export { isDevLocalUser };
