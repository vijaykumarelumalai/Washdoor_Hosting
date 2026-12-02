export interface AuthUser {
  id: string | number;
  username?: string;
  email: string;
  roles: string[];
  permissions: string[];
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
