import { getEffectiveApiBaseUrl, isApiBaseUrlUsable } from '../../app/config/apiConfig.ts';

interface ApiRequestOptions extends Omit<RequestInit, 'headers' | 'body'> {
  auth?: boolean;
  _retry?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string>;
  body?: unknown;
}

interface ApiErrorData {
  detail?: string;
  message?: string;
  Message?: string;
  title?: string;
  errors?: Record<string, unknown>;
}

interface ApiError extends Error {
  status?: number;
  data?: unknown;
  userMessage?: string;
}

type RefreshHandler = () => Promise<boolean>;
type UnauthorizedHandler = (error?: ApiError) => void;

let accessToken: string | null = null;
let refreshHandler: RefreshHandler | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function getApiBaseUrl(): string {
  return getEffectiveApiBaseUrl();
}

export function setApiAccessToken(token: string | null): void {
  accessToken = token || null;
}

export function getApiAccessToken(): string | null {
  return accessToken;
}

export function setApiRefreshHandler(handler: RefreshHandler | null): void {
  refreshHandler = typeof handler === 'function' ? handler : null;
}

export function setApiUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

function buildUrl(path: string): string {
  const baseUrl = getEffectiveApiBaseUrl();
  if (!path) return baseUrl;
  if (/^https?:\/\//i.test(path)) return path;
  return `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

async function parseResponse(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || '';
  if (
  contentType.includes('application/json') ||
  contentType.includes('application/problem+json')
) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  try {
    return await response.text();
  } catch {
    return null;
  }
}

function getErrorMessage(data: unknown, status: number): string {
  if (!data) return `Request failed (${status})`;
  if (typeof data === 'string') return data;

  const record = asRecord(data) as ApiErrorData | null;
  if (!record) return `Request failed (${status})`;
  if (record.errors && typeof record.errors === 'object') {
    const fieldMessages = Object.entries(record.errors)
      .flatMap(([field, value]) => {
        if (Array.isArray(value)) {
          return value.filter(Boolean).map(msg => `${field}: ${String(msg)}`);
        }
        return value ? [`${field}: ${String(value)}`] : [];
      });
    if (fieldMessages.length > 0) return fieldMessages.join('; ');
  }
  if (typeof record.detail === 'string') return record.detail;
  if (typeof record.message === 'string') return record.message;
  if (typeof record.Message === 'string') return record.Message;
  if (typeof record.title === 'string') return record.title;
  return `Request failed (${status})`;
}

function toUserMessage(error: ApiError, requestPath = ''): string {
  if (error instanceof TypeError || /Failed to fetch/i.test(String(error?.message || ''))) {
    return 'Unable to connect to the Washdoor API. Please ensure the backend is running and try again.';
  }
  const status = error?.status;
  if (status === 401) {
    if (String(requestPath).includes('/auth/login')) {
      return 'Invalid email or password.';
    }
    return error?.message || 'Authentication is required. Please sign in again.';
  }
  if (status === 403) return 'You do not have permission to access this resource.';
  if (status !== undefined && status >= 500) return 'The server encountered an error. Please try again shortly.';
  return error?.message || 'Request failed. Please try again.';
}

function createApiError(message: string, status: number, data: unknown): ApiError {
  const error = new Error(message) as ApiError;
  error.status = status;
  error.data = data;
  return error;
}

const DEFAULT_TIMEOUT_MS = 30000;

async function doFetch(path: string, options: ApiRequestOptions = {}): Promise<unknown> {
  const { auth = true, timeoutMs = DEFAULT_TIMEOUT_MS, headers = {}, body, signal, ...rest } = options;
  const finalHeaders: Record<string, string> = { ...headers };
  const csrfProtectedPaths = [
  '/auth/register',
  '/auth/login',
  '/auth/refresh-token',
  '/auth/logout',
];

if (
  options.method?.toUpperCase() === 'POST' &&
  csrfProtectedPaths.some((protectedPath) => path === protectedPath || path.endsWith(protectedPath))
) {
  const csrfResponse = await fetch(buildUrl('/auth/csrf'), {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  if (!csrfResponse.ok) {
    throw new Error('Unable to initialize CSRF protection.');
  }

  const csrf = await csrfResponse.json();

  if (
  typeof csrf.token !== 'string' ||
  !csrf.token.trim()
) {
    throw new Error('Invalid CSRF token response.');
  }

  finalHeaders['X-XSRF-TOKEN'] = csrf.token;
}

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }
  if (auth && accessToken) {
    finalHeaders.Authorization = `Bearer ${accessToken}`;
  }

  let fetchBody: BodyInit | null | undefined;
  if (body !== undefined) {
    fetchBody = isFormData || typeof body === 'string'
      ? body as BodyInit
      : JSON.stringify(body);
  }

  const controller = typeof AbortController !== 'undefined' && timeoutMs && !signal ? new AbortController() : null;
  let timedOut = false;
  const timer = controller && timeoutMs
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : null;

  try {
    const response = await fetch(buildUrl(path), {
      ...rest,
      headers: finalHeaders,
      body: fetchBody,
      credentials: 'include',
      signal: signal ?? controller?.signal,
    });
    const data = await parseResponse(response);
    if (!response.ok) {
      throw createApiError(getErrorMessage(data, response.status), response.status, data);
    }
    return data;
  } catch (caught) {
    if (timedOut) {
      const timeoutErr = createApiError('The server took too long to respond. Please try again.', 408, null);
      timeoutErr.userMessage = 'The server took too long to respond. Please try again.';
      throw timeoutErr;
    }
    throw caught;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function apiRequest(path: string, options: ApiRequestOptions = {}): Promise<unknown> {
  const { auth = true, _retry = false } = options;
  if (!isApiBaseUrlUsable()) {
    const message = 'Washdoor API is not configured for production. Set VITE_API_BASE_URL to the deployed backend URL, including /api/v1.';
    const configError = createApiError(message, 0, null);
    configError.userMessage = message;
    throw configError;
  }
  try {
    return await doFetch(path, options);
  } catch (caught) {
    const error = caught as ApiError;
    const status = error?.status;
    const isAuthPath = String(path).includes('/auth/login') || String(path).includes('/auth/refresh-token') || String(path).includes('/auth/logout');
    if (auth && status === 401 && !_retry && !isAuthPath && refreshHandler) {
      try {
        refreshPromise = refreshPromise || Promise.resolve(refreshHandler());
        const refreshed = await refreshPromise;
        refreshPromise = null;
        if (refreshed) {
          return await doFetch(path, { ...options, _retry: true });
        }
      } catch {
        refreshPromise = null;
      }
      if (unauthorizedHandler) unauthorizedHandler(error);
    }
    error.userMessage = toUserMessage(error, path);
    throw error;
  }
}

export async function apiRequestBlob(path: string, options: ApiRequestOptions = {}): Promise<Blob> {
  if (!isApiBaseUrlUsable()) {
    const message = 'Washdoor API is not configured for production. Set VITE_API_BASE_URL to the deployed backend URL, including /api/v1.';
    throw createApiError(message, 0, null);
  }
  const runDownload = async (): Promise<Response> => {
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (options.auth !== false && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    return fetch(buildUrl(path), {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
  };
  let response = await runDownload();
  if (response.status === 401 && options.auth !== false && !options._retry && refreshHandler) {
    try {
      refreshPromise = refreshPromise || Promise.resolve(refreshHandler());
      const refreshed = await refreshPromise;
      refreshPromise = null;
      if (refreshed) {
        response = await runDownload();
      }
    } catch {
      refreshPromise = null;
    }
    if (response.status === 401 && unauthorizedHandler) {
      unauthorizedHandler(createApiError(`Download failed (${response.status})`, response.status, null));
    }
  }
  if (!response.ok) {
    const error = createApiError(`Download failed (${response.status})`, response.status, null);
    error.userMessage = toUserMessage(error, path);
    throw error;
  }
  return response.blob();
}

export const apiClient = {
  get: (path: string, options?: ApiRequestOptions) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path: string, body?: unknown, options?: ApiRequestOptions) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path: string, body?: unknown, options?: ApiRequestOptions) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path: string, body?: unknown, options?: ApiRequestOptions) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path: string, options?: ApiRequestOptions) => apiRequest(path, { ...options, method: 'DELETE' }),
};
