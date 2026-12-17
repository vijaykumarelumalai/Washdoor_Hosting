interface StaffRuntimeEnv {
  VITE_STAFF_API_BASE_URL?: string;
  VITE_API_BASE_URL?: string;
}

function getStaffRuntimeEnv(): StaffRuntimeEnv {
  const viteEnv = typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: StaffRuntimeEnv }).env
    : undefined;
  if (viteEnv) return viteEnv;
  const nodeEnv = typeof process !== 'undefined' ? process.env : undefined;
  return {
    VITE_STAFF_API_BASE_URL: nodeEnv?.VITE_STAFF_API_BASE_URL,
    VITE_API_BASE_URL: nodeEnv?.VITE_API_BASE_URL,
  };
}

/**
 * Optional staff-specific backend. When unset, services use the shared
 * VITE_API_BASE_URL configured in src/app/config/apiConfig.ts.
 */
export function getStaffApiBaseUrl(): string {
  const configured = String(getStaffRuntimeEnv().VITE_STAFF_API_BASE_URL ?? '').trim();
  return configured.replace(/\/+$/, '');
}

/** Resolves a staff API path to either an absolute URL or a path relative to the shared base URL. */
export function staffApiPath(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  const base = getStaffApiBaseUrl();
  return base ? `${base}${suffix}` : suffix;
}

export function getStaffApiConfigDiagnostics(): {
  staffApiBaseUrl: string;
  usesSharedApiBaseUrl: boolean;
} {
  return {
    staffApiBaseUrl: getStaffApiBaseUrl() || String(getStaffRuntimeEnv().VITE_API_BASE_URL ?? ''),
    usesSharedApiBaseUrl: getStaffApiBaseUrl() === '',
  };
}
