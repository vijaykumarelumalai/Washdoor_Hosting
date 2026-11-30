import type { AuthCredentials, AuthUser } from '../types/auth.ts';

export function loginDevLocal(credentials?: AuthCredentials | null): null {
  void credentials;
  return null;
}

export function restoreDevLocalSession(): null {
  return null;
}

export function clearDevLocalSession(): void {}

export function isStoredDevLocalSession(): boolean {
  return false;
}

export function isDevLocalUser(user?: AuthUser | null): boolean {
  void user;
  return false;
}
