import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiClient } from '../services/api/apiClient.ts';
import {
  createCategory,
  createExpense,
  createSubcategory,
  deleteCategory,
  deleteExpense,
  deleteExpenseAttachment,
  deleteSubcategory,
  finalizePeriod,
  getClosingAudit,
  getClosingSummary,
  getExpense,
  getExpenseAttachmentMetadata,
  getExpenseDashboard,
  getExpenseReportSummary,
  getPaymentMethods,
  listAdvanceEmployees,
  listCategories,
  listExpenseActivity,
  listExpenseAttachments,
  listExpenses,
  listPeriods,
  listSubcategories,
  lockClosing,
  reopenPeriod,
  syncExpenseToPayroll,
  syncPeriodExpensesToPayroll,
  unlockClosing,
  updateCategory,
  updateExpense,
  updateSubcategory,
  uploadExpenseAttachment,
  type AdvanceEmployeeDto,
  type ExpenseActivityDto,
  type ExpenseCategoryDto,
  type ExpenseDto,
  type ExpenseSubcategoryDto,
} from '../services/expenseApiService.ts';
import {
  buildExpenseRequest,
  BUSINESS_SCOPE_ID,
  clampDateNotFuture,
  computeEmployeeMonthlyLop,
  computeExpenseStats,
  deriveActivityAction,
  deriveActivityModule,
  extractExpenseApiError,
  getExpensePermissionsFromAuth,
  mapActivityDtoToViewModel,
  mapExpenseDtoToViewModel,
  resolveEmployeePerDayRate,
  updateDateRangeFrom,
  updateDateRangeTo,
  upsertMasterById,
  validateAttachmentFile,
  validateExpenseDateRange,
} from '../features/expenses/expenseMappers.ts';
import {
  buildExpenseReportPdfRows,
  buildExpenseReportTable,
} from '../features/expenses/expenseReportExport.ts';

test('expenseApiService targets exact Spring Boot REST endpoints and query params', async t => {
  const calls: { method: string; url: string; body?: unknown }[] = [];

  t.mock.method(apiClient, 'get', async (url: string) => {
    calls.push({ method: 'GET', url });
    if (url.includes('/payment-methods')) return ['Cash', 'UPI'];
    if (url.includes('/activity')) {
      return { items: [], pageNumber: 0, pageSize: 20, totalCount: 0, totalPages: 0 };
    }
    if (url.includes('/closings?')) return { date: '2026-12-21', locked: false, count: 0 };
    if (url.includes('/dashboard')) return { date: '2026-12-21', totalExpenses: 0 };
    if (url.includes('/reports/summary')) return { totalAmount: 0, byCategory: [], byPaymentMethod: [], byBranch: [] };
    if (url.includes('/attachment/metadata')) return { id: 'att-1', expenseId: 'exp-1', fileName: 'receipt.pdf' };
    if (url.endsWith('/expenses/exp-1')) return { id: 'exp-1', version: 2 };
    return [];
  });

  t.mock.method(apiClient, 'post', async (url: string, body?: unknown) => {
    calls.push({ method: 'POST', url, body });
    if (url.includes('/expenses/payroll-sync?')) return [];
    return { id: 'created-1', version: 0 };
  });

  t.mock.method(apiClient, 'put', async (url: string, body?: unknown) => {
    calls.push({ method: 'PUT', url, body });
    return { id: 'exp-1', version: 3 };
  });

  t.mock.method(apiClient, 'delete', async (url: string) => {
    calls.push({ method: 'DELETE', url });
    return undefined;
  });

  await listExpenses({
    from: '2026-12-01',
    to: '2026-12-21',
    branchId: 'branch-1',
    scope: 'Store',
    categoryId: 'cat-1',
    subcategoryId: 'sub-1',
    paidVia: 'Cash',
    status: 'Submitted',
    q: 'soap',
  });
  await getExpense('exp-1');
  await getPaymentMethods();
  await createExpense({
    expenseDate: '2026-12-21',
    scope: 'Business',
    branchId: null,
    categoryId: 'cat-1',
    subcategoryId: 'sub-1',
    employeeId: null,
    paidVia: 'Cash',
    paymentAccount: 'Main Bank',
    amount: 450,
    comments: 'Detergent',
    status: 'Submitted',
  });
  await updateExpense('exp-1', {
    expenseDate: '2026-12-21',
    scope: 'Store',
    branchId: 'branch-1',
    categoryId: 'cat-1',
    subcategoryId: 'sub-1',
    employeeId: null,
    paidVia: 'UPI',
    paymentAccount: null,
    amount: 500,
    comments: 'Updated',
    status: 'Submitted',
    version: 2,
  });
  await deleteExpense('exp-1', 'Duplicate entry');
  await listAdvanceEmployees('branch-1');
  const progressEvents: number[] = [];
  await uploadExpenseAttachment('exp-1', new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' }), p => {
    progressEvents.push(p);
  });
  await listExpenseAttachments();
  await getExpenseAttachmentMetadata('exp-1');
  await deleteExpenseAttachment('exp-1');
  await syncExpenseToPayroll('exp-1');
  await syncPeriodExpensesToPayroll('period-1');

  await listCategories(true);
  await createCategory({ name: 'Utilities', code: 'UTL', active: true, advance: false });
  await updateCategory('cat-1', { name: 'Utilities Updated', active: true, advance: false });
  await deleteCategory('cat-1');

  await listSubcategories({ categoryId: 'cat-1', active: true });
  await createSubcategory({ categoryId: 'cat-1', name: 'Electricity', active: true, capital: false });
  await updateSubcategory('sub-1', { categoryId: 'cat-1', name: 'Power', active: true, capital: false });
  await deleteSubcategory('sub-1');

  await getClosingSummary({ branchId: 'branch-1', date: '2026-12-21' });
  await lockClosing({ branchId: null, date: '2026-12-21', reason: 'EOD' });
  await unlockClosing({ branchId: null, date: '2026-12-21', reason: 'Fix typo' });
  await getClosingAudit('closing-1');

  await listPeriods('branch-1');
  await finalizePeriod({ branchId: 'branch-1', periodFrom: '2026-12-01', periodTo: '2026-12-15' });
  await reopenPeriod('period-1', 'Audit adjustment');

  await getExpenseDashboard({ date: '2026-12-21', branchId: 'branch-1' });
  await getExpenseReportSummary({ from: '2026-12-01', to: '2026-12-21', branchId: 'branch-1' });
  await listExpenseActivity({ kind: 'Expense', page: 0, size: 20, q: 'created' });

  const findCall = (method: string, prefix: string) =>
    calls.find(c => c.method === method && c.url.startsWith(prefix));

  assert.ok(findCall('GET', '/expenses/expenses?from=2026-12-01&to=2026-12-21&branchId=branch-1'));
  assert.ok(findCall('GET', '/expenses/expenses/exp-1'));
  assert.ok(findCall('GET', '/expenses/expenses/payment-methods'));
  assert.ok(findCall('POST', '/expenses/expenses'));
  const putCall = findCall('PUT', '/expenses/expenses/exp-1');
  assert.ok(putCall);
  assert.equal((putCall.body as { version: number }).version, 2);
  assert.ok(findCall('DELETE', '/expenses/expenses/exp-1?reason=Duplicate+entry'));
  assert.ok(findCall('GET', '/expenses/expenses/advance-employees?branchId=branch-1'));
  const uploadCall = findCall('POST', '/expenses/expenses/exp-1/attachment');
  assert.ok(uploadCall);
  assert.ok(uploadCall.body instanceof FormData);
  assert.deepEqual(progressEvents, [100]);
  assert.ok(findCall('GET', '/expenses/expenses/attachments'));
  assert.ok(findCall('GET', '/expenses/expenses/exp-1/attachment/metadata'));
  assert.ok(findCall('DELETE', '/expenses/expenses/exp-1/attachment'));
  assert.ok(findCall('POST', '/expenses/expenses/exp-1/payroll-sync'));
  assert.ok(findCall('POST', '/expenses/expenses/payroll-sync?periodId=period-1'));
  assert.ok(findCall('GET', '/expenses/categories?active=true'));
  assert.ok(findCall('POST', '/expenses/categories'));
  assert.ok(findCall('PUT', '/expenses/categories/cat-1'));
  assert.ok(findCall('DELETE', '/expenses/categories/cat-1'));
  assert.ok(findCall('GET', '/expenses/subcategories?categoryId=cat-1&active=true'));
  assert.ok(findCall('POST', '/expenses/subcategories'));
  assert.ok(findCall('PUT', '/expenses/subcategories/sub-1'));
  assert.ok(findCall('DELETE', '/expenses/subcategories/sub-1'));
  assert.ok(findCall('GET', '/expenses/closings?branchId=branch-1&date=2026-12-21'));
  assert.ok(findCall('POST', '/expenses/closings/lock'));
  assert.ok(findCall('POST', '/expenses/closings/unlock'));
  assert.ok(findCall('GET', '/expenses/closings/closing-1/audit'));
  assert.ok(findCall('GET', '/expenses/periods?branchId=branch-1'));
  assert.ok(findCall('POST', '/expenses/periods/finalize'));
  assert.ok(findCall('POST', '/expenses/periods/period-1/reopen'));
  assert.ok(findCall('GET', '/expenses/dashboard?date=2026-12-21&branchId=branch-1'));
  assert.ok(findCall('GET', '/expenses/reports/summary?from=2026-12-01&to=2026-12-21&branchId=branch-1'));
  assert.ok(findCall('GET', '/expenses/activity?kind=Expense&page=0&size=20&q=created'));
  mock.restoreAll();
});

test('getExpensePermissionsFromAuth enforces Spring Boot Permissions.Expenses.* and store scopes', () => {
  const unauth = getExpensePermissionsFromAuth(null);
  assert.equal(unauth.canRead, false);
  assert.equal(unauth.canCreate, false);

  const readerOnly = getExpensePermissionsFromAuth({
    id: 'u1',
    username: 'viewer',
    roles: ['STAFF'],
    permissions: ['Permissions.Expenses.Read'],
    authorizedStoreIds: ['store-1'],
  });
  assert.equal(readerOnly.canRead, true);
  assert.equal(readerOnly.canCreate, false);
  assert.equal(readerOnly.canUpdate, false);
  assert.equal(readerOnly.canDelete, false);
  assert.equal(readerOnly.canLock, false);
  assert.equal(readerOnly.canExport, true);
  assert.deepEqual(readerOnly.allowedStoreIds, ['store-1']);

  const updater = getExpensePermissionsFromAuth({
    id: 'u2',
    username: 'manager',
    roles: ['MANAGER'],
    permissions: ['Permissions.Expenses.Read', 'Permissions.Expenses.Create', 'Permissions.Expenses.Update'],
    authorizedStoreIds: ['store-1'],
  });
  assert.equal(updater.canCreate, true);
  assert.equal(updater.canUpdate, true);
  assert.equal(updater.canDelete, false);
  assert.equal(updater.canLock, true);
  assert.equal(updater.canUnlock, true);
  assert.equal(updater.canCreateBusiness, false);

  const admin = getExpensePermissionsFromAuth({
    id: 'u3',
    username: 'owner',
    roles: ['ADMIN'],
    permissions: ['Permissions.All'],
  });
  assert.equal(admin.isAdmin, true);
  assert.equal(admin.canCreateBusiness, true);
  assert.equal(admin.canDelete, true);
  assert.equal(admin.canFinalize, true);
});

test('buildExpenseRequest & mapExpenseDtoToViewModel validate Business/Store, Salary Advance, and optimistic version', () => {
  const catNormal: ExpenseCategoryDto = { id: 'cat-op', code: 'OP', name: 'Supplies', active: true, advance: false };
  const catAdv: ExpenseCategoryDto = { id: 'cat-adv', code: 'ADV', name: 'Salary Advance', active: true, advance: true };
  const subNormal: ExpenseSubcategoryDto = { id: 'sub-det', categoryId: 'cat-op', code: 'DET', name: 'Detergent', active: true, capital: false, employeeId: null };
  const emp: AdvanceEmployeeDto = { id: 'emp-1', code: 'EMP01', name: 'Ravi', branchId: 'branch-1', status: 'Active' };

  const cats = new Map([catNormal, catAdv].map(c => [c.id, c]));
  const subs = new Map([[subNormal.id, subNormal]]);
  const emps = new Map([[emp.id, emp]]);

  const badStore = buildExpenseRequest(
    {
      expenseDate: '2026-12-21',
      scope: 'Store',
      branchId: BUSINESS_SCOPE_ID,
      categoryId: catNormal.id,
      subcategoryId: subNormal.id,
      employeeId: '',
      paidVia: 'Cash',
      paymentAccount: '',
      amount: '100',
      comments: '',
      status: 'Submitted',
    },
    cats,
    subs,
  );
  assert.ok(badStore.error);

  const validBusiness = buildExpenseRequest(
    {
      expenseDate: '2026-12-21',
      scope: 'Business',
      branchId: '',
      categoryId: catAdv.id,
      subcategoryId: '',
      employeeId: emp.id,
      paidVia: 'UPI',
      paymentAccount: 'Corp HDFC',
      amount: '2500.567',
      comments: 'Festival advance',
      status: 'Draft',
      version: 4,
    },
    cats,
    subs,
    { isEdit: true },
  );
  assert.equal(validBusiness.error, undefined);
  assert.equal(validBusiness.payload?.branchId, null);
  assert.equal(validBusiness.payload?.subcategoryId, null);
  assert.equal(validBusiness.payload?.employeeId, emp.id);
  assert.equal(validBusiness.payload?.amount, 2500.57);
  assert.equal(validBusiness.payload?.version, 4);

  const dto: ExpenseDto = {
    id: 'e-1',
    expenseDate: '2026-12-21',
    scope: 'Business',
    branchId: null,
    categoryId: catAdv.id,
    subcategoryId: null,
    employeeId: emp.id,
    paidVia: 'Cash',
    paymentAccount: 'Owner Cash',
    amount: 1500,
    comments: 'Advance note',
    status: 'Submitted',
    locked: true,
    payrollPending: true,
    payrollSyncStatus: 'Pending',
    version: 2,
  };
  const vm = mapExpenseDtoToViewModel(dto, {
    storesById: new Map(),
    categoriesById: cats,
    subcategoriesById: subs,
    employeesById: emps,
  });
  assert.equal(vm.storeName, 'Business / Owner');
  assert.equal(vm.subcategoryName, 'Ravi (EMP01)');
  assert.equal(vm.status, 'Locked');
  assert.equal(vm.advance, true);
  assert.equal(vm.version, 2);

  const stats = computeExpenseStats([
    vm,
    {
      ...vm,
      id: 'e-2',
      advance: false,
      capital: false,
      scope: 'Store',
      paidVia: 'Bank Transfer',
      amount: 700,
    },
  ]);
  assert.equal(stats.salaryAdvance, 1500);
  assert.equal(stats.operating, 700);
  assert.equal(stats.cashOut, 1500);
  assert.equal(stats.bankOut, 700);
});

test('extractExpenseApiError distinguishes 409 closing lock, 409 version conflict, and 400 field errors', () => {
  const lockedErr = extractExpenseApiError(
    {
      status: 409,
      data: {
        status: 409,
        title: 'Conflict',
        detail: 'Expense cannot be modified because the daily closing is locked.',
      },
    },
    'fallback',
  );
  assert.equal(lockedErr.isConflict, true);
  assert.equal(lockedErr.isClosingLocked, true);
  assert.equal(lockedErr.isVersionConflict, false);

  const versionErr = extractExpenseApiError(
    {
      status: 409,
      data: {
        status: 409,
        title: 'Optimistic Lock Conflict',
        detail: 'Stale expense version supplied; record was modified by another user.',
      },
    },
    'fallback',
  );
  assert.equal(versionErr.isConflict, true);
  assert.equal(versionErr.isVersionConflict, true);
  assert.equal(versionErr.isClosingLocked, false);

  const valErr = extractExpenseApiError(
    {
      status: 400,
      data: {
        status: 400,
        title: 'Validation Error',
        detail: 'Subcategory not found',
        errors: {
          subcategoryId: ['No active non-deleted subcategory found'],
        },
      },
    },
    'fallback',
  );
  assert.match(valErr.message, /Subcategory not found/);
  assert.match(valErr.message, /subcategoryId/);
});

test('validateAttachmentFile enforces allowed types and 5 MB limit', () => {
  const okPdf = new File(['%PDF-1.4'], 'bill.pdf', { type: 'application/pdf' });
  assert.equal(validateAttachmentFile(okPdf), null);

  const badExt = new File(['<script/>'], 'bad.html', { type: 'text/html' });
  assert.ok(validateAttachmentFile(badExt));

  const empty = new File([], 'empty.png', { type: 'image/png' });
  assert.ok(validateAttachmentFile(empty));
});

test('mapActivityDtoToViewModel formats actor, action, module, store, description, date, time and reason', () => {
  const storesById = new Map([
    ['store-1', { id: 'store-1', name: 'Main Branch', active: true }],
  ]);

  const dto: ExpenseActivityDto = {
    id: 'act-1',
    kind: 'DailyClosing',
    text: 'Unlocked DailyClosing (2026-12-21)',
    branchId: 'store-1',
    logDate: '2026-12-21',
    expenseId: null,
    reason: 'Audit correction',
    createdAt: '2026-12-21T08:15:30Z',
    createdBy: 'admin@cleancode.com',
  };

  const vm = mapActivityDtoToViewModel(dto, storesById);
  assert.equal(vm.actor, 'admin@cleancode.com');
  assert.equal(vm.action, 'Unlocked');
  assert.equal(vm.moduleLabel, 'Daily Closing');
  assert.equal(vm.category, 'DailyClosing');
  assert.equal(vm.storeName, 'Main Branch');
  assert.equal(vm.isoDate, '2026-12-21');
  assert.equal(vm.dateLabel, '21/12/2026');
  assert.notEqual(vm.timeLabel, '-');
  assert.equal(vm.text, 'Unlocked DailyClosing (2026-12-21)');
  assert.equal(vm.reason, 'Audit correction');

  const fallbackVm = mapActivityDtoToViewModel(
    {
      id: 'act-2',
      kind: 'ExpenseAttachment',
      text: 'Uploaded ExpenseAttachment (receipt.pdf)',
      branchId: null,
      logDate: null,
      expenseId: 'exp-1',
      reason: null,
      createdAt: '2026-12-21T09:00:00Z',
      createdBy: '',
    },
    storesById,
  );
  assert.equal(fallbackVm.actor, 'System');
  assert.equal(fallbackVm.action, 'Uploaded');
  assert.equal(fallbackVm.moduleLabel, 'Attachment');
  assert.equal(fallbackVm.storeName, 'Business / Global');
  assert.match(fallbackVm.dateLabel, /\d{2}\/\d{2}\/2026/);
  assert.equal(deriveActivityAction('Reopened ExpensePeriod'), 'Reopened');
  assert.equal(deriveActivityAction('Finalized ExpensePeriod'), 'Finalized');
  assert.equal(deriveActivityModule('ExpensePayrollSync'), 'Payroll Sync');
});

test('Expense Reports provides Excel (.xlsx) and PDF (.pdf) export helpers and aligned filter UI', () => {
  const storesById = new Map<string, { id: string; name: string }>([
    ['store-1', { id: 'store-1', name: 'Arakonam Branch' }],
  ]);
  const categoriesById = new Map<string, { id: string; name: string; code: string | null; isSalaryAdvance: boolean }>([
    ['cat-1', { id: 'cat-1', name: 'Utilities', code: 'UTIL', isSalaryAdvance: false }],
  ]);
  const subcategoriesById = new Map<string, { id: string; categoryId: string; name: string; isCapitalExpense: boolean }>([
    ['sub-1', { id: 'sub-1', categoryId: 'cat-1', name: 'Electricity', isCapitalExpense: false }],
  ]);
  const mapped = mapExpenseDtoToViewModel(
    {
      id: 'exp-101',
      expenseDate: '2026-12-16',
      scope: 'Store',
      branchId: 'store-1',
      categoryId: 'cat-1',
      subcategoryId: 'sub-1',
      employeeId: null,
      paidVia: 'UPI',
      paymentAccount: 'Primary UPI',
      amount: 5112,
      comments: 'EB bill',
      status: 'Submitted',
      locked: false,
      payrollPending: false,
      payrollSyncStatus: null,
      version: 1,
      createdAt: '2026-12-16T09:00:00Z',
    },
    {
      storesById: storesById as never,
      categoriesById: categoriesById as never,
      subcategoriesById: subcategoriesById as never,
      employeesById: new Map(),
      attachmentsByExpenseId: new Map(),
    },
  );

  const visibleHead = ['Date', 'Store', 'Scope', 'Category', 'Subcategory', 'Amount', 'Paid Via', 'Status'];
  const identityFilter = <T,>(rows: readonly (readonly T[])[]): T[][] => rows.map(r => [...r]);

  const excelTbl = buildExpenseReportTable([mapped], visibleHead, identityFilter);
  assert.equal(excelTbl.head[5], 'Amount (₹)');
  assert.equal(excelTbl.rows[0][1], 'Arakonam Branch');
  assert.equal(excelTbl.rows[0][5], 5112);

  const pdfTbl = buildExpenseReportPdfRows([mapped], visibleHead, identityFilter);
  assert.equal(pdfTbl.head[5], 'Amount (Rs.)');
  assert.match(String(pdfTbl.rows[0][5]), /5,112/);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/expenses.css'), 'utf8');

  assert.match(pageSrc, /exportExpenseReportExcel/);
  assert.match(pageSrc, /exportExpenseReportPdf/);
  assert.match(pageSrc, />Export Excel<\/span>/);
  assert.match(pageSrc, />Export PDF<\/span>/);
  assert.match(pageSrc, /className="exp-report-filter-card no-print"/);
  assert.match(cssSrc, /\.exp-root \.exp-report-filter-row\s*\{/);
  assert.match(cssSrc, /\.exp-root button\.mini\.exp-report-btn\s*\{[^}]*height:\s*36px;/);
});

test('computeExpenseStats separates Store vs Business/Owner expenses and Cash/Bank outflows unambiguously', () => {
  const mk = (overrides: Partial<Parameters<typeof mapExpenseDtoToViewModel>[0]>) =>
    mapExpenseDtoToViewModel(
      {
        id: overrides.id ?? 'e1',
        expenseDate: '2026-12-16',
        scope: overrides.scope ?? 'Store',
        branchId: overrides.scope === 'Business' ? null : 'store-1',
        categoryId: overrides.categoryId ?? 'cat-op',
        subcategoryId: null,
        employeeId: null,
        paidVia: overrides.paidVia ?? 'UPI',
        paymentAccount: 'Primary',
        amount: overrides.amount ?? 1000,
        comments: '',
        status: 'Submitted',
        locked: false,
        payrollPending: false,
        payrollSyncStatus: null,
        version: 1,
        createdAt: '2026-12-16T09:00:00Z',
      },
      {
        storesById: new Map([['store-1', { id: 'store-1', name: 'City Centre' }]]) as never,
        categoriesById: new Map([
          ['cat-op', { id: 'cat-op', name: 'Utilities', code: 'UT', advance: false }],
          ['cat-adv', { id: 'cat-adv', name: 'Salary Advance', code: 'ADV', advance: true }],
        ]) as never,
        subcategoriesById: new Map(),
        employeesById: new Map(),
        attachmentsByExpenseId: new Map(),
      },
    );

  const stats = computeExpenseStats([
    mk({ id: 's1', scope: 'Store', paidVia: 'UPI', amount: 6112 }),
    mk({ id: 'b1', scope: 'Business', paidVia: 'Cash', amount: 10000 }),
    mk({ id: 's2', scope: 'Store', categoryId: 'cat-adv', paidVia: 'Cash', amount: 2000 }),
  ]);

  assert.equal(stats.storeOperating, 6112);
  assert.equal(stats.businessOperating, 10000);
  assert.equal(stats.businessTotal, 10000);
  assert.equal(stats.salaryAdvance, 2000);
  assert.equal(stats.storeCashOut, 2000);
  assert.equal(stats.storeBankOut, 6112);
  assert.equal(stats.businessCashOut, 10000);
  assert.equal(stats.businessBankOut, 0);
  assert.equal(stats.cashOut, 12000);
  assert.equal(stats.bankOut, 6112);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');
  assert.match(pageSrc, /label="Store Operating Expenses"/);
  assert.match(pageSrc, /label="Business \/ Owner Expenses"/);
  assert.match(pageSrc, /Store Cash & Bank Outflow/);
  assert.match(pageSrc, /Owner Cash & Bank Outflow/);
});

test('Expenses Activity History column filter captures currentTarget synchronously and ColumnFilterPopover guards null anchorEl', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');
  const filterSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/expenseFilters.tsx'), 'utf8');

  assert.doesNotMatch(
    pageSrc,
    /setOpenActColFilter\(\s*prev\s*=>[\s\S]{0,120}ev\.currentTarget/,
    'ev.currentTarget must be captured before setOpenActColFilter functional updater'
  );
  assert.match(pageSrc, /const btn = ev\.currentTarget;\s*setOpenActColFilter/);
  assert.match(filterSrc, /anchorEl\?\.getBoundingClientRect\?\.\(\)/);
});

test('Add Expense allows optional subcategory and renders fields in recommended order', () => {
  const catNormal: ExpenseCategoryDto = { id: 'cat-op', code: 'OP', name: 'Supplies', active: true, advance: false };
  const subNormal: ExpenseSubcategoryDto = { id: 'sub-det', categoryId: 'cat-op', code: 'DET', name: 'Detergent', active: true, capital: false, employeeId: null };
  const cats = new Map([[catNormal.id, catNormal]]);
  const subs = new Map([[subNormal.id, subNormal]]);

  const withoutSub = buildExpenseRequest(
    {
      expenseDate: '2026-12-26',
      scope: 'Store',
      branchId: 'store-1',
      categoryId: catNormal.id,
      subcategoryId: '',
      employeeId: '',
      paidVia: 'Cash',
      paymentAccount: '',
      amount: '500',
      comments: 'No subcategory',
      status: 'Submitted',
    },
    cats,
    subs,
  );
  assert.equal(withoutSub.error, undefined);
  assert.equal(withoutSub.payload?.subcategoryId, null);

  const mismatchedSub = buildExpenseRequest(
    {
      expenseDate: '2026-12-26',
      scope: 'Store',
      branchId: 'store-1',
      categoryId: 'cat-other',
      subcategoryId: subNormal.id,
      employeeId: '',
      paidVia: 'Cash',
      paymentAccount: '',
      amount: '500',
      comments: '',
      status: 'Submitted',
    },
    new Map([[catNormal.id, catNormal], ['cat-other', { id: 'cat-other', code: 'OT', name: 'Other', active: true, advance: false }]]),
    subs,
  );
  assert.equal(mismatchedSub.error, 'Selected subcategory does not belong to the chosen category.');

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');
  const addSectionMatch = pageSrc.match(/<section className="exp-add-card"[\s\S]*?<\/section>/);
  assert.ok(addSectionMatch, 'Add Expense section should exist');
  const addSection = addSectionMatch[0];

  assert.doesNotMatch(addSection, /'Subcategory'\}\s*<span className="exp-req">/);
  assert.match(
    addSection,
    /Expense Scope[\s\S]*?>Date\s*<span[\s\S]*?>Store\s*<span[\s\S]*?>Expense Category\s*<span[\s\S]*?'Subcategory'[\s\S]*?>Amount \([\s\S]*?>Mode of Payment\s*<span[\s\S]*?renderInlineStatusField\([\s\S]*?>Comments \/ Notes<[\s\S]*?>Attachment<[\s\S]*?\+ Add Expense/,
  );
});

test('Category Management checkboxes preserve checked visual state on hover/focus and sync edit state on toggle', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const washdoorCss = fs.readFileSync(path.resolve(__dirname, '../styles/washdoor.css'), 'utf8');
  const expensesCss = fs.readFileSync(path.resolve(__dirname, '../features/expenses/expenses.css'), 'utf8');
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');

  assert.match(
    washdoorCss,
    /\[data-theme="light"\] input:not\(\.toolbar-search-input\):not\(\.pos-search-input\):not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):hover/,
  );
  assert.match(
    washdoorCss,
    /\[data-theme="light"\] input:not\(\.toolbar-search-input\):not\(\.pos-search-input\):not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):focus/,
  );
  assert.match(
    washdoorCss,
    /body\.light-theme input:not\(\.toolbar-search-input\):not\(\.pos-search-input\):not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):focus/,
  );

  assert.doesNotMatch(expensesCss, /var\(--line2\)/);
  assert.match(
    expensesCss,
    /\.exp-root \.exp-check input\[type='checkbox'\][\s\S]*?border:\s*1\.5px solid #94a3b8 !important/,
  );
  assert.match(
    expensesCss,
    /\.exp-root \.exp-check input\[type='checkbox'\]:checked:focus[\s\S]*?background-color:\s*var\(--brand,\s*#2563eb\)\s*!important/,
  );
  assert.match(
    expensesCss,
    /\.exp-root \.exp-check input\[type='checkbox'\]:checked:hover[\s\S]*?background-image:\s*url\(/,
  );

  const catSectionMatch = pageSrc.match(/title="Category Management"[\s\S]*?title="Subcategory Management"/);
  assert.ok(catSectionMatch, 'Category Management section should exist');
  assert.match(
    catSectionMatch[0],
    /New category name[\s\S]*?Code \(optional\)[\s\S]*?>Active<[\s\S]*?>Salary Advance</,
  );

  assert.match(pageSrc, /setCatActive\(Boolean\(c\.active\)\);\s*setCatAdvance\(Boolean\(c\.advance\)\);/);
  assert.match(pageSrc, /setSubActive\(Boolean\(s\.active\)\);\s*setSubCapital\(Boolean\(s\.capital\)\);/);
  assert.match(pageSrc, /if \(editCatId === c\.id\)\s*\{\s*setCatActive\(nextCat\.active\);/);
  assert.match(pageSrc, /if \(editSubId === s\.id\)\s*\{\s*setSubActive\(nextSub\.active\);/);
});

test('Salary Advance computes monthly live Attendance LOP reference and renders read-only field only for Salary Advance', () => {
  const leaveTypes = [
    { id: 'lt-paid', name: 'Casual Leave', annualDays: 12, isPaid: true },
    { id: 'lt-unpaid', name: 'Unpaid Leave', annualDays: 30, isPaid: false },
  ];

  // Monthly employee: 15000 / 26 = 576.9231/day
  const monthlyComp = { employeeId: 'emp-2', salaryType: 'monthly', baseSalary: 15000, version: 1 };
  const payRules = { monthDays: 26, weekDays: 6, hoursPerDay: 8 };

  const monthlyLop = computeEmployeeMonthlyLop({
    employeeId: 'EMP-2',
    month: '2026-12',
    records: [
      { id: 'r1', employeeId: 'emp-2', workDate: '2026-12-03', status: 'Absent' },
      // Overlapping with unpaid leave below: must not double-count
      { id: 'r2', employeeId: 'emp-2', workDate: '2026-12-10', status: 'Absent' },
      // Paid leave on 2026-12-15 overrides Absent
      { id: 'r3', employeeId: 'emp-2', workDate: '2026-12-15', status: 'Absent' },
      { id: 'r4', employeeId: 'emp-2', workDate: '2026-12-18', status: 'Present' },
      // Other month record ignored
      { id: 'r5', employeeId: 'emp-2', workDate: '2026-11-25', status: 'Absent' },
    ],
    matrix: {
      month: '2026-12',
      dates: ['2026-12-03', '2026-12-10', '2026-12-18', '2026-12-20'],
      employeeStatuses: {
        'emp-2': {
          '2026-12-03': 'Absent',
          '2026-12-18': 'Present',
          '2026-12-20': 'Present',
        },
      },
    },
    leaves: [
      { id: 'l1', employeeId: 'emp-2', leaveTypeId: 'lt-unpaid', fromDate: '2026-12-10', toDate: '2026-12-10', status: 'Approved' },
      { id: 'l2', employeeId: 'emp-2', leaveTypeId: 'lt-paid', fromDate: '2026-12-15', toDate: '2026-12-15', status: 'Approved' },
      // Pending leave must not count as LOP
      { id: 'l3', employeeId: 'emp-2', leaveTypeId: 'lt-unpaid', fromDate: '2026-12-22', toDate: '2026-12-23', status: 'Pending' },
    ],
    leaveTypes,
    compensation: monthlyComp,
    payRules,
  });

  assert.equal(monthlyLop.absentDays, 1);
  assert.equal(monthlyLop.unpaidLeaveDays, 1);
  assert.equal(monthlyLop.lopDays, 2);
  assert.equal(monthlyLop.lopAmount, 1153.85);
  assert.equal(monthlyLop.displayText, '2 days / ₹1,153.85');

  // Weekly and daily rates
  assert.equal(
    resolveEmployeePerDayRate({ employeeId: 'e3', salaryType: 'weekly', baseSalary: 3000, weekWorkingDaysDivisor: 6, version: 1 }, payRules),
    500,
  );
  assert.equal(
    resolveEmployeePerDayRate({ employeeId: 'e4', salaryType: 'daily', baseSalary: 700, version: 1 }, payRules),
    700,
  );

  // Zero LOP
  const zeroLop = computeEmployeeMonthlyLop({
    employeeId: 'emp-2',
    month: '2026-12',
    records: [{ id: 'r4', employeeId: 'emp-2', workDate: '2026-12-18', status: 'Present' }],
    matrix: null,
    leaves: [],
    leaveTypes,
    compensation: monthlyComp,
    payRules,
  });
  assert.equal(zeroLop.lopDays, 0);
  assert.equal(zeroLop.displayText, '0 days / ₹0');

  // Missing salary rate with 1 LOP day
  const noRateLop = computeEmployeeMonthlyLop({
    employeeId: 'emp-2',
    month: '2026-12',
    records: [{ id: 'r1', employeeId: 'emp-2', workDate: '2026-12-03', status: 'Absent' }],
    matrix: null,
    leaves: [],
    leaveTypes,
    compensation: null,
    payRules,
  });
  assert.equal(noRateLop.displayText, '1 day / Rate N/A');

  // Verify ExpensesPage renders read-only Employee LOP strictly for Salary Advance right before Amount
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');
  const addSectionMatch = pageSrc.match(/<section className="exp-add-card"[\s\S]*?<\/section>/);
  assert.ok(addSectionMatch, 'Add Expense section should exist');
  assert.match(
    addSectionMatch[0],
    /Employee \(Salary Advance\)[\s\S]*?\{inlineIsAdvance && \([\s\S]*?>Employee LOP<[\s\S]*?readOnly[\s\S]*?aria-readonly="true"[\s\S]*?\)\}[\s\S]*?>Amount \(/,
  );
  assert.match(
    pageSrc,
    /\{editIsAdvance && \([\s\S]*?<Field label="Employee LOP \(Reference\)">[\s\S]*?readOnly[\s\S]*?aria-readonly="true"/,
  );
});

test('Expense date inputs enforce today max, From <= To bounds, and single calendar icon styling', () => {
  const today = '2026-12-26';

  assert.equal(clampDateNotFuture('2026-12-30', today), today);
  assert.equal(clampDateNotFuture('2026-12-20', today), '2026-12-20');
  assert.equal(clampDateNotFuture('', today), '');

  assert.deepEqual(updateDateRangeFrom('2026-12-24', '2026-12-20', today), {
    from: '2026-12-24',
    to: '2026-12-24',
  });
  assert.deepEqual(updateDateRangeFrom('2026-12-31', '2026-12-20', today), {
    from: today,
    to: today,
  });
  assert.deepEqual(updateDateRangeTo('2026-12-20', '2026-12-10', today), {
    from: '2026-12-20',
    to: '2026-12-20',
  });
  assert.deepEqual(updateDateRangeTo('2026-12-20', '2026-12-29', today), {
    from: '2026-12-20',
    to: today,
  });

  assert.equal(validateExpenseDateRange('2026-12-01', '2026-12-26', today), null);
  assert.equal(validateExpenseDateRange('2026-12-27', '2026-12-27', today), 'Future dates are not allowed.');
  assert.equal(validateExpenseDateRange('2026-12-20', '2026-12-10', today), 'Start Date must be on or before End Date.');

  const catNormal: ExpenseCategoryDto = { id: 'cat-op', code: 'OP', name: 'Supplies', active: true, advance: false };
  const futureAttempt = buildExpenseRequest(
    {
      expenseDate: '2026-12-27',
      scope: 'Store',
      branchId: 'store-1',
      categoryId: catNormal.id,
      subcategoryId: '',
      employeeId: '',
      paidVia: 'Cash',
      paymentAccount: '',
      amount: '500',
      comments: '',
      status: 'Submitted',
    },
    new Map([[catNormal.id, catNormal]]),
    new Map(),
    { maxDate: today },
  );
  assert.equal(futureAttempt.error, 'Future dates are not allowed for expenses.');

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');
  const filterSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/expenseFilters.tsx'), 'utf8');
  const expensesCss = fs.readFileSync(path.resolve(__dirname, '../features/expenses/expenses.css'), 'utf8');

  // Every interactive date input across Dashboard, Add Expense, Closing, Reports, Activity, and Edit Modal has max=...
  assert.match(pageSrc, /aria-label="Dashboard from date"[\s\S]*?max=\{dashToDate && dashToDate < maxSelectableDate \? dashToDate : maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Dashboard to date"[\s\S]*?min=\{dashFromDate \|\| undefined\}[\s\S]*?max=\{maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Expense date"[\s\S]*?max=\{maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Closing date"[\s\S]*?max=\{maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Report from date"[\s\S]*?max=\{repTo && repTo < maxSelectableDate \? repTo : maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Report to date"[\s\S]*?min=\{repFrom \|\| undefined\}[\s\S]*?max=\{maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Activity from date"[\s\S]*?max=\{actTo && actTo < maxSelectableDate \? actTo : maxSelectableDate\}/);
  assert.match(pageSrc, /aria-label="Activity to date"[\s\S]*?min=\{actFrom \|\| undefined\}[\s\S]*?max=\{maxSelectableDate\}/);
  assert.match(pageSrc, /<Field label="Expense Date">[\s\S]*?max=\{maxSelectableDate\}/);

  // Filter popover date bounds
  assert.match(filterSrc, /aria-label="Start Date"[\s\S]*?max=\{draft\.valueTo && draft\.valueTo < maxFilterDate \? draft\.valueTo : maxFilterDate\}/);
  assert.match(filterSrc, /aria-label="End Date"[\s\S]*?min=\{draft\.value \|\| undefined\}[\s\S]*?max=\{maxFilterDate\}/);
  assert.match(filterSrc, /aria-label=\{meta\.valueLabel\}[\s\S]*?max=\{maxFilterDate\}/);

  // Single clean calendar icon in Add Expense Date field (no duplicate calendarCheck icon)
  const addDateField = pageSrc.match(/<div className="exp-ctrl-wrap exp-date-ctrl">[\s\S]*?<\/div>/);
  assert.ok(addDateField, 'Add Expense date wrapper should exist');
  assert.doesNotMatch(addDateField[0], /calendarCheck/);

  assert.match(expensesCss, /\.exp-root input\[type='date'\],[\s\S]*?color-scheme:\s*light/);
  assert.match(expensesCss, /::-webkit-calendar-picker-indicator/);
});

test('Creating or updating categories and subcategories immediately updates Register state and disables GET cache', () => {
  const initialCats: ExpenseCategoryDto[] = [
    { id: 'cat-1', code: 'UTL', name: 'Utilities', active: true, advance: false },
  ];
  const createdCat: ExpenseCategoryDto = {
    id: 'cat-2',
    code: 'MNT',
    name: 'Maintenance',
    active: true,
    advance: false,
  };
  const afterAdd = upsertMasterById(initialCats, createdCat);
  assert.equal(afterAdd.length, 2);
  assert.equal(afterAdd[1].name, 'Maintenance');

  const updatedCat: ExpenseCategoryDto = { ...createdCat, active: false };
  const afterToggle = upsertMasterById(afterAdd, updatedCat);
  assert.equal(afterToggle.length, 2);
  assert.equal(afterToggle[1].active, false);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const apiSrc = fs.readFileSync(path.resolve(__dirname, '../services/expenseApiService.ts'), 'utf8');
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../features/expenses/ExpensesPage.tsx'), 'utf8');

  assert.match(apiSrc, /\/expenses\/categories\$\{qs\}`,\s*\{\s*cache:\s*'no-store'\s*\}/);
  assert.match(apiSrc, /\/expenses\/subcategories\$\{qs\}`,\s*\{\s*cache:\s*'no-store'\s*\}/);
  assert.match(pageSrc, /const created = await createCategory\(body\);[\s\S]*?upsertMasterById\(prev, nextCat\)/);
  assert.match(pageSrc, /const created = await createSubcategory\(body\);[\s\S]*?upsertMasterById\(prev, nextSub\)/);
  assert.match(pageSrc, /tab !== 'register' && tab !== 'categories'[\s\S]*?listCategories\(\), listSubcategories\(\)/);
});
