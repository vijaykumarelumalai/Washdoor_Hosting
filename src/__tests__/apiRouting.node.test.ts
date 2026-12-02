import test from 'node:test';
import assert from 'node:assert/strict';

const apiConfig = await import('../app/config/apiConfig.ts');
const { apiClient } = await import('../services/api/apiClient.ts');

const originalNodeEnv = process.env.NODE_ENV;
const originalApiBaseUrl = process.env.VITE_API_BASE_URL;
const originalFetch = globalThis.fetch;
const originalWindow = (globalThis as { window?: unknown }).window;

function setEnv(mode, baseUrl) {
  process.env.NODE_ENV = mode;
  if (baseUrl === undefined) delete process.env.VITE_API_BASE_URL;
  else process.env.VITE_API_BASE_URL = baseUrl;
}

function setHostname(hostname) {
  if (hostname === undefined) delete (globalThis as { window?: unknown }).window;
  else (globalThis as { window?: unknown }).window = { location: { hostname } };
}

function restoreEnv() {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalApiBaseUrl === undefined) delete process.env.VITE_API_BASE_URL;
  else process.env.VITE_API_BASE_URL = originalApiBaseUrl;
  globalThis.fetch = originalFetch;
  if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else (globalThis as { window?: unknown }).window = originalWindow;
}

function okJson(body) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => body,
  } as unknown as Response;
}

test('development keeps the relative Vite proxy API base URL', async () => {
  try {
    setHostname(undefined);
    setEnv('development', undefined);
    assert.equal(apiConfig.getEffectiveApiBaseUrl(), '/api/v1');
    assert.equal(apiConfig.isApiBaseUrlUsable(), true);

    let requestedUrl = '';
    globalThis.fetch = (async (input) => {
      requestedUrl = String(input);
      return okJson({ token: 'test-token' });
    }) as typeof fetch;

    await apiClient.post('/auth/login', { email: 'tester@example.test', password: 'not-a-real-password' }, { auth: false });
    assert.equal(requestedUrl, '/api/v1/auth/login');
  } finally {
    restoreEnv();
  }
});

test('production rejects a missing API base URL before sending a request', async () => {
  try {
    setHostname(undefined);
    setEnv('production', undefined);
    assert.equal(apiConfig.isApiBaseUrlUsable(), false);

    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return okJson({});
    }) as typeof fetch;

    await assert.rejects(
      () => apiClient.post('/auth/login', { email: 'tester@example.test', password: 'not-a-real-password' }, { auth: false }),
      /VITE_API_BASE_URL/,
    );
    assert.equal(fetchCalled, false);
  } finally {
    restoreEnv();
  }
});

test('production rejects a relative API base URL before sending a request', async () => {
  try {
    setHostname(undefined);
    setEnv('production', '/api/v1');
    assert.equal(apiConfig.isApiBaseUrlUsable(), false);

    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return okJson({});
    }) as typeof fetch;

    await assert.rejects(
      () => apiClient.post('/auth/login', { email: 'tester@example.test', password: 'not-a-real-password' }, { auth: false }),
      /VITE_API_BASE_URL/,
    );
    assert.equal(fetchCalled, false);
  } finally {
    restoreEnv();
  }
});

test('production build served on localhost keeps the relative proxy API base URL', async () => {
  try {
    setHostname('localhost');
    setEnv('production', '/api/v1');
    assert.equal(apiConfig.isLocalhostRuntime(), true);
    assert.equal(apiConfig.isApiBaseUrlUsable(), true);

    let requestedUrl = '';
    globalThis.fetch = (async (input) => {
      requestedUrl = String(input);
      return okJson({ token: 'test-token' });
    }) as typeof fetch;

    await apiClient.post('/auth/login', { email: 'tester@example.test', password: 'not-a-real-password' }, { auth: false });
    assert.equal(requestedUrl, '/api/v1/auth/login');
  } finally {
    restoreEnv();
  }
});

test('production rejects an API base URL that points at the deployed frontend domain', async () => {
  try {
    setHostname('washdoor-hosting-lod9.vercel.app');
    setEnv('production', 'https://washdoor-hosting-lod9.vercel.app/api/v1');
    assert.equal(apiConfig.isApiBaseUrlUsable(), false);

    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return okJson({});
    }) as typeof fetch;

    await assert.rejects(
      () => apiClient.post('/auth/login', { email: 'tester@example.test', password: 'not-a-real-password' }, { auth: false }),
      /VITE_API_BASE_URL/,
    );
    assert.equal(fetchCalled, false);
  } finally {
    restoreEnv();
  }
});

test('production uses an absolute configured API base URL', async () => {
  try {
    setHostname('washdoor-hosting-lod9.vercel.app');
    setEnv('production', 'https://api.example.test/api/v1/');
    assert.equal(apiConfig.getEffectiveApiBaseUrl(), 'https://api.example.test/api/v1');
    assert.equal(apiConfig.isApiBaseUrlUsable(), true);

    let requestedUrl = '';
    globalThis.fetch = (async (input) => {
      requestedUrl = String(input);
      return okJson({ token: 'test-token' });
    }) as typeof fetch;

    await apiClient.post('/auth/login', { email: 'tester@example.test', password: 'not-a-real-password' }, { auth: false });
    assert.equal(requestedUrl, 'https://api.example.test/api/v1/auth/login');
  } finally {
    restoreEnv();
  }
});
