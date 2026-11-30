import test from 'node:test';
import assert from 'node:assert/strict';

const devAuth = await import('../config/devAuth.ts');
const devLocalAuth = await import('../services/devLocalAuthService.ts');
const { getApiAccessToken, setApiAccessToken } = await import('../services/apiClient.ts');

const SESSION_KEY = 'washdoor_dev_local_session';
const TOKEN_KEY = 'washdoor_auth_access_token';
const USER_KEY = 'washdoor_auth_user';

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

function setDevEnv(enabled: boolean, mode = 'development') {
  process.env.NODE_ENV = mode;
  process.env.VITE_ENABLE_DEV_LOCAL_LOGIN = enabled ? 'true' : 'false';
  process.env.VITE_DEV_LOCAL_EMAIL = 'dev@washdoor.local';
  process.env.VITE_DEV_LOCAL_PASSWORD = 'DevLocal@2026';
}

test('local login stays disabled without the explicit development flag', () => {
  installLocalStorage();
  setDevEnv(true);
  process.env.VITE_ENABLE_DEV_LOCAL_LOGIN = 'false';

  assert.equal(devAuth.isDevLocalLoginEnabled(), false);
  assert.equal(devAuth.isDevLocalCredentials({ email: 'dev@washdoor.local', password: 'DevLocal@2026' }), false);
  assert.equal(devLocalAuth.loginDevLocal({ email: 'dev@washdoor.local', password: 'DevLocal@2026' }), null);
});

test('local login stays disabled in production even when the flag is set', () => {
  installLocalStorage();
  setDevEnv(true, 'production');

  assert.equal(devAuth.isDevLocalLoginEnabled(), false);
  assert.equal(devLocalAuth.loginDevLocal({ email: 'dev@washdoor.local', password: 'DevLocal@2026' }), null);
});

test('predefined development user logs in, restores after refresh, and clears server credentials', () => {
  const values = installLocalStorage();
  setDevEnv(true);
  values.set(TOKEN_KEY, 'server-issued-token');
  values.set(USER_KEY, JSON.stringify({ id: 42, email: 'registered@washdoor.com', roles: [], permissions: [] }));
  setApiAccessToken('server-issued-token');

  let fetchCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    fetchCalls += 1;
    throw new Error('authentication API must not be called for the local development user');
  }) as typeof fetch;

  try {
    const user = devLocalAuth.loginDevLocal({ email: ' dev@washdoor.local ', password: 'DevLocal@2026' });

    assert.ok(user);
    assert.equal(user.id, 'dev-local-user');
    assert.equal(user.authMode, 'dev-local');
    assert.equal(fetchCalls, 0);
    assert.equal(values.get(TOKEN_KEY), undefined);
    assert.equal(values.get(USER_KEY), undefined);
    assert.equal(getApiAccessToken(), null);
    assert.deepEqual(devLocalAuth.restoreDevLocalSession(), user);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('registered credentials are never intercepted by the local development flow', () => {
  const values = installLocalStorage();
  setDevEnv(true);

  const result = devLocalAuth.loginDevLocal({ email: 'admin@washdoor.com', password: 'server-password' });

  assert.equal(result, null);
  assert.equal(values.has(SESSION_KEY), false);
});

test('development logout clears only the local session', () => {
  const values = installLocalStorage();
  setDevEnv(true);
  devLocalAuth.loginDevLocal({ email: 'dev@washdoor.local', password: 'DevLocal@2026' });

  assert.equal(devLocalAuth.isStoredDevLocalSession(), true);

  devLocalAuth.clearDevLocalSession();

  assert.equal(values.has(SESSION_KEY), false);
  assert.equal(devLocalAuth.restoreDevLocalSession(), null);
});
