export type AuthMode = 'api' | 'dev-local';

export interface AuthUser {
  id: string | number;
  username?: string;
  email: string;
  roles: string[];
  permissions: string[];
  authMode?: AuthMode;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  token?: string | null;
  id?: string | number;
  username?: string;
  email?: string;
  roles?: string[];
  permissions?: string[];
}
