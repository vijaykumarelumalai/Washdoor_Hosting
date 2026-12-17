export interface AuthorizedStore {
  id: string;
  name: string;
  code?: string;
}

export interface AuthUser {
  id: string | number;
  username?: string;
  email: string;
  tenantId?: string;
  roles: string[];
  permissions: string[];
  authorizedStoreIds?: string[];
  authorizedStores?: AuthorizedStore[];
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
  tenantId?: string;
  roles?: string[];
  permissions?: string[];
}
