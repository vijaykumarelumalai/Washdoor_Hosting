/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

test('staffApiAdapter maps employee refs only to valid backend UUIDs (no legacy fallback)', () => {
  const src = read('src/features/staff-management/staffApiAdapter.ts');

  assert.match(src, /const UUID_RE\s*=/, 'UUID validator must exist');
  assert.match(src, /export function isUuid/);
  assert.match(src, /function requireUuid/);

  // resolveReferenceIds must map by real record ID/name to a UUID and reject invalid IDs.
  assert.match(src, /departmentId:\s*allowUnassigned\s*&&\s*!deptValue\s*\?\s*''\s*:\s*requireUuid\(departmentId,\s*'Department'\)/);
  assert.match(src, /designationId:\s*allowUnassigned\s*&&\s*!roleValue\s*\?\s*''\s*:\s*requireUuid\(designationId,\s*'Role'\)/);
  assert.match(src, /primaryStoreId:\s*requireUuid\(primaryStoreId,\s*'Branch'\)/);
  assert.doesNotMatch(src, /\?\?\s*data\.dept\b/, 'must not fall back to raw department value');
  assert.doesNotMatch(src, /\?\?\s*data\.role\b/, 'must not fall back to raw role value');
  assert.doesNotMatch(src, /\?\?\s*data\.branchId\b/, 'must not fall back to raw/legacy branch id');

  // request mapping must send UUID refs and keep optional refs safe.
  assert.match(src, /primaryStoreId: ids\.primaryStoreId/);
  assert.match(src, /userId: undefined/);
  assert.match(src, /defaultShiftId: optionalUuid\(data\.shiftId\)/);
});

test('staffApiAdapter rejects legacy branch IDs and displays real store branch names safely', () => {
  const src = read('src/features/staff-management/staffApiAdapter.ts');

  // legacy/non-UUID IDs must not be surfaced as a fake branch label; valid store UUID resolves to store name.
  assert.match(src, /export function staffBranchLabel/);
  assert.match(src, /const store = storeName\(trimmed, stores\);\s*if \(store\) return store;/);
  assert.match(src, /return isUuid\(trimmed\) \? trimmed : '-';/);

  // form/selector must use real store UUID options only and block non-UUID values.
  const form = read('src/features/staff-management/EmployeeForm.tsx');
  assert.match(form, /options=\{stores\.map\(store => \(\{ value: store\.id, label: store\.name \}\)\)\}/);
  assert.match(form, /Selected branch is not a valid backend store\. Select a store from the list\./);
  assert.match(form, /Current branch is not a valid backend store\. Select a store\./);
  assert.doesNotMatch(form, /db\.branches\.map\(b => \(\{ value: b\.id, label: b\.name \}\)\)/, 'branch dropdown must not use legacy attendance branch IDs');
  assert.doesNotMatch(form, /act\(`Branch added:/, 'must not create fake local branch IDs');
});

test('employee create prevents duplicate on partial post-create API failure', () => {
  const hook = read('src/features/staff-management/hooks/useStaffHydration.ts');
  const page = read('src/features/staff-management/EmployeesPage.tsx');

  // create calls employee create once, then runs profile/docs; on failure it reloads and throws a non-duplicate message.
  assert.match(hook, /const employee = await employeesHook\.create\(toCreateEmployeeRequest\(data, ids\)\);/);
  assert.match(hook, /try \{[\s\S]*?updateCompensation\(employee\.id,[\s\S]*?updatePfProfile\(employee\.id,[\s\S]*?updateEsiProfile\(employee\.id,[\s\S]*?createDocument\(employee\.id,[\s\S]*?\} catch \(caught\) \{/);
  assert.match(hook, /await reload\(\);/);
  assert.match(hook, /Employee \$\{employee\.employeeCode\} was created, but saving profile\/documents failed/);
  assert.match(hook, /not created again/);

  // UI must not silently close/create-again path; it reopens existing created employee for completion.
  assert.match(page, /was created, but saving profile\\\/documents failed/);
  assert.match(page, /setFormModal\(\{ open: true, id: existing\.id \}\);/);
  assert.match(page, /const existing = staff\.find\(s => s\.code\.trim\(\)\.toUpperCase\(\) === code\);/);
  assert.match(page, /Employee code .* already exists/);

  // fresh profile versions before profile PUTs.
  assert.match(hook, /getCompensation\(employee\.id\)\.catch\(\(\) => undefined\)/);
  assert.match(hook, /latestComp\?\.version \?\? 0/);
  assert.match(hook, /getCompensation\(id\)\.catch\(\(\) => undefined\)/);
});

test('branch creation sends required stateCode, shares store state across entry points, and fixes EmployeeForm encoding', async () => {
  const storeSrc = read('src/services/storeService.ts');
  const orgSrc = read('src/features/staff-management/orgStore.ts');
  const orgPage = read('src/features/staff-management/OrganizationPage.tsx');
  const formSrc = read('src/features/staff-management/EmployeeForm.tsx');

  // stateCode must always be populated to avoid store_settings.state_code NOT NULL violation.
  assert.match(storeSrc, /const DEFAULT_STATE_CODE = '33';/);
  assert.match(storeSrc, /stateCode: normalizeStateCode\(body\.stateCode\)/);
  assert.match(storeSrc, /export class StoreRefreshError extends Error/);
  assert.match(storeSrc, /export async function refreshStoresWithRetry/);

  // OrganizationPage uses shared API-integrated branch operations instead of fake localStorage IDs.
  assert.match(orgPage, /org\.createBranch/);
  assert.match(orgPage, /org\.updateBranch/);
  assert.match(orgPage, /org\.removeBranch/);
  assert.doesNotMatch(orgPage, /act\(`Branch added:/);
  assert.doesNotMatch(orgPage, /act\(`Branch renamed:/);

  // EmployeeForm and orgStore do not suppress refresh errors with .catch(() => undefined).
  assert.doesNotMatch(formSrc, /reloadStores\(\)\.catch/);
  assert.doesNotMatch(orgSrc, /reloadStores\(\)\.catch/);
  assert.match(formSrc, /StoreRefreshError/);
  assert.match(formSrc, /Retry Refresh/);

  // Encoding restoration checks in EmployeeForm.tsx.
  assert.doesNotMatch(formSrc, /Ã/);
  assert.match(formSrc, /Edit Employee'\)\} · \$\{initial\.name\}/);
  assert.match(formSrc, /01 · Personal Details/);
  assert.match(formSrc, /05 · CRM Access/);
  assert.match(formSrc, /starting with 6–9/);
  assert.match(formSrc, /10–17 digit ESI number/);

  // Runtime test of createStore payload & refresh retry without duplicating POST.
  const originalFetch = globalThis.fetch;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalBaseUrl = process.env.VITE_API_BASE_URL;
  try {
    process.env.NODE_ENV = 'development';
    process.env.VITE_API_BASE_URL = 'https://staff-update---washdoor-api-gfjfwip3pa-el.a.run.app/api/v1';

    let postCount = 0;
    let getCount = 0;
    const captured: { body: Record<string, unknown> | null } = { body: null };
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if ((init?.method ?? 'GET') === 'POST' && url.endsWith('/store-settings')) {
        postCount += 1;
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        captured.body = parsedBody;
        return {
          ok: true,
          status: 201,
          headers: { get: () => 'application/json' },
          json: async () => ({
            id: '11111111-1111-4111-8111-111111111111',
            storeKey: parsedBody.storeKey,
            shopName: parsedBody.shopName,
            storeBranch: parsedBody.storeBranch,
            stateCode: parsedBody.stateCode,
            settingsJson: parsedBody.settingsJson,
            active: true,
          }),
        } as unknown as Response;
      }
      if (url.includes('/store-settings')) {
        getCount += 1;
        return {
          ok: false,
          status: 503,
          headers: { get: () => 'application/json' },
          json: async () => ({ detail: 'Temporary refresh outage' }),
        } as unknown as Response;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const { createStore, refreshStoresWithRetry, getSharedStores } = await import('../services/storeService.ts');
    const created = await createStore({ storeKey: 'UNIT_BRANCH', shopName: 'Unit Branch', storeBranch: 'Unit Branch' });
    assert.equal(postCount, 1);
    assert.ok(captured.body);
    assert.equal(captured.body.stateCode, '33');
    assert.deepEqual(captured.body.settingsJson, {});
    assert.equal(created.id, '11111111-1111-4111-8111-111111111111');
    assert.ok(getSharedStores().some(s => s.id === created.id));

    await assert.rejects(
      () => refreshStoresWithRetry(created),
      (err: unknown) => err instanceof Error && err.name === 'StoreRefreshError',
    );
    assert.equal(postCount, 1, 'refresh failure must never re-POST store creation');
    assert.equal(getCount, 2, 'refreshStoresWithRetry retries GET refresh cleanly');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalBaseUrl === undefined) delete process.env.VITE_API_BASE_URL;
    else process.env.VITE_API_BASE_URL = originalBaseUrl;
  }
});

test('Staff Audit History maps backend Added/Modified/SoftDeleted/PermanentDeleted events without mock localStorage data', async t => {
  const { mapStaffAuditDtoToEntry, normalizeStaffAuditAction } = await import('../features/staff-management/auditStore.ts');
  const { listAllStaffAuditLogs } = await import('../features/staff-management/services/employeeService.ts');
  const { apiClient } = await import('../services/api/apiClient.ts');

  assert.equal(normalizeStaffAuditAction('Added'), 'Added');
  assert.equal(normalizeStaffAuditAction('Modified'), 'Updated');
  assert.equal(normalizeStaffAuditAction('SoftDeleted'), 'Deleted');
  assert.equal(normalizeStaffAuditAction('Deleted'), 'Deleted');
  assert.equal(normalizeStaffAuditAction('PermanentDeleted'), 'Deleted');
  assert.equal(normalizeStaffAuditAction('HardDeleted'), 'Deleted');

  const softDeletedEntry = mapStaffAuditDtoToEntry({
    id: 'aud-del-1',
    at: '2026-12-21T11:42:32Z',
    action: 'SoftDeleted',
    target: 'Vijaykumar focuslogic (EMP-141125)',
    detail: 'Employee deleted (EMP-141125)',
    who: 'admin',
    entityName: 'Employee',
    entityId: 'd17405f8-14f5-49cd-80d0-81c395398ef5',
    employeeId: 'd17405f8-14f5-49cd-80d0-81c395398ef5',
    employeeName: 'Vijaykumar focuslogic',
    employeeCode: 'EMP-141125',
  });
  assert.equal(softDeletedEntry.action, 'Deleted');
  assert.equal(softDeletedEntry.target, 'Vijaykumar focuslogic (EMP-141125)');
  assert.equal(softDeletedEntry.who, 'admin');
  assert.equal(softDeletedEntry.detail, 'Employee deleted (EMP-141125)');

  const calledUrls: string[] = [];
  t.mock.method(apiClient, 'get', async (url: string) => {
    calledUrls.push(url);
    return {
      items: [
        {
          id: 'aud-1',
          at: '2026-12-21T11:42:32Z',
          action: 'Deleted',
          target: 'Vijaykumar focuslogic (EMP-141125)',
          detail: 'Employee deleted (EMP-141125)',
          who: 'admin',
        },
        {
          id: 'aud-2',
          at: '2026-12-21T11:41:42Z',
          action: 'Updated',
          target: 'Vijaykumar focuslogic (EMP-141125)',
          detail: 'Address: Walaja pet to Walaja pettai',
          who: 'admin',
        },
        {
          id: 'aud-3',
          at: '2026-12-21T11:41:16Z',
          action: 'Added',
          target: 'Vijaykumar focuslogic (EMP-141125)',
          detail: 'New employee added to Washing and Processing',
          who: 'admin',
        },
      ],
      pageNumber: 1,
      pageSize: 100,
      totalCount: 3,
      totalPages: 1,
    };
  });

  const logs = await listAllStaffAuditLogs({ sortBy: 'timestamp', sortDescending: true });
  assert.equal(calledUrls.length, 1);
  assert.match(calledUrls[0], /\/employees\/audit\?pageNumber=1&pageSize=100&sortBy=timestamp&sortDescending=true/);
  assert.equal(logs.length, 3);
  assert.deepEqual(logs.map(x => x.action), ['Deleted', 'Updated', 'Added']);

  const auditPageSrc = read('src/features/staff-management/AuditPage.tsx');
  assert.match(auditPageSrc, /listAllStaffAuditLogs/);
  assert.match(auditPageSrc, /Deleted:\s*'t-absent'/);
  assert.doesNotMatch(auditPageSrc, /loadAudit/);
  const auditStoreSrc = read('src/features/staff-management/auditStore.ts');
  assert.doesNotMatch(auditStoreSrc, /localStorage/);
  assert.doesNotMatch(auditStoreSrc, /seedAudit/);
});

test('Staff loading deduplicates concurrent fetches, caches across tab switches, and handles initial loading cleanly', async () => {
  const { createSharedListCache } = await import('../features/staff-management/hooks/staffHookUtils.ts');
  const cache = createSharedListCache<string>();

  let fetchCalls = 0;
  let resolveFirst!: (val: string[]) => void;
  const fetcher = (): Promise<string[]> => {
    fetchCalls += 1;
    return new Promise<string[]>(resolve => {
      resolveFirst = resolve;
    });
  };

  const p1 = cache.load(fetcher);
  const p2 = cache.load(fetcher);
  assert.equal(fetchCalls, 1, 'concurrent loads coalesce onto one request');
  resolveFirst(['EMP-001', 'EMP-002']);
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, ['EMP-001', 'EMP-002']);
  assert.deepEqual(r2, ['EMP-001', 'EMP-002']);
  assert.deepEqual(cache.get(), ['EMP-001', 'EMP-002']);

  await assert.rejects(() => cache.load(async () => { throw new Error('network'); }, true));
  assert.deepEqual(cache.get(), ['EMP-001', 'EMP-002'], 'failed refresh keeps cached items');

  cache.clear();
  assert.equal(cache.get(), null);

  const hydrationSrc = read('src/features/staff-management/hooks/useStaffHydration.ts');
  assert.match(hydrationSrc, /documentsFor\(employee\.id\)\.catch\(\(\) => \[\]\)/);
  assert.match(hydrationSrc, /inFlightHydration/);
  assert.match(hydrationSrc, /sharedHydrationCache/);

  const empPageSrc = read('src/features/staff-management/EmployeesPage.tsx');
  assert.match(empPageSrc, /const isInitialLoading = loading && staff\.length === 0;/);
  assert.match(empPageSrc, /isInitialLoading \? 'Loading employees\.\.\.' : t\('staff_no_employees'/);

  const orgPageSrc = read('src/features/staff-management/OrganizationPage.tsx');
  assert.match(orgPageSrc, /reload:\s*reloadStaff/);
  assert.match(orgPageSrc, /Loading \$\{tab\.label\.toLowerCase\(\)\}\.\.\./);
  assert.match(orgPageSrc, /staff-org-tabs/);
  assert.match(orgPageSrc, /Full Profile/);

  const adminSrc = read('src/features/staff-management/attendance/AttendanceAdminViews.tsx');
  assert.match(adminSrc, /Attendance date for branch summary/);
  assert.match(adminSrc, /staff-branch-toolbar/);
  assert.match(adminSrc, /handleDateChange/);
  assert.match(adminSrc, /staff-grid-progress/);
});
