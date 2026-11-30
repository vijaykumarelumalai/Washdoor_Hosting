import type { AuthCredentials, AuthUser } from '../types/auth.ts';

interface RuntimeEnv {
  DEV?: boolean;
  PROD?: boolean;
  MODE?: string;
  VITE_ENABLE_DEV_LOCAL_LOGIN?: string;
  VITE_DEV_LOCAL_EMAIL?: string;
  VITE_DEV_LOCAL_PASSWORD?: string;
}

const DEV_LOCAL_USER_ID = 'dev-local-user';
const DEV_LOCAL_USERNAME = 'Development User';

function getRuntimeEnv(): RuntimeEnv {
  const viteEnv = typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: RuntimeEnv }).env
    : undefined;

  if (viteEnv) return viteEnv;

  const nodeEnv = typeof process !== 'undefined' ? process.env : undefined;
  return {
    MODE: nodeEnv?.NODE_ENV,
    VITE_ENABLE_DEV_LOCAL_LOGIN: nodeEnv?.VITE_ENABLE_DEV_LOCAL_LOGIN,
    VITE_DEV_LOCAL_EMAIL: nodeEnv?.VITE_DEV_LOCAL_EMAIL,
    VITE_DEV_LOCAL_PASSWORD: nodeEnv?.VITE_DEV_LOCAL_PASSWORD,
  };
}

function isTrue(value: string | undefined): boolean {
  return String(value ?? '').trim().toLowerCase() === 'true';
}

export function getDevLocalCredentials(): AuthCredentials {
  const env = getRuntimeEnv();
  return {
    email: String(env.VITE_DEV_LOCAL_EMAIL ?? '').trim(),
    password: String(env.VITE_DEV_LOCAL_PASSWORD ?? ''),
  };
}

export function getDevLocalUserId(): string {
  return DEV_LOCAL_USER_ID;
}

export function isDevLocalLoginEnabled(): boolean {
  if (import.meta.env?.PROD === true || import.meta.env?.MODE === 'production') return false;
  const env = getRuntimeEnv();
  const isProduction = env.PROD === true || env.MODE === 'production';
  const isDevelopment = env.DEV === true || !isProduction;
  const credentials = getDevLocalCredentials();
  return isDevelopment && isTrue(env.VITE_ENABLE_DEV_LOCAL_LOGIN) && Boolean(credentials.email && credentials.password);
}

export function getDevLocalUser(): AuthUser {
  return {
    id: DEV_LOCAL_USER_ID,
    username: DEV_LOCAL_USERNAME,
    email: getDevLocalCredentials().email,
    roles: ['ADMIN'],
    permissions: [],
    authMode: 'dev-local',
  };
}

export function isDevLocalCredentials(credentials: AuthCredentials | null | undefined): boolean {
  if (!isDevLocalLoginEnabled()) return false;
  const configured = getDevLocalCredentials();
  return String(credentials?.email ?? '').trim().toLowerCase() === configured.email.toLowerCase()
    && String(credentials?.password ?? '') === configured.password;
}

export function isDevLocalUser(user: AuthUser | null | undefined): boolean {
  return Boolean(
    isDevLocalLoginEnabled()
    && user?.authMode === 'dev-local'
    && user.id === DEV_LOCAL_USER_ID,
  );
}
