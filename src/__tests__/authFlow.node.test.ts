/// <reference types="node" />

import test from 'node:test';
import assert from 'node:assert/strict';

const authService = await import('../features/authentication/services/authService.ts');
const devPreview = await import('../features/authentication/devPreview.ts');
const { getApiAccessToken, setApiAccessToken } = await import('../services/api/apiClient.ts');

const USER_KEY = 'washdoor_auth_user';
const TOKEN_KEY = 'washdoor_auth_access_token';

const originalNodeEnv = process.env.NODE_ENV;
const originalApiBaseUrl = process.env.VITE_API_BASE_URL;
const originalFetch = globalThis.fetch;
const originalLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;
const originalWindow = (globalThis as { window?: unknown }).window;

function installLocalStorage() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => { values.clear(); },
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    get length() { return values.size; },
  } as unknown as Storage;
  (globalThis as { localStorage?: Storage }).localStorage = storage;
  return values;
}

function setHostname(hostname: string | undefined) {
  if (hostname === undefined) delete (globalThis as { window?: unknown }).window;
  else (globalThis as { window?: unknown }).window = { location: { hostname } };
}

function setAuthEnv({ mode = 'development', baseUrl = '/api/v1' } = {}) {
  process.env.NODE_ENV = mode;
  process.env.VITE_API_BASE_URL = baseUrl;
}

function restoreEnv() {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalApiBaseUrl === undefined) delete process.env.VITE_API_BASE_URL;
  else process.env.VITE_API_BASE_URL = originalApiBaseUrl;
  globalThis.fetch = originalFetch;
  if (originalLocalStorage === undefined) delete (globalThis as { localStorage?: Storage }).localStorage;
  else (globalThis as { localStorage?: Storage }).localStorage = originalLocalStorage;
  if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else (globalThis as { window?: unknown }).window = originalWindow;
  setApiAccessToken(null);
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  } as unknown as Response;
}

function apiSuccess(overrides = {}) {
  return {
    token: 'jwt-registered',
    id: 42,
    username: 'Registered User',
    email: 'admin@washdoor.com',
    roles: ['ADMIN'],
    permissions: [],
    ...overrides,
  };
}

test('registered localhost user authenticates through the Vite API proxy', async () => {
  const values = installLocalStorage();
  try {
    setHostname('localhost');
    setAuthEnv({ mode: 'development', baseUrl: '/api/v1' });

    let requestedUrl = '';
    let init: RequestInit | undefined;
   globalThis.fetch = (async (input, requestInit) => {
  requestedUrl = String(input);
  init = requestInit;

  if (requestedUrl.endsWith('/auth/csrf')) {
    return jsonResponse({ token: 'test-csrf-token' });
  }

  return jsonResponse(apiSuccess());
}) as typeof fetch;

    const result = await authService.login({ email: 'admin@washdoor.com', password: 'test-password' });

    assert.equal(requestedUrl, '/api/v1/auth/login');
    assert.equal(init?.method, 'POST');
    assert.equal(init?.credentials, 'include');
    assert.deepEqual(JSON.parse(String(init?.body)), { email: 'admin@washdoor.com', password: 'test-password' });
    assert.equal(result.user?.id, 42);
    assert.equal(result.user?.email, 'admin@washdoor.com');
  assert.equal(values.has(TOKEN_KEY), false);
assert.equal(values.has(USER_KEY), false);
assert.equal(getApiAccessToken(), 'jwt-registered');
  } finally {
    restoreEnv();
  }
});

test('invalid API credentials reject and do not store a session', async () => {
  const values = installLocalStorage();

  try {
    setHostname('localhost');
    setAuthEnv({ mode: 'development', baseUrl: '/api/v1' });

    globalThis.fetch = (async (input) => {
      if (String(input).endsWith('/auth/csrf')) {
        return jsonResponse({ token: 'test-csrf-token' });
      }

      return jsonResponse({
        detail: 'Invalid email address or password.'
      }, 401);
    }) as typeof fetch;

    await assert.rejects(
      () => authService.login({
        email: 'admin@washdoor.com',
        password: 'wrong-password'
      }),
      (error: { userMessage?: string }) => {
        assert.equal(error.userMessage, 'Invalid email or password.');
        return true;
      },
    );

    assert.equal(values.has(TOKEN_KEY), false);
    assert.equal(values.has(USER_KEY), false);
    assert.equal(getApiAccessToken(), null);

  } finally {
    restoreEnv();
  }
});

test('API session refresh stores the new token in memory only', async () => {
  const values = installLocalStorage();

  try {
    setHostname('localhost');
    setAuthEnv({ mode: 'development', baseUrl: '/api/v1' });

    values.set(TOKEN_KEY, 'old-jwt');
    values.set(USER_KEY, JSON.stringify(apiSuccess()));
    setApiAccessToken('old-jwt');

    let requestedUrl = '';

    globalThis.fetch = (async (input) => {
      requestedUrl = String(input);

      if (requestedUrl.endsWith('/auth/csrf')) {
        return jsonResponse({ token: 'test-csrf-token' });
      }

      return jsonResponse(apiSuccess({
        token: 'refreshed-jwt'
      }));
    }) as typeof fetch;

    const result = await authService.refreshSession();

    assert.equal(requestedUrl, '/api/v1/auth/refresh-token');
    assert.equal(values.has(TOKEN_KEY), false);
    assert.equal(values.has(USER_KEY), false);
    assert.equal(getApiAccessToken(), 'refreshed-jwt');
    assert.equal(result.user?.email, 'admin@washdoor.com');

  } finally {
    restoreEnv();
  }
});

test('API logout clears the stored session', async () => {
  const values = installLocalStorage();

  try {
    setHostname('localhost');
    setAuthEnv({ mode: 'development', baseUrl: '/api/v1' });

    values.set(TOKEN_KEY, 'jwt-registered');
    values.set(USER_KEY, JSON.stringify(apiSuccess()));
    setApiAccessToken('jwt-registered');

    let requestedUrl = '';

    globalThis.fetch = (async (input) => {
      requestedUrl = String(input);

      if (requestedUrl.endsWith('/auth/csrf')) {
        return jsonResponse({ token: 'test-csrf-token' });
      }

      return jsonResponse({
        Message: 'Logged out successfully.'
      });
    }) as typeof fetch;

    await authService.logout();

    assert.equal(requestedUrl, '/api/v1/auth/logout');
    assert.equal(values.has(TOKEN_KEY), false);
    assert.equal(values.has(USER_KEY), false);
    assert.equal(getApiAccessToken(), null);

  } finally {
    restoreEnv();
  }
});

test('live production login uses the configured API base URL', async () => {
  const values = installLocalStorage();

  try {
    setHostname('washdoor-hosting-lod9.vercel.app');

    setAuthEnv({
      mode: 'production',
      baseUrl: 'https://api.washdoor.test/api/v1'
    });

    let requestedUrl = '';

    globalThis.fetch = (async (input) => {
      requestedUrl = String(input);

      if (requestedUrl.endsWith('/auth/csrf')) {
        return jsonResponse({ token: 'test-csrf-token' });
      }

      return jsonResponse(apiSuccess({
        email: 'designated-live@washdoor.com'
      }));
    }) as typeof fetch;

    const result = await authService.login({
      email: 'designated-live@washdoor.com',
      password: 'test-password'
    });

    assert.equal(
      requestedUrl,
      'https://api.washdoor.test/api/v1/auth/login'
    );

    assert.equal(result.user?.email, 'designated-live@washdoor.com');
    assert.equal(values.has(TOKEN_KEY), false);
    assert.equal(values.has(USER_KEY), false);
    assert.equal(getApiAccessToken(), 'jwt-registered');

  } finally {
    restoreEnv();
  }
});

test('dev preview bypass never activates in production mode or non-Vite runtimes', () => {
  try {
    setHostname('washdoor-hosting-lod9.vercel.app');
    setAuthEnv({ mode: 'production', baseUrl: 'https://api.washdoor.test/api/v1' });
    assert.equal(devPreview.isDevLoginPreviewActive(), false);

    setHostname('localhost');
    setAuthEnv({ mode: 'production', baseUrl: '/api/v1' });
    assert.equal(devPreview.isDevLoginPreviewActive(), false);

    const sampleOrders = devPreview.createDevPreviewSampleOrders();
    assert.ok(Array.isArray(sampleOrders) && sampleOrders.length >= 4);
    assert.ok(sampleOrders.every(o => Boolean(o.order_number && o.customer_name && o.order_status)));
  } finally {
    restoreEnv();
  }
});
