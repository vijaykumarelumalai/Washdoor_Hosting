/// <reference types="node" />

// File: src/__tests__/expensePreview.node.test.ts
// If Node.js type definitions are missing, run:
// npm install --save-dev @types/node

import { test, after } from 'node:test';
import * as assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';

import type { ExpenseDb, ExpenseRecord } from '../features/expenses/expense.types';

type TestModules = {
  'expenseEngine.ts': typeof import('../features/expenses/expenseEngine');
  'expenseService.ts': typeof import('../features/expenses/expenseService');
  'expenseAttachments.ts': typeof import('../features/expenses/expenseAttachments');
};

const root = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../features/expenses'
);

const cache: Partial<TestModules> = {};
const store = new Map<string, string>();

const originalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  'localStorage'
);

const mockStorage: Storage = {
  get length(): number {
    return store.size;
  },

  clear: (): void => {
    store.clear();
  },

  getItem: (key: string): string | null => {
    return store.get(key) ?? null;
  },

  key: (index: number): string | null => {
    return [...store.keys()][index] ?? null;
  },

  removeItem: (key: string): void => {
    store.delete(key);
  },

  setItem: (key: string, value: string): void => {
    store.set(key, value);
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: mockStorage,
});

after(() => {
  if (originalStorage) {
    Object.defineProperty(
      globalThis,
      'localStorage',
      originalStorage
    );
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

// Load expense modules in isolation.
// External application integrations are mocked.

function load<K extends keyof TestModules>(
  file: K
): TestModules[K] {
  const cached = cache[file];

  if (cached) {
    return cached;
  }

  const source = readFileSync(
    join(root, file),
    'utf8'
  );

  const output = ts.transpileModule(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });

  assert.equal(output.diagnostics?.length ?? 0, 0);

  const mod = {
    exports: {} as TestModules[K],
  };

  const mockRequire = (id: string): unknown => {
    if (id === './expenseEngine') {
      return load('expenseEngine.ts');
    }

    if (id === '../../config/businessRules') {
      return {
        getStoredSettings: () => ({
          storeBranch: 'Main Branch',
        }),
      };
    }

    if (id === '../staff-management/attendance/attendanceEngine') {
      return {
        loadAttendanceDbFromStorage: () => ({
          branches: [
            {
              id: 'main_branch',
              name: 'Main Branch',
            },
            {
              id: 'city',
              name: 'City',
            },
          ],
        }),
      };
    }

    throw new Error(`Unexpected dependency: ${id}`);
  };

  new Function(
    'require',
    'module',
    'exports',
    output.outputText
  )(mockRequire, mod, mod.exports);

  cache[file] = mod.exports;

  return mod.exports;
}

const E = load('expenseEngine.ts');
const S = load('expenseService.ts');

const now = new Date(2026, 11, 11, 12);

const actor = S.getActorFromAuth({
  username: 'store',
  roles: ['STAFF'],
  assignedStoreIds: ['main_branch'],
  permissions: [
    'EXPENSE_VIEW',
    'EXPENSE_CREATE',
    'EXPENSE_LOCK',
  ],
});

const admin = S.getActorFromAuth({
  username: 'admin',
  roles: ['ADMIN'],
});

const row = (
  more: Partial<ExpenseRecord> = {}
): ExpenseRecord => ({
  id: 'r',
  date: '2026-12-11',
  storeId: 'main_branch',
  storeName: 'Main Branch',
  scope: 'Store',
  categoryId: 'c_store',
  categoryName: 'Store Expenses',
  subcategoryId: 's_store_rent',
  subcategoryName: 'Rent',
  comments: '',
  paidVia: 'Cash',
  amount: 100,
  status: 'Submitted',
  locked: false,
  createdBy: 'a',
  createdAt: '2026-12-11',
  ...more,
});

// Test 01: TypeScript syntax validation

test(
  'All TypeScript source files transpile without syntax errors',
  () => {
    const files: string[] = readdirSync(root).filter(
      (f: string): boolean => /\.tsx?$/.test(f)
    );

    for (const file of files) {
      const diagnostics = ts.transpileModule(
        readFileSync(join(root, file), 'utf8'),
        {
          fileName: file,
          reportDiagnostics: true,
          compilerOptions: {
            jsx: ts.JsxEmit.ReactJSX,
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.ESNext,
          },
        }
      ).diagnostics;

      assert.equal(
        diagnostics?.length ?? 0,
        0,
        file
      );
    }
  }
);

// Test 02: Five-day expense visibility

test(
  'Five calendar days inclusive, across month boundary',
  () => {
    assert.equal(
      E.earliestReviewDate(now),
      '2026-12-07'
    );

    assert.equal(
      E.earliestReviewDate(new Date(2026, 11, 2)),
      '2026-11-28'
    );

    assert.ok(
      E.canReviewDate(actor, '2026-12-07', now)
    );

    assert.ok(
      !E.canReviewDate(actor, '2026-12-06', now)
    );

    assert.ok(
      !E.canReviewDate(actor, '2026-12-12', now)
    );
  }
);

// Test 03: Date validation

test('Invalid dates rejected', () => {
  assert.ok(!E.validDate('2026-02-30'));
  assert.ok(!E.validDate('2026-1-1'));
  assert.ok(E.validDate('2024-02-29'));
});

// Test 04: Store isolation

test('Store isolation and administrative history', () => {
  assert.ok(E.mayReadExpense(actor, row(), now));

  assert.ok(
    !E.mayReadExpense(
      actor,
      row({ storeId: 'city' }),
      now
    )
  );

  assert.ok(
    !E.mayReadExpense(
      actor,
      row({ scope: 'Business' }),
      now
    )
  );

  assert.ok(
    !E.mayReadExpense(
      actor,
      row({ date: '2026-12-06' }),
      now
    )
  );

  assert.ok(
    E.mayReadExpense(
      admin,
      row({ date: '2026-12-01' }),
      now
    )
  );
});

// Test 05: Unauthorized access

test('Deny unauthenticated and unassigned users', () => {
  assert.ok(!S.getActorFromAuth(null).canView);

  assert.ok(
    !S.getActorFromAuth({
      roles: ['STAFF'],
      permissions: ['EXPENSE_CREATE'],
    }).canCreate
  );

  assert.ok(
    !S.getActorFromAuth({
      roles: ['STAFF'],
      assignedStoreIds: ['main_branch'],
    }).canView
  );
});

// Test 06: Role-based permissions

test(
  'Owner unlock delegation and separate export/lock permissions',
  () => {
    assert.ok(!admin.canUnlock);

    assert.ok(
      S.getActorFromAuth({
        roles: ['OWNER'],
      }).canUnlock
    );

    assert.ok(
      S.getActorFromAuth({
        roles: ['ADMIN'],
        permissions: ['EXPENSE_UNLOCK'],
      }).canUnlock
    );

    assert.ok(
      S.getActorFromAuth({
        roles: ['STORE_OWNER'],
      }).canUnlock
    );

    assert.ok(
      !S.getActorFromAuth({
        roles: ['STAFF'],
        assignedStoreIds: ['main_branch'],
        permissions: ['EXPENSE_CREATE'],
      }).canUnlock
    );

    assert.ok(actor.canLock);
    assert.ok(!actor.canExport);

    assert.ok(
      !S.getActorFromAuth({
        roles: ['STAFF'],
        assignedStoreIds: ['main_branch'],
        permissions: ['EXPENSE_CREATE'],
      }).canLock
    );
  }
);

// Test 07: Expense financial calculations

test(
  'Cash, bank, credit, advance, capital and owner scope separated',
  () => {
    const totals = E.calcTotals([
      row(),

      row({
        id: 'b',
        scope: 'Business',
        amount: 200,
      }),

      row({
        id: 'c',
        paidVia: 'UPI',
        amount: 50,
      }),

      row({
        id: 'd',
        categoryId: 'c_advance',
        categoryName: 'Salary Advance',
        amount: 40,
      }),

      row({
        id: 'e',
        subcategoryId: 's_owner_draw',
        amount: 20,
      }),

      row({
        id: 'f',
        paidVia: 'Credit',
        amount: 10,
      }),

      row({
        id: 'g',
        deletedAt: 'x',
        amount: 999,
      }),
    ]);

    assert.equal(totals.total, 420);
    assert.equal(totals.operating, 360);
    assert.equal(totals.salaryAdvance, 40);
    assert.equal(totals.storeCashOut, 160);
    assert.equal(totals.cashOut, 360);
    assert.equal(totals.bankOut, 50);
    assert.equal(totals.otherOut, 10);
    assert.equal(totals.count, 6);
  }
);

// Test 08: Expense period finalization

test(
  'Period lock applies to new entries and reopening preserves daily lock',
  () => {
    const db = E.seedDb();

    db.periods = [
      {
        id: 'p',
        storeId: 'main_branch',
        from: '2026-12-01',
        to: '2026-12-11',
        finalized: true,
        actor: 'a',
        at: 'now',
      },
    ];

    assert.ok(
      E.isLocked(db, 'main_branch', '2026-12-03')
    );

    assert.ok(
      !E.isLocked(db, 'city', '2026-12-03')
    );

    assert.ok(
      !E.isLocked(db, 'main_branch', '2026-12-12')
    );

    db.closings = [
      {
        id: 'x',
        storeId: 'main_branch',
        storeName: 'Main',
        date: '2026-12-03',
        locked: true,
        audit: [],
      },
    ];

    db.periods[0].finalized = false;

    assert.ok(
      E.isLocked(db, 'main_branch', '2026-12-03')
    );

    assert.ok(
      !E.isLocked(db, 'main_branch', '2026-12-04')
    );
  }
);

// Test 09: Business-level expense protection

test(
  'Business period protects legacy store-linked business records',
  () => {
    const db = E.seedDb();

    db.periods = [
      {
        id: 'p',
        storeId: E.BUSINESS_ID,
        from: '2026-12-01',
        to: '2026-12-11',
        finalized: true,
        actor: 'a',
        at: 'now',
      },
    ];

    assert.ok(
      E.recordLocked(
        db,
        row({ scope: 'Business' })
      )
    );

    assert.ok(!E.recordLocked(db, row()));
  }
);

// Test 10: Soft deletion and audit history

test(
  'Soft deletion and audit fields survive persistence',
  () => {
    const db = E.seedDb();

    db.expenses = [
      row({
        deletedAt: 'x',
        deletionReason: 'duplicate',
        paymentAccount: 'acct',
        payrollPending: true,
      }),
    ];

    const logged = E.log(
      db,
      'a',
      'Expense',
      'Deleted',
      {
        before: 'old',
        after: 'new',
        reason: 'duplicate',
      }
    );

    const normalized = E.normalizeDb(
      JSON.parse(JSON.stringify(logged))
    );

    assert.equal(
      normalized.expenses[0].deletionReason,
      'duplicate'
    );

    assert.equal(
      normalized.expenses[0].paymentAccount,
      'acct'
    );

    assert.ok(
      normalized.expenses[0].payrollPending
    );

    assert.equal(
      normalized.logs[0].before,
      'old'
    );

    assert.equal(
      normalized.logs[0].reason,
      'duplicate'
    );

    assert.ok(
      !E.mayReadExpense(
        admin,
        normalized.expenses[0],
        now
      )
    );
  }
);

// Test 11: Collection duplicate prevention

test(
  'Collection deduplication scoped to store and requires payment date',
  () => {
    const order = {
      order_number: '1',
      store_branch: 'Main Branch',
      payment_received_at: '2026-12-11T10:00:00',
      amount_paid: 100,
      payment_method: 'Cash',
    };

    const collections = S.getOrderCollections([
      order,

      { ...order },

      {
        ...order,
        store_branch: 'City',
      },

      {
        ...order,
        order_number: '2',
        payment_received_at: '',
        created_at: '2026-12-11',
      },

      {
        ...order,
        order_number: '3',
        store_branch: '',
      },
    ]);

    assert.equal(collections.length, 2);

    assert.equal(
      collections.reduce(
        (
          total: number,
          item: { amount: number }
        ): number => total + item.amount,
        0
      ),
      200
    );
  }
);

// Test 12: Active employee salary advance filtering

test(
  'Active payroll employees only, stable identity and store filter',
  () => {
    store.set(
      'washdoor_payroll_v1',
      JSON.stringify({
        employees: [
          {
            id: 'e1',
            code: 'A',
            name: 'Arun',
            branch: 'Main Branch',
            status: 'Active',
          },
          {
            id: 'e2',
            code: 'B',
            name: 'Other',
            branch: 'Main Branch',
            status: 'Inactive',
          },
          {
            id: 'e3',
            code: 'C',
            name: 'City',
            branch: 'City',
            status: 'Active',
          },
        ],
      })
    );

    assert.deepEqual(
      S.getEmployeesForAdvances('main_branch').map(
        (employee: { id: string }): string =>
          employee.id
      ),
      ['e1']
    );
  }
);

// Test 13: Preserve original expense storage

test(
  'Preview expense storage never overwrites original key',
  () => {
    store.set('washdoor_expenses_v1', 'legacy');

    const db = E.seedDb();

    E.saveDb(db);

    assert.equal(
      store.get('washdoor_expenses_v1'),
      'legacy'
    );

    assert.equal(
      E.loadDb().expenses.length,
      0
    );
  }
);

// Test 14: Attachment metadata persistence

test(
  'Attachment metadata survives normalization and legacy dataUrl is preserved',
  () => {
    const db = E.normalizeDb({
      expenses: [
        row({
          attachment: {
            id: 'att_1',
            name: 'bill.pdf',
            type: 'application/pdf',
            size: 1234,
          },
        }),

        row({
          id: 'legacy',
          attachment: {
            id: '',
            name: 'old.pdf',
            type: 'application/pdf',
            size: 10,
            dataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
          },
        }),
      ],
    });

    assert.equal(db.expenses[0].attachment?.id, 'att_1');
    assert.equal(db.expenses[0].attachment?.name, 'bill.pdf');
    assert.equal(db.expenses[0].attachment?.dataUrl, undefined);

    assert.equal(
      db.expenses[1].attachment?.dataUrl,
      'data:application/pdf;base64,JVBERi0xLjQ='
    );
  }
);

// Test 15: Attachment validation

test(
  'Attachment validation enforces type, signature and 5 MB limit',
  async () => {
    const A = load('expenseAttachments.ts');

    const pdf = new File(
      [new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34])],
      'bill.pdf',
      { type: 'application/pdf' }
    );

    await A.validateAttachment(pdf);

    const spoofed = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      'bill.pdf',
      { type: 'application/pdf' }
    );

    await assert.rejects(
      () => A.validateAttachment(spoofed),
      /does not match/
    );

    const oversized = new File(
      [new Uint8Array(A.MAX_ATTACHMENT_BYTES + 1)],
      'big.pdf',
      { type: 'application/pdf' }
    );

    await assert.rejects(
      () => A.validateAttachment(oversized),
      /5 MB/
    );

    const wrongType = new File(
      [new Uint8Array([1, 2, 3])],
      'bill.txt',
      { type: 'text/plain' }
    );

    await assert.rejects(
      () => A.validateAttachment(wrongType),
      /Only PDF/
    );
  }
);

// Test 16: Legacy attachment migration safety

test(
  'Legacy dataUrl conversion and migration merge are idempotent',
  async () => {
    const A = load('expenseAttachments.ts');

    const blob = A.dataUrlToBlob(
      'data:text/plain;base64,aGVsbG8='
    );

    assert.equal(blob.type, 'text/plain');
    assert.equal(await blob.text(), 'hello');

    const db: ExpenseDb = {
      ...E.seedDb(),
      expenses: [
        row({
          attachment: {
            id: '',
            name: 'old.pdf',
            type: 'application/pdf',
            size: 4,
            dataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
          },
        }),
      ],
    };

    assert.equal(await A.migrateLegacyAttachments(db), db);

    const migrated: ExpenseDb = {
      ...db,
      expenses: [
        {
          ...db.expenses[0],
          attachment: {
            id: 'att_legacy_r',
            name: 'old.pdf',
            type: 'application/pdf',
            size: 4,
          },
        },
      ],
    };

    const merged = A.mergeMigratedAttachments(db, migrated);

    assert.equal(
      merged.expenses[0].attachment?.id,
      'att_legacy_r'
    );

    assert.equal(
      merged.expenses[0].attachment?.dataUrl,
      undefined
    );

    assert.equal(
      A.mergeMigratedAttachments(merged, migrated),
      merged
    );
  }
);
