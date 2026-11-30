interface RuntimeEnv {
  DEV?: boolean;
  PROD?: boolean;
  MODE?: string;
  VITE_API_BASE_URL?: string;
}

const DEFAULT_API_BASE_URL = '/api/v1';
const LOCALHOST_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function getRuntimeEnv(): RuntimeEnv {
  const viteEnv = typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: RuntimeEnv }).env
    : undefined;

  if (viteEnv) return viteEnv;

  const nodeEnv = typeof process !== 'undefined' ? process.env : undefined;
  return {
    DEV: nodeEnv?.NODE_ENV === 'development',
    PROD: nodeEnv?.NODE_ENV === 'production',
    MODE: nodeEnv?.NODE_ENV,
    VITE_API_BASE_URL: nodeEnv?.VITE_API_BASE_URL,
  };
}

function getRuntimeHostname(): string | null {
  const browserWindow = typeof window === 'undefined' ? undefined : window;
  const hostname = browserWindow?.location?.hostname;
  return hostname ? String(hostname).toLowerCase() : null;
}

export function isAbsoluteHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export function isProductionRuntime(): boolean {
  const env = getRuntimeEnv();
  return env.PROD === true || env.MODE === 'production';
}

export function isLocalhostRuntime(): boolean {
  const hostname = getRuntimeHostname();
  if (hostname) return LOCALHOST_HOSTNAMES.has(hostname);
  const env = getRuntimeEnv();
  return env.DEV === true || env.MODE === 'development';
}

export function getConfiguredApiBaseUrl(): string {
  return String(getRuntimeEnv().VITE_API_BASE_URL ?? '').trim();
}

export function getEffectiveApiBaseUrl(): string {
  const configured = getConfiguredApiBaseUrl();
  return (configured || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

function isFrontendHostApiBase(value: string): boolean {
  const frontendHostname = getRuntimeHostname();
  if (!frontendHostname || !isAbsoluteHttpUrl(value)) return false;
  try {
    return new URL(value).hostname.toLowerCase() === frontendHostname;
  } catch {
    return false;
  }
}

export function isApiBaseUrlUsable(): boolean {
  const configured = getConfiguredApiBaseUrl();
  if (!configured) return isLocalhostRuntime();
  if (!isAbsoluteHttpUrl(configured)) return isLocalhostRuntime();
  if (isProductionRuntime() && !isLocalhostRuntime() && isFrontendHostApiBase(configured)) return false;
  return true;
}

export function getApiConfigDiagnostics() {
  return {
    apiBaseUrl: getEffectiveApiBaseUrl(),
    configuredApiBaseUrl: getConfiguredApiBaseUrl(),
    production: isProductionRuntime(),
    localhost: isLocalhostRuntime(),
    frontendHostname: getRuntimeHostname(),
    usable: isApiBaseUrlUsable(),
  };
}
