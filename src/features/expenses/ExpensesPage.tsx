import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication';
import { listStores, type StoreOption } from '../../services/storeService';
import {
  createCategory,
  createExpense,
  createSubcategory,
  deleteCategory,
  deleteExpense,
  deleteExpenseAttachment,
  deleteSubcategory,
  downloadExpenseAttachment,
  exportExpensesCsv,
  finalizePeriod,
  getClosingAudit,
  getClosingSummary,
  getExpense,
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
  type ClosingAuditDto,
  type ClosingSummaryDto,
  type ExpenseCategoryDto,
  type ExpenseDashboardDto,
  type ExpenseDto,
  type ExpensePeriodDto,
  type ExpenseReportSummaryDto,
  type ExpenseRequestStatusDto,
  type ExpenseSubcategoryDto,
} from '../../services/expenseApiService';
import '../staff-management/attendance/attendance.css';
import './expenses.css';
import {
  STATIC_ADVANCE_EMPLOYEES,
  STATIC_ACCOUNT_BASELINE,
  computeEmployeeAdvanceSummary,
  loadStaticAdvanceStore,
  resetStaticAdvanceStore,
  saveStaticAdvanceStore,
  type AdvanceApprovalStatus,
  type AdvancePaymentStatus,
  type AdvanceRecoveryStatus,
  type AdvanceRecoveryType,
  type StaticAdvanceAuditEntry,
  type StaticAdvanceDeductionSchedule,
  type StaticAdvanceRecord,
  type StaticAdvanceRepayment,
} from './employeeAdvanceStatic';
import { Badge, Card, Icon, Stat, Tbl } from '../staff-management/attendance/attendanceUi';
import { useTableColumns } from '../staff-management/attendance/attendanceColumns';
import type { ExpenseTab } from './expense.types';
import {
  ACTIVITY_FILTERABLE_COLUMNS,
  ColumnFilterPopover,
  DASH_SUMMARY_FILTERABLE_COLUMNS,
  FILTERABLE_COLUMNS,
  FilterFunnelIcon,
  isColumnFilterActive,
  matchesActivityColumnFilter,
  matchesDashSummaryFilter,
  matchesRegisterColumnFilter,
  useColumnFilterState,
  type ActivityColumnKey,
  type ColumnFilterSpec,
  type DashSummaryRow,
  type RegisterColumnFilters,
  type RegisterColumnKey,
} from './expenseFilters';
import {
  getAttendanceMatrix,
  listAttendanceRecords,
  listLeaves,
  listLeaveTypes,
  type AttendanceRecordDto,
  type LeaveRequestDto,
  type LeaveTypeDto,
  type MonthMatrixDto,
} from '../staff-management/services/attendanceApiService';
import { getCompensation } from '../staff-management/services/employeeCompensationService';
import { getPayRuleDefaults, type PayRuleDefaults } from '../staff-management/services/payrollApiService';
import type { EmployeeCompensationProfileDto } from '../staff-management/types/employeeCompensation.types';
import {
  attachmentDtoToMeta,
  buildExpenseRequest,
  BUSINESS_SCOPE_ID,
  clampDateNotFuture,
  computeEmployeeMonthlyLop,
  computeExpenseStats,
  DEFAULT_PAYMENT_METHODS,
  extractExpenseApiError,
  formatExpenseDate,
  formatInrMoney,
  getExpensePermissionsFromAuth,
  isValidIsoDate,
  localTodayIso,
  mapActivityDtoToViewModel,
  mapExpenseDtoToViewModel,
  payrollSyncBadge,
  updateDateRangeFrom,
  updateDateRangeTo,
  upsertMasterById,
  validateAttachmentFile,
  validateExpenseDateRange,
  type ApiExpenseActivityRecord,
  type ApiExpenseRecord,
  type EmployeeLopSummary,
  type ExpenseAttachmentMeta,
  type ExpensePermissions,
} from './expenseMappers';
import { exportExpenseReportExcel, exportExpenseReportPdf } from './expenseReportExport';

const TABS: {
  key: ExpenseTab;
  label: string;
  icon: 'dashboard' | 'register' | 'reports' | 'activity' | 'settings' | 'branches' | 'lock';
  desc: string;
}[] = [
  { key: 'dashboard', label: 'Expense Dashboard', icon: 'dashboard', desc: 'Expense summary, cash movement and store-wise visibility.' },
  { key: 'register', label: 'Daily Expense Register', icon: 'register', desc: 'Record, filter and manage daily business/store expenses.' },
  { key: 'advances', label: 'Employee Advances', icon: 'branches', desc: 'Static employee advance ledger, repayments and recovery tracking.' },
  { key: 'categories', label: 'Category & Subcategory', icon: 'settings', desc: 'Administrative category and subcategory management.' },
  { key: 'closing', label: 'Daily Account Closing', icon: 'lock', desc: 'Date/store-wise lock, unlock, audit and daily cash position.' },
  { key: 'reports', label: 'Expense Reports', icon: 'reports', desc: 'Store and consolidated expense reports with CSV & print exports.' },
  { key: 'activity', label: 'Activity History', icon: 'activity', desc: 'Audit trail for expense actions, closings and period events.' },
];

const GROUPS: { label: string; keys: ExpenseTab[] }[] = [
  { label: 'OVERVIEW', keys: ['dashboard'] },
  { label: 'EXPENSE OPERATIONS', keys: ['register', 'advances', 'categories', 'closing'] },
  { label: 'INSIGHTS', keys: ['reports', 'activity'] },
];

function todayStr(): string {
  return localTodayIso();
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface EmployeeLopCache {
  monthData: Map<string, Promise<{ records: AttendanceRecordDto[]; matrix: MonthMatrixDto | null; ok: boolean }>>;
  leaveTypes: Promise<{ list: LeaveTypeDto[]; ok: boolean }> | null;
  payRules: Promise<PayRuleDefaults | null> | null;
  empLeaves: Map<string, Promise<{ list: LeaveRequestDto[]; ok: boolean }>>;
  empComp: Map<string, Promise<EmployeeCompensationProfileDto | null>>;
}

function createEmployeeLopCache(): EmployeeLopCache {
  return {
    monthData: new Map(),
    leaveTypes: null,
    payRules: null,
    empLeaves: new Map(),
    empComp: new Map(),
  };
}

interface EmployeeLopLookupResult {
  loading: boolean;
  unavailable: boolean;
  summary: EmployeeLopSummary | null;
  displayText: string;
  titleText: string;
}

function useEmployeeMonthlyLop(
  active: boolean,
  employeeId: string,
  expenseDate: string,
  cacheRef: { current: EmployeeLopCache },
  refreshNonce: number,
): EmployeeLopLookupResult {
  const [state, setState] = useState<{
    key: string;
    loading: boolean;
    unavailable: boolean;
    summary: EmployeeLopSummary | null;
  }>({
    key: '',
    loading: false,
    unavailable: false,
    summary: null,
  });

  const targetMonth = isValidIsoDate(expenseDate) ? expenseDate.slice(0, 7) : todayStr().slice(0, 7);
  const trimmedEmp = employeeId.trim();
  const lookupKey = active && trimmedEmp ? `${trimmedEmp}::${targetMonth}::${refreshNonce}` : '';

  useEffect(() => {
    if (!lookupKey) return;

    let cancelled = false;
    setState(prev =>
      prev.key === lookupKey ? prev : { key: lookupKey, loading: true, unavailable: false, summary: null },
    );

    const cache = cacheRef.current;
    const monthPromise =
      cache.monthData.get(targetMonth) ??
      Promise.allSettled([
        listAttendanceRecords({ month: targetMonth }),
        getAttendanceMatrix({ month: targetMonth }),
      ]).then(([recsRes, matRes]) => ({
        records: recsRes.status === 'fulfilled' ? recsRes.value : [],
        matrix: matRes.status === 'fulfilled' ? matRes.value : null,
        ok: recsRes.status === 'fulfilled' || matRes.status === 'fulfilled',
      }));
    cache.monthData.set(targetMonth, monthPromise);

    if (!cache.leaveTypes) {
      cache.leaveTypes = listLeaveTypes()
        .then(list => ({ list, ok: true }))
        .catch(() => ({ list: [], ok: false }));
    }
    if (!cache.payRules) {
      cache.payRules = getPayRuleDefaults().catch(() => null);
    }

    const leavesPromise =
      cache.empLeaves.get(trimmedEmp) ??
      listLeaves({ employeeId: trimmedEmp, status: 'Approved' })
        .then(list => ({ list, ok: true }))
        .catch(() => ({ list: [], ok: false }));
    cache.empLeaves.set(trimmedEmp, leavesPromise);

    const compPromise = cache.empComp.get(trimmedEmp) ?? getCompensation(trimmedEmp).catch(() => null);
    cache.empComp.set(trimmedEmp, compPromise);

    void Promise.all([monthPromise, cache.leaveTypes, cache.payRules, leavesPromise, compPromise]).then(
      ([monthAtt, leaveTypesRes, payRules, leavesRes, compensation]) => {
        if (cancelled) return;
        if (!monthAtt.ok && !leavesRes.ok) {
          setState({ key: lookupKey, loading: false, unavailable: true, summary: null });
          return;
        }
        const summary = computeEmployeeMonthlyLop({
          employeeId: trimmedEmp,
          month: targetMonth,
          records: monthAtt.records,
          matrix: monthAtt.matrix,
          leaves: leavesRes.list,
          leaveTypes: leaveTypesRes.list,
          compensation,
          payRules,
        });
        setState({ key: lookupKey, loading: false, unavailable: false, summary });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [lookupKey, trimmedEmp, targetMonth, cacheRef]);

  if (!active) {
    return { loading: false, unavailable: false, summary: null, displayText: '', titleText: '' };
  }
  if (!trimmedEmp) {
    return {
      loading: false,
      unavailable: false,
      summary: null,
      displayText: 'Select an employee',
      titleText: 'Select an employee to view monthly LOP reference',
    };
  }
  if (state.key !== lookupKey || state.loading) {
    return {
      loading: true,
      unavailable: false,
      summary: null,
      displayText: 'Calculating...',
      titleText: `Loading ${targetMonth} LOP from Attendance...`,
    };
  }
  if (state.unavailable || !state.summary) {
    return {
      loading: false,
      unavailable: true,
      summary: null,
      displayText: 'Unavailable',
      titleText: 'Attendance LOP reference could not be loaded for this role/session',
    };
  }
  return {
    loading: false,
    unavailable: false,
    summary: state.summary,
    displayText: state.summary.displayText,
    titleText: state.summary.breakdownText,
  };
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }): ReactNode {
  return (
    <label className={`exp-fld${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

interface ReportAppliedFilter {
  from: string;
  to: string;
  store: string;
  scope: string;
  categoryId: string;
  subcategoryId: string;
  paidVia: string;
  status: string;
  q: string;
}

interface ActivityAppliedFilter {
  kind: string;
  store: string;
  from: string;
  to: string;
  q: string;
  page: number;
}

interface EditExpenseFormState {
  expenseDate: string;
  scope: 'Business' | 'Store';
  branchId: string;
  categoryId: string;
  subcategoryId: string;
  employeeId: string;
  paidVia: string;
  paymentAccount: string;
  amount: string;
  comments: string;
  status: ExpenseRequestStatusDto;
  version: number;
}

type ConfirmDeleteState =
  | { kind: 'category'; item: ExpenseCategoryDto }
  | { kind: 'subcategory'; item: ExpenseSubcategoryDto };

export default function ExpensesPage(): ReactNode {
  const { user } = useAuth();
  const perms = useMemo(() => getExpensePermissionsFromAuth(user ?? null), [user]);

  if (!user || !perms.canRead) {
    return (
      <div className="exp-root">
        <div className="exp-perm-denied" role="alert">
          <h3>Expense Access Restricted</h3>
          <p>
            You do not have permission to view Expenses. Ask your administrator to assign{' '}
            <code>Permissions.Expenses.Read</code> to your role.
          </p>
        </div>
      </div>
    );
  }

  return <ExpenseWorkspace key={user.id || perms.actorName} perms={perms} />;
}

function ExpenseWorkspace({ perms }: { perms: ExpensePermissions }): ReactNode {
  const [tab, setTab] = useState<ExpenseTab>(perms.isAdmin ? 'dashboard' : 'register');
  const [collapsed, setCollapsed] = useState(false);

  // Reference data
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryDto[]>([]);
  const [subcategories, setSubcategories] = useState<ExpenseSubcategoryDto[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<string[]>(DEFAULT_PAYMENT_METHODS);
  const [allEmployees, setAllEmployees] = useState<AdvanceEmployeeDto[]>([]);
  const [inlineBranchEmployees, setInlineBranchEmployees] = useState<AdvanceEmployeeDto[] | null>(null);
  const [editBranchEmployees, setEditBranchEmployees] = useState<AdvanceEmployeeDto[] | null>(null);
  const lopCacheRef = useRef<EmployeeLopCache>(createEmployeeLopCache());
  const [lopRefreshNonce, setLopRefreshNonce] = useState(0);
  const masterMutationSeqRef = useRef(0);

  // Expenses & attachments cache
  const [rawExpenses, setRawExpenses] = useState<ExpenseDto[]>([]);
  const [attachmentsByExpenseId, setAttachmentsByExpenseId] = useState<Record<string, ExpenseAttachmentMeta>>({});

  // Global loading, error & notifications
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [conflictBanner, setConflictBanner] = useState<{
    message: string;
    canRefresh?: boolean;
  } | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  // Permitted stores for dropdowns & lookups
  const permittedStores = useMemo(() => {
    const active = stores.filter(s => s.active !== false);
    if (perms.isAdmin || perms.allowedStoreIds.length === 0) return active;
    const allowed = new Set(perms.allowedStoreIds);
    return active.filter(s => allowed.has(s.id));
  }, [stores, perms.isAdmin, perms.allowedStoreIds]);

  const storesById = useMemo(() => new Map(stores.map(s => [s.id, s])), [stores]);
  const categoriesById = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
  const subcategoriesById = useMemo(() => new Map(subcategories.map(s => [s.id, s])), [subcategories]);
  const employeesById = useMemo(() => new Map(allEmployees.map(e => [e.id, e])), [allEmployees]);

  const attachmentsMap = useMemo(
    () => new Map(Object.entries(attachmentsByExpenseId)),
    [attachmentsByExpenseId],
  );

  const mappedExpenses = useMemo(
    () =>
      rawExpenses
        .map(dto =>
          mapExpenseDtoToViewModel(dto, {
            storesById,
            categoriesById,
            subcategoriesById,
            employeesById,
            attachmentsByExpenseId: attachmentsMap,
          }),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    [rawExpenses, storesById, categoriesById, subcategoriesById, employeesById, attachmentsMap],
  );

  // Dashboard state
  const [dashStoreFilter, setDashStoreFilter] = useState('');
  const [dashFromDate, setDashFromDate] = useState(todayStr());
  const [dashToDate, setDashToDate] = useState(todayStr());
  const [dashDto, setDashDto] = useState<ExpenseDashboardDto | null>(null);
  const [dashExpensesRaw, setDashExpensesRaw] = useState<ExpenseDto[]>([]);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState('');
  const [dashStorePage, setDashStorePage] = useState(1);

  // Daily Closing & Period state
  const [closingTarget, setClosingTarget] = useState('');
  const [closingDate, setClosingDate] = useState(todayStr());
  const [closingSummary, setClosingSummary] = useState<ClosingSummaryDto | null>(null);
  const [_closingAudit, setClosingAudit] = useState<ClosingAuditDto[]>([]);
  const [periods, setPeriods] = useState<ExpensePeriodDto[]>([]);
  const [closingLoading, setClosingLoading] = useState(false);
  const [closingError, setClosingError] = useState('');
  const [closingBreakdownOpen, setClosingBreakdownOpen] = useState(false);
  const [periodFrom, _setPeriodFrom] = useState(() => {
    const t = todayStr();
    return `${t.slice(0, 8)}01`;
  });
  const [periodTo, _setPeriodTo] = useState(todayStr());
  const [closingBusy, setClosingBusy] = useState(false);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [lockReasonInput, setLockReasonInput] = useState('');
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockReasonInput, setUnlockReasonInput] = useState('');
  const [closingModalErr, setClosingModalErr] = useState('');
  const [reopenPeriodTarget, setReopenPeriodTarget] = useState<ExpensePeriodDto | null>(null);
  const [reopenReasonInput, setReopenReasonInput] = useState('');
  const [reopenModalErr, setReopenModalErr] = useState('');

  // Reports state
  const [repStore, setRepStore] = useState('');
  const [repFrom, setRepFrom] = useState(() => `${todayStr().slice(0, 8)}01`);
  const [repTo, setRepTo] = useState(todayStr());
  const [repScope, setRepScope] = useState('');
  const [repCategoryId, setRepCategoryId] = useState('');
  const [repSubcategoryId, setRepSubcategoryId] = useState('');
  const [repPaidVia, setRepPaidVia] = useState('');
  const [repStatus, setRepStatus] = useState('');
  const [repQ, setRepQ] = useState('');
  const [repApplied, setRepApplied] = useState<ReportAppliedFilter>(() => ({
    from: `${todayStr().slice(0, 8)}01`,
    to: todayStr(),
    store: '',
    scope: '',
    categoryId: '',
    subcategoryId: '',
    paidVia: '',
    status: '',
    q: '',
  }));
  const [repSummary, setRepSummary] = useState<ExpenseReportSummaryDto | null>(null);
  const [repExpensesRaw, setRepExpensesRaw] = useState<ExpenseDto[]>([]);
  const [repLoading, setRepLoading] = useState(false);
  const [repError, setRepError] = useState('');

  // Activity state
  const [actKind, setActKind] = useState('');
  const [actStore, setActStore] = useState('');
  const [actFrom, setActFrom] = useState('');
  const [actTo, setActTo] = useState('');
  const [actQ, setActQ] = useState('');
  const [actApplied, setActApplied] = useState<ActivityAppliedFilter>({
    kind: '',
    store: '',
    from: '',
    to: '',
    q: '',
    page: 0,
  });
  const [actItems, setActItems] = useState<ApiExpenseActivityRecord[]>([]);
  const [actTotalCount, setActTotalCount] = useState(0);
  const [actTotalPages, setActTotalPages] = useState(1);
  const [actLoading, setActLoading] = useState(false);
  const [actError, setActError] = useState('');
  const [actSearch, setActSearch] = useState('');
  const [actColFilters, setActColFilters] = useState<Partial<Record<ActivityColumnKey, ColumnFilterSpec>>>({});
  const [openActColFilter, setOpenActColFilter] = useState<{ col: ActivityColumnKey; anchorEl: HTMLButtonElement } | null>(null);

  // Register inline add form state
  const [inlineScope, setInlineScope] = useState<'Store' | 'Business'>('Store');
  const [inlineStore, setInlineStore] = useState('');
  const [inlineDate, setInlineDate] = useState(todayStr());
  const [inlineCategory, setInlineCategory] = useState('');
  const [inlineSubcategory, setInlineSubcategory] = useState('');
  const [inlineEmployeeId, setInlineEmployeeId] = useState('');
  const [inlineAmount, setInlineAmount] = useState('');
  const [inlinePaidVia, setInlinePaidVia] = useState(DEFAULT_PAYMENT_METHODS[0]);
  const [inlinePaymentAccount, setInlinePaymentAccount] = useState('');
  const [inlineComments, setInlineComments] = useState('');
  const [inlineAttachment, setInlineAttachment] = useState<File | null>(null);
  const [inlineStatus, setInlineStatus] = useState<ExpenseRequestStatusDto>('Submitted');
  const [inlineErr, setInlineErr] = useState('');
  const [inlineSubmitting, setInlineSubmitting] = useState(false);
  const inlineFileRef = useRef<HTMLInputElement | null>(null);

  // Static Employee Salary Advance workflow state (persisted in localStorage)
  const initialStaticSnapshot = useMemo(() => loadStaticAdvanceStore(), []);
  const [staticAdvances, setStaticAdvances] = useState<StaticAdvanceRecord[]>(() => initialStaticSnapshot.advances);
  const [staticRepayments, setStaticRepayments] = useState<StaticAdvanceRepayment[]>(() => initialStaticSnapshot.repayments);
  const [staticDeductions, setStaticDeductions] = useState<StaticAdvanceDeductionSchedule[]>(() => initialStaticSnapshot.deductions);
  const [staticAuditLogs, setStaticAuditLogs] = useState<StaticAdvanceAuditEntry[]>(() => initialStaticSnapshot.auditLogs);
  const [staticExpenses, setStaticExpenses] = useState<ExpenseDto[]>(() => initialStaticSnapshot.staticExpenses);
  const [viewingExpense, setViewingExpense] = useState<ApiExpenseRecord | null>(null);

  useEffect(() => {
    saveStaticAdvanceStore({
      advances: staticAdvances,
      repayments: staticRepayments,
      deductions: staticDeductions,
      auditLogs: staticAuditLogs,
      staticExpenses,
    });
  }, [staticAdvances, staticRepayments, staticDeductions, staticAuditLogs, staticExpenses]);
  const inlineAdvPaymentStatus: AdvancePaymentStatus = 'Paid';
  const inlineAdvApprovalStatus: AdvanceApprovalStatus = 'Approved';
  const inlineAdvApprovedBy = 'Owner / Admin';
  const [inlineAdvRecoveryType, setInlineAdvRecoveryType] = useState<AdvanceRecoveryType>('Monthly Salary Deduction');
  const [inlineAdvAdjustmentMonth, setInlineAdvAdjustmentMonth] = useState(() => todayStr().slice(0, 7));
  const [inlineAdvReturnDate, setInlineAdvReturnDate] = useState('');
  const [inlineAdvMonthlyRecovery, setInlineAdvMonthlyRecovery] = useState('');
  const [inlineAdvConfirmOpen, setInlineAdvConfirmOpen] = useState(false);

  // Advance Repayment Management state
  const [repEmpId, setRepEmpId] = useState(STATIC_ADVANCE_EMPLOYEES[0].id);
  const [repAmount, setRepAmount] = useState('');
  const [repDate, setRepDate] = useState(() => todayStr());
  const [repMethod, setRepMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Payroll Recovery'>('Cash');
  const [repMonth, setRepMonth] = useState(() => todayStr().slice(0, 7));
  const [repRef, setRepRef] = useState('');
  const [repNotes, setRepNotes] = useState('');
  const [repErr, setRepErr] = useState('');
  const [repConfirmOpen, setRepConfirmOpen] = useState(false);
  const [advSearch, setAdvSearch] = useState('');
  const [advStatusFilter, setAdvStatusFilter] = useState<'ALL' | AdvanceRecoveryStatus>('ALL');

  // Employee Advance Report filter state
  const [advRepEmpId, setAdvRepEmpId] = useState('');
  const [advRepFrom, setAdvRepFrom] = useState('2026-12-01');
  const [advRepTo, setAdvRepTo] = useState(() => todayStr());
  const [advRepStore, setAdvRepStore] = useState('');
  const [advRepRecoveryStatus, setAdvRepRecoveryStatus] = useState<'ALL' | AdvanceRecoveryStatus>('ALL');

  // Register filters & table state
  const [regSearch, setRegSearch] = useState('');
  const [colFilters, setColFilters] = useState<RegisterColumnFilters>({});
  const [openColFilter, setOpenColFilter] = useState<{ col: RegisterColumnKey; anchorEl: HTMLButtonElement } | null>(null);

  // Edit expense modal state
  const [editing, setEditing] = useState<ApiExpenseRecord | null>(null);
  const [editForm, setEditForm] = useState<EditExpenseFormState | null>(null);
  const [editErr, setEditErr] = useState('');
  const [editVersionStale, setEditVersionStale] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editAttachmentLoading, setEditAttachmentLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ target: string; fileName: string; percent: number } | null>(null);
  const editFileRef = useRef<HTMLInputElement | null>(null);

  // Delete expense modal state
  const [deleteTarget, setDeleteTarget] = useState<ApiExpenseRecord | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteErr, setDeleteErr] = useState('');
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Attachment preview modal state
  const [preview, setPreview] = useState<{
    name: string;
    type: string;
    url: string;
    blob: Blob | null;
    loading: boolean;
    error: string;
  } | null>(null);

  // Category & Subcategory form state
  const [editCatId, setEditCatId] = useState('');
  const [catName, setCatName] = useState('');
  const [catCode, setCatCode] = useState('');
  const [catActive, setCatActive] = useState(true);
  const [catAdvance, setCatAdvance] = useState(false);
  const [catSaving, setCatSaving] = useState(false);
  const [catErr, setCatErr] = useState('');

  const [editSubId, setEditSubId] = useState('');
  const [subCatId, setSubCatId] = useState('');
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subActive, setSubActive] = useState(true);
  const [subCapital, setSubCapital] = useState(false);
  const [subEmployeeId, setSubEmployeeId] = useState('');
  const [subSaving, setSubSaving] = useState(false);
  const [subErr, setSubErr] = useState('');
  const [confirmDeleteMaster, setConfirmDeleteMaster] = useState<ConfirmDeleteState | null>(null);
  const [masterDeleteErr, setMasterDeleteErr] = useState('');
  const [masterDeleteBusy, setMasterDeleteBusy] = useState(false);

  // Sync defaults once permittedStores / paymentMethods / categories load
  useEffect(() => {
    if (!inlineStore && permittedStores.length > 0) {
      setInlineStore(permittedStores[0].id);
    }
    if (!closingTarget) {
      if (permittedStores.length > 0) {
        setClosingTarget(permittedStores[0].id);
      } else if (perms.isAdmin || perms.allowedStoreIds.length === 0) {
        setClosingTarget(BUSINESS_SCOPE_ID);
      }
    }
  }, [permittedStores, inlineStore, closingTarget, perms.isAdmin, perms.allowedStoreIds.length]);

  useEffect(() => {
    if (paymentMethods.length > 0 && !paymentMethods.includes(inlinePaidVia)) {
      setInlinePaidVia(paymentMethods[0]);
    }
  }, [paymentMethods, inlinePaidVia]);

  useEffect(() => {
    const anyModal =
      Boolean(editing) ||
      Boolean(deleteTarget) ||
      Boolean(preview) ||
      lockModalOpen ||
      unlockModalOpen ||
      Boolean(reopenPeriodTarget) ||
      Boolean(confirmDeleteMaster);
    if (!anyModal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [
    editing,
    deleteTarget,
    preview,
    lockModalOpen,
    unlockModalOpen,
    reopenPeriodTarget,
    confirmDeleteMaster,
  ]);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (preview.url) URL.revokeObjectURL(preview.url);
        setPreview(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview]);

  // Core data loader
  const loadCoreData = useCallback(async (isInitial = false): Promise<void> => {
    const masterSeqAtStart = masterMutationSeqRef.current;
    if (isInitial) setInitialLoading(true);
    else setRefreshing(true);
    setLoadError('');
    try {
      const [
        storesRes,
        categoriesRes,
        subcategoriesRes,
        methodsRes,
        employeesRes,
        expensesRes,
        attachmentsRes,
      ] = await Promise.all([
        listStores(),
        listCategories(),
        listSubcategories(),
        getPaymentMethods().catch(() => DEFAULT_PAYMENT_METHODS),
        listAdvanceEmployees(),
        listExpenses(),
        listExpenseAttachments().catch(() => []),
      ]);
      setStores(storesRes);
      if (masterMutationSeqRef.current === masterSeqAtStart) {
        setCategories(categoriesRes);
        setSubcategories(subcategoriesRes);
      }
      setPaymentMethods(methodsRes.length > 0 ? methodsRes : DEFAULT_PAYMENT_METHODS);
      const mergedEmployees = [...employeesRes];
      const seenEmpIds = new Set(employeesRes.map(e => e.id));
      for (const se of STATIC_ADVANCE_EMPLOYEES) {
        if (!seenEmpIds.has(se.id)) {
          mergedEmployees.push({
            id: se.id,
            code: se.code,
            name: se.name,
            branchId: se.branchId,
            status: se.status,
          });
        }
      }
      setAllEmployees(mergedEmployees);
      const localPersisted = loadStaticAdvanceStore().staticExpenses;
      const apiIds = new Set(expensesRes.map(e => e.id));
      setRawExpenses([...localPersisted.filter(e => !apiIds.has(e.id)), ...expensesRes]);
      const nextAttachments: Record<string, ExpenseAttachmentMeta> = {};
      for (const att of attachmentsRes) {
        nextAttachments[att.expenseId] = attachmentDtoToMeta(att);
      }
      setAttachmentsByExpenseId(nextAttachments);
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to load Expense workspace data.');
      setLoadError(parsed.message);
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData(true);
  }, [loadCoreData]);

  useEffect(() => {
    if (initialLoading || (tab !== 'register' && tab !== 'categories')) return;
    let cancelled = false;
    const seqAtStart = masterMutationSeqRef.current;
    void Promise.allSettled([listCategories(), listSubcategories()]).then(([catsRes, subsRes]) => {
      if (cancelled || masterMutationSeqRef.current !== seqAtStart) return;
      if (catsRes.status === 'fulfilled') setCategories(catsRes.value);
      if (subsRes.status === 'fulfilled') setSubcategories(subsRes.value);
    });
    return () => {
      cancelled = true;
    };
  }, [tab, initialLoading]);

  // Dynamic employee dropdown when creating store-scoped Salary Advance
  const inlineSelectedCat = categoriesById.get(inlineCategory);
  const inlineIsAdvance = Boolean(inlineSelectedCat?.advance);

  useEffect(() => {
    if (!inlineIsAdvance || inlineScope !== 'Store' || !inlineStore) {
      setInlineBranchEmployees(null);
      return;
    }
    let cancelled = false;
    void listAdvanceEmployees(inlineStore)
      .then(list => {
        if (!cancelled) setInlineBranchEmployees(list);
      })
      .catch(() => {
        if (!cancelled) setInlineBranchEmployees(null);
      });
    return () => {
      cancelled = true;
    };
  }, [inlineIsAdvance, inlineScope, inlineStore]);

  // Dynamic employee dropdown when editing store-scoped Salary Advance
  const editSelectedCat = editForm ? categoriesById.get(editForm.categoryId) : undefined;
  const editIsAdvance = Boolean(editSelectedCat?.advance);
  const editScope = editForm?.scope ?? '';
  const editBranchId = editForm?.branchId ?? '';

  const inlineLop = useEmployeeMonthlyLop(
    inlineIsAdvance,
    inlineEmployeeId,
    inlineDate,
    lopCacheRef,
    lopRefreshNonce,
  );
  const editLop = useEmployeeMonthlyLop(
    editIsAdvance,
    editForm?.employeeId ?? '',
    editForm?.expenseDate ?? '',
    lopCacheRef,
    lopRefreshNonce,
  );

  useEffect(() => {
    if (!editScope || !editIsAdvance || editScope !== 'Store' || !editBranchId) {
      setEditBranchEmployees(null);
      return;
    }
    let cancelled = false;
    void listAdvanceEmployees(editBranchId)
      .then(list => {
        if (!cancelled) setEditBranchEmployees(list);
      })
      .catch(() => {
        if (!cancelled) setEditBranchEmployees(null);
      });
    return () => {
      cancelled = true;
    };
  }, [editScope, editBranchId, editIsAdvance]);

  // Dashboard loader
  const loadDashboardData = useCallback(async (): Promise<void> => {
    if (initialLoading) return;
    setDashLoading(true);
    setDashError('');
    try {
      const branchId =
        dashStoreFilter && dashStoreFilter !== BUSINESS_SCOPE_ID ? dashStoreFilter : undefined;
      const scope = dashStoreFilter === BUSINESS_SCOPE_ID ? 'Business' : undefined;
      const [dashboardDto, rangeExpenses] = await Promise.all([
        getExpenseDashboard({ date: dashToDate, branchId }),
        listExpenses({ from: dashFromDate, to: dashToDate, branchId, scope }),
      ]);
      setDashDto(dashboardDto);
      setDashExpensesRaw(rangeExpenses);
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to load Expense Dashboard.');
      setDashError(parsed.message);
    } finally {
      setDashLoading(false);
    }
  }, [initialLoading, dashFromDate, dashToDate, dashStoreFilter]);

  useEffect(() => {
    if (tab === 'dashboard' && !initialLoading) {
      void loadDashboardData();
    }
  }, [tab, initialLoading, loadDashboardData]);

  // Closing loader
  const closingBranchParam = useMemo(
    () => (!closingTarget || closingTarget === BUSINESS_SCOPE_ID ? null : closingTarget),
    [closingTarget],
  );

  const loadClosingData = useCallback(async (): Promise<void> => {
    if (initialLoading || !closingTarget || !isValidIsoDate(closingDate)) return;
    setClosingLoading(true);
    setClosingError('');
    try {
      const [summaryRes, periodsRes] = await Promise.all([
        getClosingSummary({ branchId: closingBranchParam, date: closingDate }),
        listPeriods(closingBranchParam),
      ]);
      setClosingSummary(summaryRes);
      setPeriods(periodsRes);
      if (summaryRes.closingId) {
        const auditRes = await getClosingAudit(summaryRes.closingId);
        setClosingAudit(auditRes);
      } else {
        setClosingAudit([]);
      }
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to load Daily Closing data.');
      setClosingError(parsed.message);
    } finally {
      setClosingLoading(false);
    }
  }, [initialLoading, closingTarget, closingBranchParam, closingDate]);

  useEffect(() => {
    if (tab === 'closing' && !initialLoading) {
      void loadClosingData();
    }
  }, [tab, initialLoading, loadClosingData]);

  // Reports loader
  const loadReportData = useCallback(async (): Promise<void> => {
    if (initialLoading) return;
    setRepLoading(true);
    setRepError('');
    try {
      const branchId =
        repApplied.store && repApplied.store !== BUSINESS_SCOPE_ID ? repApplied.store : undefined;
      const scope =
        repApplied.store === BUSINESS_SCOPE_ID ? 'Business' : repApplied.scope || undefined;
      const [summaryRes, listRes] = await Promise.all([
        getExpenseReportSummary({
          from: repApplied.from || undefined,
          to: repApplied.to || undefined,
          branchId,
        }),
        listExpenses({
          from: repApplied.from || undefined,
          to: repApplied.to || undefined,
          branchId,
          scope,
          categoryId: repApplied.categoryId || undefined,
          subcategoryId: repApplied.subcategoryId || undefined,
          paidVia: repApplied.paidVia || undefined,
          status: repApplied.status || undefined,
          q: repApplied.q.trim() || undefined,
        }),
      ]);
      setRepSummary(summaryRes);
      setRepExpensesRaw(listRes);
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to load Expense Report.');
      setRepError(parsed.message);
    } finally {
      setRepLoading(false);
    }
  }, [initialLoading, repApplied]);

  useEffect(() => {
    if (tab === 'reports' && !initialLoading) {
      void loadReportData();
    }
  }, [tab, initialLoading, loadReportData]);

  // Activity loader
  const loadActivityData = useCallback(async (): Promise<void> => {
    if (initialLoading) return;
    setActLoading(true);
    setActError('');
    try {
      const pageRes = await listExpenseActivity({
        kind: actApplied.kind || undefined,
        branchId: actApplied.store && actApplied.store !== BUSINESS_SCOPE_ID ? actApplied.store : undefined,
        from: actApplied.from || undefined,
        to: actApplied.to || undefined,
        q: actApplied.q.trim() || undefined,
        page: actApplied.page,
        size: 20,
      });
      setActItems((pageRes.items ?? []).map(item => mapActivityDtoToViewModel(item, storesById)));
      setActTotalCount(pageRes.totalCount ?? 0);
      setActTotalPages(Math.max(1, pageRes.totalPages ?? 1));
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to load Expense Activity History.');
      setActError(parsed.message);
    } finally {
      setActLoading(false);
    }
  }, [initialLoading, actApplied, storesById]);

  useEffect(() => {
    if (tab === 'activity' && !initialLoading) {
      void loadActivityData();
    }
  }, [tab, initialLoading, loadActivityData]);

  const refreshAllVisibleViews = useCallback(async (): Promise<void> => {
    setConflictBanner(null);
    lopCacheRef.current = createEmployeeLopCache();
    setLopRefreshNonce(n => n + 1);
    await loadCoreData(false);
    if (tab === 'dashboard') await loadDashboardData();
    if (tab === 'closing') await loadClosingData();
    if (tab === 'reports') await loadReportData();
    if (tab === 'activity') await loadActivityData();
  }, [loadCoreData, tab, loadDashboardData, loadClosingData, loadReportData, loadActivityData]);

  // Mapped views for Dashboard & Reports
  const mappedDashboardExpenses = useMemo(
    () =>
      dashExpensesRaw.map(dto =>
        mapExpenseDtoToViewModel(dto, {
          storesById,
          categoriesById,
          subcategoriesById,
          employeesById,
          attachmentsByExpenseId: attachmentsMap,
        }),
      ),
    [dashExpensesRaw, storesById, categoriesById, subcategoriesById, employeesById, attachmentsMap],
  );

  const mappedReportExpenses = useMemo(
    () =>
      repExpensesRaw.map(dto =>
        mapExpenseDtoToViewModel(dto, {
          storesById,
          categoriesById,
          subcategoriesById,
          employeesById,
          attachmentsByExpenseId: attachmentsMap,
        }),
      ),
    [repExpensesRaw, storesById, categoriesById, subcategoriesById, employeesById, attachmentsMap],
  );

  // Table columns configuration
  const dashStoreCols = useTableColumns(
    'expenses_dash_stores',
    ['Store / Business', 'Category', 'Subcategory', 'Expense Amount (\u20B9)', 'Total Expenses', 'Cash Out', 'Bank / UPI Out', 'Salary Advance'],
    { required: ['Store / Business', 'Total Expenses'], adaptivePopover: true },
  );
  const registerCols = useTableColumns(
    'expenses_register',
    ['Date', 'Store', 'Scope', 'Category', 'Subcategory', 'Comments', 'Paid Via', 'Amount', 'Proof / Bill Attachment', 'Status', 'Actions'],
    { required: ['Date', 'Category', 'Amount', 'Status', 'Actions'], adaptivePopover: true },
  );
  const catCols = useTableColumns(
    'expenses_categories_v2',
    ['Code', 'Category', 'Type', 'Status', 'Actions'],
    { required: ['Category', 'Status', 'Actions'], adaptivePopover: true },
  );
  const subCols = useTableColumns(
    'expenses_subcategories_v2',
    ['Code', 'Category', 'Subcategory', 'Type', 'Status', 'Actions'],
    { required: ['Category', 'Subcategory', 'Status', 'Actions'], adaptivePopover: true },
  );
  const closingCols = useTableColumns('expenses_closing', ['Metric', 'Amount'], {
    required: ['Metric', 'Amount'],
    adaptivePopover: true,
  });
  const _lockAuditCols = useTableColumns('expenses_lock_audit', ['Time', 'Actor', 'Action', 'Details'], {
    required: ['Time', 'Action', 'Details'],
    adaptivePopover: true,
  });
  const _periodCols = useTableColumns('expenses_periods', ['From', 'To', 'Status', 'Reopened By', 'Reason', 'Actions'], {
    required: ['From', 'To', 'Status', 'Actions'],
    adaptivePopover: true,
  });
  const reportCols = useTableColumns(
    'expenses_report',
    ['Date', 'Store', 'Scope', 'Category', 'Subcategory', 'Amount', 'Paid Via', 'Status'],
    { required: ['Date', 'Store', 'Amount'], adaptivePopover: true },
  );
  const activityCols = useTableColumns(
    'expenses_activity_v3',
    ['Date', 'Time', 'Actor', 'Action', 'Module', 'Store / Business', 'Description', 'Reason'],
    { required: ['Date', 'Time', 'Actor', 'Action', 'Module', 'Description'], adaptivePopover: true },
  );

  const dashSumFilterState = useColumnFilterState(DASH_SUMMARY_FILTERABLE_COLUMNS, () => setDashStorePage(1));
  const reportFilterState = useColumnFilterState(FILTERABLE_COLUMNS);

  // Attachment preview helpers
  const closePreview = (): void => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const openInlinePreview = (file: File): void => {
    const validErr = validateAttachmentFile(file);
    if (validErr) {
      setInlineErr(validErr);
      return;
    }
    if (preview?.url) URL.revokeObjectURL(preview.url);
    const url = URL.createObjectURL(file);
    setPreview({
      name: file.name,
      type: file.type,
      url,
      blob: file,
      loading: false,
      error: '',
    });
  };

  const handleViewOrDownloadAttachment = async (
    expense: ApiExpenseRecord,
    mode: 'view' | 'download',
  ): Promise<void> => {
    if (mode === 'view') {
      if (preview?.url) URL.revokeObjectURL(preview.url);
      setPreview({
        name: expense.attachment?.name || `expense_${expense.date}`,
        type: expense.attachment?.type || '',
        url: '',
        blob: null,
        loading: true,
        error: '',
      });
    }
    try {
      const blob = await downloadExpenseAttachment(expense.id);
      const mime = blob.type || expense.attachment?.type || 'application/octet-stream';
      const ext = mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : 'jpg';
      const fallbackName = `expense_${expense.date}_${expense.id.slice(0, 8)}.${ext}`;
      const name = expense.attachment?.name || fallbackName;
      setAttachmentsByExpenseId(prev => ({
        ...prev,
        [expense.id]: {
          id: expense.attachment?.id,
          name,
          type: mime,
          size: blob.size,
          knownPresent: true,
          knownMissing: false,
        },
      }));
      if (mode === 'download') {
        triggerBlobDownload(blob, name);
      } else {
        const url = URL.createObjectURL(blob);
        setPreview({ name, type: mime, url, blob, loading: false, error: '' });
      }
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Attachment unavailable.');
      const msg =
        parsed.status === 404
          ? 'No attachment has been uploaded for this expense.'
          : parsed.message;
      if (parsed.status === 404) {
        setAttachmentsByExpenseId(prev => ({
          ...prev,
          [expense.id]: {
            name: '',
            type: '',
            knownPresent: false,
            knownMissing: true,
          },
        }));
      }
      if (mode === 'view') {
        setPreview(prev =>
          prev ? { ...prev, loading: false, error: msg } : null,
        );
      } else {
        setToast(msg);
      }
    }
  };

  const handleRowAttachmentUpload = async (
    expense: ApiExpenseRecord,
    file: File | undefined,
  ): Promise<void> => {
    if (!file) return;
    if (!perms.canUpdate) {
      setToast('You do not have permission to upload or replace attachments.');
      return;
    }
    if (expense.locked) {
      setToast('Unlock the daily closing before changing attachments.');
      return;
    }
    const fileErr = validateAttachmentFile(file);
    if (fileErr) {
      setToast(fileErr);
      return;
    }
    const replacing = Boolean(expense.attachment?.knownPresent);
    setUploadProgress({ target: expense.id, fileName: file.name, percent: 0 });
    try {
      const dto = await uploadExpenseAttachment(expense.id, file, percent => {
        setUploadProgress({ target: expense.id, fileName: file.name, percent });
      });
      const meta = attachmentDtoToMeta(dto);
      setAttachmentsByExpenseId(prev => ({ ...prev, [expense.id]: meta }));
      setToast(replacing ? `Attachment replaced (${meta.name}).` : `Attachment uploaded (${meta.name}).`);
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Attachment upload failed.');
      setToast(parsed.message);
    } finally {
      setUploadProgress(prev => (prev?.target === expense.id ? null : prev));
    }
  };

  const handleRowAttachmentRemove = async (expense: ApiExpenseRecord): Promise<void> => {
    if (!perms.canUpdate || expense.locked) {
      setToast('Unable to remove attachment.');
      return;
    }
    try {
      await deleteExpenseAttachment(expense.id);
      setAttachmentsByExpenseId(prev => ({
        ...prev,
        [expense.id]: { name: '', type: '', knownPresent: false, knownMissing: true },
      }));
      if (editing?.id === expense.id) {
        setEditing(prev => (prev ? { ...prev, attachment: undefined } : prev));
      }
      setToast('Attachment removed.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Unable to remove attachment.');
      setToast(parsed.message);
    }
  };

  // Inline create handler
  const handleInlineCreate = async (): Promise<void> => {
    setInlineErr('');
    setConflictBanner(null);
    if (!perms.canCreate) {
      setInlineErr('You do not have permission to create expenses.');
      return;
    }
    if (inlineScope === 'Business' && !perms.canCreateBusiness) {
      setInlineErr('Creating Business / Owner expenses is restricted for your account.');
      return;
    }
    if (inlineAttachment) {
      const fileErr = validateAttachmentFile(inlineAttachment);
      if (fileErr) {
        setInlineErr(fileErr);
        return;
      }
    }

    const built = buildExpenseRequest(
      {
        expenseDate: inlineDate,
        scope: inlineScope,
        branchId: inlineScope === 'Business' ? '' : inlineStore,
        categoryId: inlineCategory,
        subcategoryId: inlineIsAdvance ? '' : inlineSubcategory,
        employeeId: inlineIsAdvance ? inlineEmployeeId : '',
        paidVia: inlinePaidVia,
        paymentAccount: inlinePaymentAccount,
        amount: inlineAmount,
        comments: inlineComments,
        status: inlineStatus,
      },
      categoriesById,
      subcategoriesById,
      { isEdit: false, maxDate: todayStr() },
    );

    if (built.error || !built.payload) {
      setInlineErr(built.error ?? 'Check all required expense fields.');
      return;
    }

    setInlineSubmitting(true);
    try {
      const created = await createExpense(built.payload);
      let attachWarning = '';
      if (inlineAttachment) {
        if (perms.canUpdate) {
          setUploadProgress({ target: 'inline', fileName: inlineAttachment.name, percent: 0 });
          try {
            const attDto = await uploadExpenseAttachment(created.id, inlineAttachment, percent => {
              setUploadProgress({ target: 'inline', fileName: inlineAttachment.name, percent });
            });
            setAttachmentsByExpenseId(prev => ({
              ...prev,
              [created.id]: attachmentDtoToMeta(attDto),
            }));
          } catch (attErr) {
            const parsedAtt = extractExpenseApiError(attErr, 'Attachment upload failed.');
            attachWarning = ` Expense created, but attachment upload failed: ${parsedAtt.message}`;
          } finally {
            setUploadProgress(prev => (prev?.target === 'inline' ? null : prev));
          }
        } else {
          attachWarning = ' Expense created, but attachment upload requires Update permission.';
        }
      }

      setInlineAmount('');
      setInlineComments('');
      setInlinePaymentAccount('');
      setInlineCategory('');
      setInlineSubcategory('');
      setInlineEmployeeId('');
      setInlineAttachment(null);
      if (inlineFileRef.current) inlineFileRef.current.value = '';
      setInlineStatus('Submitted');

      await refreshAllVisibleViews();
      setToast(
        inlineIsAdvance
          ? `Salary Advance saved (${created.payrollSyncStatus ?? 'Pending Sync'}).${attachWarning}`
          : `Expense created successfully.${attachWarning}`,
      );
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to create expense.');
      setInlineErr(parsed.message);
      if (parsed.isClosingLocked) {
        setConflictBanner({ message: parsed.message, canRefresh: true });
      }
      setToast(parsed.message);
    } finally {
      setInlineSubmitting(false);
    }
  };

  const handleStaticAdvanceSubmit = (): void => {
    setInlineErr('');
    const parsedAmt = Number(inlineAmount);
    if (!inlineEmployeeId) {
      setInlineErr('Please select an employee for the advance.');
      setInlineAdvConfirmOpen(false);
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setInlineErr('Enter a valid advance amount greater than 0.');
      setInlineAdvConfirmOpen(false);
      return;
    }
    const trimmedRef = inlinePaymentAccount.trim();
    if (
      trimmedRef &&
      staticAdvances.some(a => a.paymentReference.toLowerCase() === trimmedRef.toLowerCase())
    ) {
      setInlineErr(`Duplicate payment reference "${trimmedRef}". Please enter a unique reference.`);
      setInlineAdvConfirmOpen(false);
      return;
    }

    const staticEmp = STATIC_ADVANCE_EMPLOYEES.find(e => e.id === inlineEmployeeId);
    const apiEmp = allEmployees.find(e => e.id === inlineEmployeeId);
    const empName = staticEmp?.name ?? apiEmp?.name ?? 'Employee';
    const empCode = staticEmp?.code ?? apiEmp?.code ?? inlineEmployeeId.slice(0, 8);
    const storeName =
      inlineScope === 'Business'
        ? 'Business / Owner'
        : storesById.get(inlineStore)?.name ?? staticEmp?.branchName ?? 'Store';

    const newRecord: StaticAdvanceRecord = {
      id: `ADV-${new Date().getFullYear()}-${String(staticAdvances.length + 1).padStart(3, '0')}`,
      employeeId: inlineEmployeeId,
      employeeName: empName,
      employeeCode: empCode,
      date: inlineDate,
      scope: inlineScope,
      storeId: inlineScope === 'Business' ? BUSINESS_SCOPE_ID : inlineStore,
      storeName,
      categoryName: inlineSelectedCat?.name ?? 'Salary Management Advance',
      amount: parsedAmt,
      recoveredAmount: 0,
      paymentMethod:
        inlinePaidVia === 'UPI' || inlinePaidVia === 'Bank Transfer' ? inlinePaidVia : 'Cash',
      paymentReference: trimmedRef || `REF-${Date.now().toString().slice(-6)}`,
      ownerAccount:
        inlineScope === 'Business'
          ? trimmedRef || 'Owner Primary Bank'
          : `${storeName} Cash / Drawer`,
      paymentStatus: inlineAdvPaymentStatus,
      recoveryStatus: 'Unrecovered',
      approvalStatus: inlineAdvApprovalStatus,
      approvedBy: inlineAdvApprovedBy.trim() || 'Owner / Admin',
      recoveryType: inlineAdvRecoveryType,
      adjustmentMonth: inlineAdvAdjustmentMonth || inlineDate.slice(0, 7),
      customReturnDate: inlineAdvReturnDate || undefined,
      monthlyRecoveryAmount:
        Number(inlineAdvMonthlyRecovery) > 0
          ? Number(inlineAdvMonthlyRecovery)
          : staticEmp?.monthlyRecoveryDefault ?? Math.min(parsedAmt, 2500),
      reason: inlineComments.trim() || 'Employee salary advance',
      attachmentName: inlineAttachment?.name,
    };

    setStaticAdvances(prev => [newRecord, ...prev]);

    // Also add to static Daily Expense Register list (frontend-only) and ensure employee name resolves
    if (staticEmp) {
      setAllEmployees(prev =>
        prev.some(e => e.id === staticEmp.id)
          ? prev
          : [
              ...prev,
              {
                id: staticEmp.id,
                code: staticEmp.code,
                name: staticEmp.name,
                branchId: staticEmp.branchId,
                status: staticEmp.status,
              },
            ],
      );
    }
    const staticExpenseDto: ExpenseDto = {
      id: newRecord.id,
      expenseDate: newRecord.date,
      scope: newRecord.scope,
      branchId: newRecord.scope === 'Business' ? null : newRecord.storeId || null,
      categoryId: inlineCategory,
      subcategoryId: null,
      employeeId: newRecord.employeeId,
      paidVia: newRecord.paymentMethod,
      paymentAccount: newRecord.paymentReference,
      amount: newRecord.amount,
      comments: `${newRecord.reason} (${newRecord.paymentStatus} · ${newRecord.recoveryStatus})`,
      status: inlineStatus,
      locked: false,
      payrollPending: newRecord.paymentStatus !== 'Unpaid',
      payrollSyncStatus: newRecord.paymentStatus === 'Paid' ? 'Pending Sync' : newRecord.paymentStatus,
      version: 1,
    };
    setRawExpenses(prev => [staticExpenseDto, ...prev]);
    setStaticExpenses(prev => [staticExpenseDto, ...prev]);
    setStaticAuditLogs(prev => [
      {
        id: `AUD-${Date.now()}`,
        at: new Date().toISOString(),
        actor: newRecord.approvedBy || 'Owner / Admin',
        action: 'Created',
        target: `${newRecord.id} · ${empName} (${empCode})`,
        details: `Issued ${formatInrMoney(parsedAmt)} advance via ${newRecord.paymentMethod} (${newRecord.recoveryType})`,
        notes: newRecord.reason,
        attachmentName: newRecord.attachmentName,
      },
      ...prev,
    ]);

    setInlineAdvConfirmOpen(false);
    setInlineAmount('');
    setInlineComments('');
    setInlinePaymentAccount('');
    setInlineEmployeeId('');
    setInlineAttachment(null);
    if (inlineFileRef.current) inlineFileRef.current.value = '';
    setToast(`Employee advance ${newRecord.id} (${formatInrMoney(parsedAmt)}) recorded for ${empName}.`);
  };

  const handleRecordRepayment = (): void => {
    setRepErr('');
    const empFromStatic = STATIC_ADVANCE_EMPLOYEES.find(e => e.id === repEmpId);
    const empFromAdv = staticAdvances.find(a => a.employeeId === repEmpId);
    const emp = empFromStatic
      ? { id: empFromStatic.id, name: empFromStatic.name, code: empFromStatic.code }
      : empFromAdv
        ? { id: empFromAdv.employeeId, name: empFromAdv.employeeName, code: empFromAdv.employeeCode }
        : null;
    if (!emp) {
      setRepErr('Select an employee.');
      setRepConfirmOpen(false);
      return;
    }
    const summary = computeEmployeeAdvanceSummary(emp.id, staticAdvances, staticRepayments);
    const amt = Number(repAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setRepErr('Enter a valid repayment amount greater than 0.');
      setRepConfirmOpen(false);
      return;
    }
    if (amt > summary.previousOutstanding) {
      setRepErr(
        `Repayment amount (${formatInrMoney(amt)}) cannot exceed outstanding balance (${formatInrMoney(summary.previousOutstanding)}).`,
      );
      setRepConfirmOpen(false);
      return;
    }
    const trimmedRef = repRef.trim();
    if (
      trimmedRef &&
      staticRepayments.some(r => r.reference.toLowerCase() === trimmedRef.toLowerCase())
    ) {
      setRepErr(`Duplicate repayment reference "${trimmedRef}".`);
      setRepConfirmOpen(false);
      return;
    }

    const newRepayment: StaticAdvanceRepayment = {
      id: `REP-${new Date().getFullYear()}-${String(staticRepayments.length + 1).padStart(3, '0')}`,
      employeeId: emp.id,
      employeeName: emp.name,
      employeeCode: emp.code,
      amount: amt,
      date: repDate,
      method: repMethod,
      adjustmentMonth: repMonth,
      reference: trimmedRef || `RCPT-${Date.now().toString().slice(-6)}`,
      notes: repNotes.trim() || undefined,
    };

    // Apply repayment FIFO against employee's unrecovered/partially recovered advances
    let remainingToApply = amt;
    setStaticAdvances(prev =>
      prev.map(adv => {
        if (
          adv.employeeId !== emp.id ||
          adv.approvalStatus === 'Rejected' ||
          adv.paymentStatus === 'Unpaid' ||
          remainingToApply <= 0
        ) {
          return adv;
        }
        const pending = Math.max(0, adv.amount - adv.recoveredAmount);
        if (pending <= 0) return adv;
        const applied = Math.min(pending, remainingToApply);
        remainingToApply -= applied;
        const nextRecovered = adv.recoveredAmount + applied;
        const nextStatus: AdvanceRecoveryStatus =
          nextRecovered >= adv.amount ? 'Fully Recovered' : nextRecovered > 0 ? 'Partially Recovered' : 'Unrecovered';
        return { ...adv, recoveredAmount: nextRecovered, recoveryStatus: nextStatus };
      }),
    );

    setStaticRepayments(prev => [newRepayment, ...prev]);
    setStaticDeductions(prev => {
      let rem = amt;
      return prev.map(d => {
        if (d.employeeId !== emp.id || d.pendingAmount <= 0 || rem <= 0) return d;
        const applied = Math.min(d.pendingAmount, rem);
        rem -= applied;
        const nextPaid = d.paidAmount + applied;
        const nextPending = Math.max(0, d.totalAdvanceAmount - nextPaid);
        return {
          ...d,
          paidAmount: nextPaid,
          pendingAmount: nextPending,
          status: nextPending === 0 ? 'Closed' : 'Partially Paid',
        };
      });
    });
    setStaticAuditLogs(prev => [
      {
        id: `AUD-${Date.now()}`,
        at: new Date().toISOString(),
        actor: 'Owner / Admin',
        action: 'Repayment',
        target: `${newRepayment.id} · ${emp.name} (${emp.code})`,
        details: `Recorded repayment of ${formatInrMoney(amt)} via ${repMethod} (${repMonth})`,
        notes: repNotes.trim() || undefined,
      },
      ...prev,
    ]);
    setRepAmount('');
    setRepRef('');
    setRepNotes('');
    setRepConfirmOpen(false);
    setToast(`Repayment ${newRepayment.id} (${formatInrMoney(amt)}) recorded for ${emp.name}.`);
  };

  // Edit modal open / reload / save
  const populateEditModal = (record: ApiExpenseRecord): void => {
    setEditing(record);
    setEditForm({
      expenseDate: record.date,
      scope: record.scope,
      branchId: record.branchId ?? (permittedStores[0]?.id || ''),
      categoryId: record.categoryId,
      subcategoryId: record.subcategoryId,
      employeeId: record.employeeId ?? '',
      paidVia: record.paidVia,
      paymentAccount: record.paymentAccount,
      amount: String(record.amount),
      comments: record.comments,
      status: record.status === 'Draft' ? 'Draft' : 'Submitted',
      version: record.version,
    });
    setEditErr('');
    setEditVersionStale(false);
  };

  const openEditModal = async (row: ApiExpenseRecord): Promise<void> => {
    if (!perms.canUpdate) {
      setToast('You do not have permission to edit expenses.');
      return;
    }
    if (row.locked) {
      setToast('This expense is locked. Unlock the daily closing before editing.');
      return;
    }
    populateEditModal(row);
    try {
      const latestDto = await getExpense(row.id);
      const latestMapped = mapExpenseDtoToViewModel(latestDto, {
        storesById,
        categoriesById,
        subcategoriesById,
        employeesById,
        attachmentsByExpenseId: attachmentsMap,
      });
      populateEditModal(latestMapped);
    } catch {
      // Keep opened row values if get-by-id transient fetch fails; save will still validate version
    }
  };

  const reloadEditingExpense = async (): Promise<void> => {
    if (!editing) return;
    try {
      const latestDto = await getExpense(editing.id);
      const latestMapped = mapExpenseDtoToViewModel(latestDto, {
        storesById,
        categoriesById,
        subcategoriesById,
        employeesById,
        attachmentsByExpenseId: attachmentsMap,
      });
      populateEditModal(latestMapped);
      await refreshAllVisibleViews();
      setToast('Loaded latest expense version from server.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Unable to reload expense.');
      setEditErr(parsed.message);
    }
  };

  const handleSaveEdit = async (): Promise<void> => {
    if (!editing || !editForm) return;
    setEditErr('');
    setEditVersionStale(false);
    if (!perms.canUpdate) {
      setEditErr('You do not have permission to update expenses.');
      return;
    }

    const built = buildExpenseRequest(
      {
        expenseDate: editForm.expenseDate,
        scope: editForm.scope,
        branchId: editForm.scope === 'Business' ? '' : editForm.branchId,
        categoryId: editForm.categoryId,
        subcategoryId: editIsAdvance ? '' : editForm.subcategoryId,
        employeeId: editIsAdvance ? editForm.employeeId : '',
        paidVia: editForm.paidVia,
        paymentAccount: editForm.paymentAccount,
        amount: editForm.amount,
        comments: editForm.comments,
        status: editForm.status,
        version: editForm.version,
      },
      categoriesById,
      subcategoriesById,
      { isEdit: true, maxDate: todayStr() },
    );

    if (built.error || !built.payload) {
      setEditErr(built.error ?? 'Check expense fields.');
      return;
    }

    if (editing.id.startsWith('ADV-')) {
      const updater = (r: ExpenseDto): ExpenseDto =>
        r.id === editing.id
          ? {
              ...r,
              expenseDate: built.payload!.expenseDate,
              scope: built.payload!.scope,
              branchId: built.payload!.branchId,
              categoryId: built.payload!.categoryId,
              subcategoryId: built.payload!.subcategoryId,
              employeeId: built.payload!.employeeId,
              paidVia: built.payload!.paidVia,
              paymentAccount: built.payload!.paymentAccount,
              amount: built.payload!.amount,
              comments: built.payload!.comments,
              status: built.payload!.status,
              version: r.version + 1,
            }
          : r;
      setRawExpenses(prev => prev.map(updater));
      setStaticExpenses(prev => prev.map(updater));
      setStaticAdvances(prev =>
        prev.map(a =>
          a.id === editing.id
            ? {
                ...a,
                date: built.payload!.expenseDate,
                scope: built.payload!.scope,
                storeId: built.payload!.branchId ?? BUSINESS_SCOPE_ID,
                amount: built.payload!.amount,
                paymentReference: built.payload!.paymentAccount ?? a.paymentReference,
                reason: built.payload!.comments,
              }
            : a,
        ),
      );
      setStaticAuditLogs(prev => [
        {
          id: `AUD-${Date.now()}`,
          at: new Date().toISOString(),
          actor: 'Owner / Admin',
          action: 'Updated',
          target: `${editing.id} · ${editing.employeeName || editing.categoryName}`,
          details: `Updated advance amount to ${formatInrMoney(built.payload!.amount)} (${built.payload!.paidVia})`,
          notes: built.payload!.comments,
        },
        ...prev,
      ]);
      setEditing(null);
      setEditForm(null);
      setToast('Advance record updated.');
      return;
    }

    setEditSaving(true);
    try {
      await updateExpense(editing.id, built.payload);
      setEditing(null);
      setEditForm(null);
      await refreshAllVisibleViews();
      setToast('Expense updated successfully.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to update expense.');
      setEditErr(parsed.message);
      if (parsed.isVersionConflict) {
        setEditVersionStale(true);
      } else if (parsed.isClosingLocked) {
        setConflictBanner({ message: parsed.message, canRefresh: true });
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleEditAttachmentUpload = async (file: File | undefined): Promise<void> => {
    if (!file || !editing) return;
    setEditErr('');
    const fileErr = validateAttachmentFile(file);
    if (fileErr) {
      setEditErr(fileErr);
      return;
    }
    const replacing = Boolean(editing.attachment?.knownPresent);
    setEditAttachmentLoading(true);
    setUploadProgress({ target: 'edit', fileName: file.name, percent: 0 });
    try {
      const dto = await uploadExpenseAttachment(editing.id, file, percent => {
        setUploadProgress({ target: 'edit', fileName: file.name, percent });
      });
      const meta = attachmentDtoToMeta(dto);
      setAttachmentsByExpenseId(prev => ({ ...prev, [editing.id]: meta }));
      setEditing(prev => (prev ? { ...prev, attachment: meta } : prev));
      setToast(replacing ? 'Attachment replaced.' : 'Attachment uploaded.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Attachment upload failed.');
      setEditErr(parsed.message);
    } finally {
      setEditAttachmentLoading(false);
      setUploadProgress(prev => (prev?.target === 'edit' ? null : prev));
    }
  };

  const handleEditAttachmentRemove = async (): Promise<void> => {
    if (!editing) return;
    setEditErr('');
    setEditAttachmentLoading(true);
    try {
      await deleteExpenseAttachment(editing.id);
      setAttachmentsByExpenseId(prev => ({
        ...prev,
        [editing.id]: { name: '', type: '', knownPresent: false, knownMissing: true },
      }));
      setEditing(prev => (prev ? { ...prev, attachment: undefined } : prev));
      setToast('Attachment removed.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Unable to remove attachment.');
      if (parsed.status === 404) {
        setToast('No attachment present to remove.');
      } else {
        setEditErr(parsed.message);
      }
    } finally {
      setEditAttachmentLoading(false);
    }
  };

  // Delete expense confirm handler
  const handleConfirmDeleteExpense = async (): Promise<void> => {
    if (!deleteTarget) return;
    setDeleteErr('');
    if (!perms.canDelete) {
      setDeleteErr('You do not have permission to delete expenses.');
      return;
    }
    if (deleteTarget.id.startsWith('ADV-')) {
      setRawExpenses(prev => prev.filter(r => r.id !== deleteTarget.id));
      setStaticExpenses(prev => prev.filter(r => r.id !== deleteTarget.id));
      setStaticAdvances(prev => prev.filter(a => a.id !== deleteTarget.id));
      setStaticDeductions(prev => prev.filter(d => d.advanceId !== deleteTarget.id));
      setStaticAuditLogs(prev => [
        {
          id: `AUD-${Date.now()}`,
          at: new Date().toISOString(),
          actor: 'Owner / Admin',
          action: 'Deleted',
          target: `${deleteTarget.id} · ${deleteTarget.employeeName || deleteTarget.categoryName}`,
          details: `Deleted advance (${formatInrMoney(deleteTarget.amount)})`,
          notes: deleteReason.trim() || undefined,
        },
        ...prev,
      ]);
      setDeleteTarget(null);
      setDeleteReason('');
      setToast('Advance record deleted.');
      return;
    }
    setDeleteSubmitting(true);
    try {
      await deleteExpense(deleteTarget.id, deleteReason);
      setDeleteTarget(null);
      setDeleteReason('');
      await refreshAllVisibleViews();
      setToast('Expense deleted.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to delete expense.');
      setDeleteErr(parsed.message);
      if (parsed.isClosingLocked) {
        setConflictBanner({ message: parsed.message, canRefresh: true });
      }
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // Payroll Sync handlers
  const handleSinglePayrollSync = async (expense: ApiExpenseRecord): Promise<void> => {
    if (expense.id.startsWith('ADV-')) {
      const adv = staticAdvances.find(a => a.id === expense.id);
      const syncUpdater = (r: ExpenseDto): ExpenseDto =>
        r.id === expense.id ? { ...r, payrollSyncStatus: 'Synced', payrollPending: false } : r;
      setRawExpenses(prev => prev.map(syncUpdater));
      setStaticExpenses(prev => prev.map(syncUpdater));
      setStaticAdvances(prev =>
        prev.map(a => (a.id === expense.id ? { ...a, syncedToPayroll: true } : a)),
      );
      if (adv) {
        setStaticDeductions(prev => {
          const exists = prev.some(d => d.advanceId === adv.id);
          if (exists) return prev;
          const pending = Math.max(0, adv.amount - adv.recoveredAmount);
          return [
            {
              id: `DED-${Date.now().toString().slice(-6)}`,
              advanceId: adv.id,
              employeeId: adv.employeeId,
              employeeName: adv.employeeName,
              employeeCode: adv.employeeCode,
              adjustmentMonth: adv.adjustmentMonth,
              totalAdvanceAmount: adv.amount,
              installmentAmount: adv.monthlyRecoveryAmount,
              paidAmount: adv.recoveredAmount,
              pendingAmount: pending,
              recoveryType: adv.recoveryType,
              expectedReturnDate: adv.customReturnDate,
              status: pending === 0 ? 'Closed' : adv.recoveredAmount > 0 ? 'Partially Paid' : 'Yet to Pay',
              syncedAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      }
      setStaticAuditLogs(prev => [
        {
          id: `AUD-${Date.now()}`,
          at: new Date().toISOString(),
          actor: 'Owner / Admin',
          action: 'Synced',
          target: `${expense.id} · ${expense.employeeName || 'Employee'}`,
          details: `Synced ${formatInrMoney(expense.amount)} advance deduction to Payroll`,
          notes: expense.comments || undefined,
        },
        ...prev,
      ]);
      setToast('Payroll sync updated: Synced to Salary Calculation (Static)');
      return;
    }
    if (!perms.canUpdate) {
      setToast('Update permission required to sync payroll advances.');
      return;
    }
    try {
      const res = await syncExpenseToPayroll(expense.id);
      await refreshAllVisibleViews();
      if (res.error) {
        setToast(`Payroll sync notice: ${res.error}`);
      } else {
        setToast(`Payroll sync updated: ${res.syncStatus}`);
      }
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to sync expense with Payroll.');
      setToast(parsed.message);
    }
  };

  const _handleBatchPayrollSync = async (): Promise<void> => {
    if (!perms.canUpdate) {
      setToast('Update permission required to sync pending advances.');
      return;
    }
    setClosingBusy(true);
    try {
      const results = await syncPeriodExpensesToPayroll();
      await refreshAllVisibleViews();
      setToast(
        results.length > 0
          ? `Processed ${results.length} salary advance sync item(s).`
          : 'No pending salary advances required payroll sync.',
      );
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Payroll sync failed.');
      setToast(parsed.message);
    } finally {
      setClosingBusy(false);
    }
  };

  // Category & Subcategory handlers
  const resetCategoryForm = (): void => {
    setEditCatId('');
    setCatName('');
    setCatCode('');
    setCatActive(true);
    setCatAdvance(false);
    setCatErr('');
  };

  const handleSaveCategory = async (): Promise<void> => {
    setCatErr('');
    const name = catName.trim();
    if (!name) {
      setCatErr('Category name is required.');
      return;
    }
    if (editCatId && !perms.canUpdate) {
      setCatErr('Update permission required.');
      return;
    }
    if (!editCatId && !perms.canCreate) {
      setCatErr('Create permission required.');
      return;
    }
    setCatSaving(true);
    try {
      const body = {
        code: catCode.trim() || null,
        name,
        active: catActive,
        advance: catAdvance,
      };
      if (editCatId) {
        const updated = await updateCategory(editCatId, body);
        const existing = categoriesById.get(editCatId);
        const nextCat: ExpenseCategoryDto = {
          id: updated?.id || editCatId,
          code: updated?.code ?? body.code,
          name: updated?.name || body.name,
          active: updated?.active ?? body.active,
          advance: updated?.advance ?? Boolean(body.advance),
        };
        masterMutationSeqRef.current += 1;
        setCategories(prev => upsertMasterById(prev, existing ? { ...existing, ...nextCat } : nextCat));
        if (!nextCat.active && inlineCategory === nextCat.id) {
          setInlineCategory('');
          setInlineSubcategory('');
          setInlineEmployeeId('');
        }
        setToast('Category updated.');
      } else {
        const created = await createCategory(body);
        if (created?.id) {
          const nextCat: ExpenseCategoryDto = {
            id: created.id,
            code: created.code ?? body.code,
            name: created.name || body.name,
            active: created.active ?? body.active,
            advance: created.advance ?? Boolean(body.advance),
          };
          masterMutationSeqRef.current += 1;
          setCategories(prev => upsertMasterById(prev, nextCat));
        }
        setToast('Category created.');
      }
      resetCategoryForm();
      await refreshAllVisibleViews();
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to save category.');
      setCatErr(parsed.message);
    } finally {
      setCatSaving(false);
    }
  };

  const handleToggleCategoryActive = async (c: ExpenseCategoryDto): Promise<void> => {
    if (!perms.canUpdate) {
      setToast('Update permission required.');
      return;
    }
    try {
      const updated = await updateCategory(c.id, {
        code: c.code,
        name: c.name,
        active: !c.active,
        advance: Boolean(c.advance),
      });
      const nextCat: ExpenseCategoryDto = {
        ...c,
        ...(updated && updated.id ? updated : {}),
        active: updated?.active ?? !c.active,
        advance: updated?.advance ?? Boolean(c.advance),
      };
      masterMutationSeqRef.current += 1;
      setCategories(prev => upsertMasterById(prev, nextCat));
      if (!nextCat.active && inlineCategory === c.id) {
        setInlineCategory('');
        setInlineSubcategory('');
        setInlineEmployeeId('');
      }
      if (editCatId === c.id) {
        setCatActive(nextCat.active);
      }
      await refreshAllVisibleViews();
      setToast(`${c.name} ${c.active ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setToast(extractExpenseApiError(err, 'Failed to toggle category status.').message);
    }
  };

  const resetSubcategoryForm = (): void => {
    setEditSubId('');
    setSubCatId('');
    setSubName('');
    setSubCode('');
    setSubActive(true);
    setSubCapital(false);
    setSubEmployeeId('');
    setSubErr('');
  };

  const handleSaveSubcategory = async (): Promise<void> => {
    setSubErr('');
    const name = subName.trim();
    if (!subCatId) {
      setSubErr('Parent category is required.');
      return;
    }
    if (!name) {
      setSubErr('Subcategory name is required.');
      return;
    }
    if (editSubId && !perms.canUpdate) {
      setSubErr('Update permission required.');
      return;
    }
    if (!editSubId && !perms.canCreate) {
      setSubErr('Create permission required.');
      return;
    }
    setSubSaving(true);
    try {
      const body = {
        categoryId: subCatId,
        code: subCode.trim() || null,
        name,
        active: subActive,
        capital: subCapital,
        employeeId: subEmployeeId || null,
      };
      if (editSubId) {
        const updated = await updateSubcategory(editSubId, body);
        const existing = subcategoriesById.get(editSubId);
        const nextSub: ExpenseSubcategoryDto = {
          id: updated?.id || editSubId,
          categoryId: updated?.categoryId || body.categoryId,
          code: updated?.code ?? body.code,
          name: updated?.name || body.name,
          active: updated?.active ?? body.active,
          capital: updated?.capital ?? Boolean(body.capital),
          employeeId: updated?.employeeId ?? body.employeeId,
        };
        masterMutationSeqRef.current += 1;
        setSubcategories(prev => upsertMasterById(prev, existing ? { ...existing, ...nextSub } : nextSub));
        if (!nextSub.active && inlineSubcategory === nextSub.id) {
          setInlineSubcategory('');
        }
        setToast('Subcategory updated.');
      } else {
        const created = await createSubcategory(body);
        if (created?.id) {
          const nextSub: ExpenseSubcategoryDto = {
            id: created.id,
            categoryId: created.categoryId || body.categoryId,
            code: created.code ?? body.code,
            name: created.name || body.name,
            active: created.active ?? body.active,
            capital: created.capital ?? Boolean(body.capital),
            employeeId: created.employeeId ?? body.employeeId,
          };
          masterMutationSeqRef.current += 1;
          setSubcategories(prev => upsertMasterById(prev, nextSub));
        }
        setToast('Subcategory created.');
      }
      resetSubcategoryForm();
      await refreshAllVisibleViews();
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to save subcategory.');
      setSubErr(parsed.message);
    } finally {
      setSubSaving(false);
    }
  };

  const handleToggleSubcategoryActive = async (s: ExpenseSubcategoryDto): Promise<void> => {
    if (!perms.canUpdate) {
      setToast('Update permission required.');
      return;
    }
    try {
      const updated = await updateSubcategory(s.id, {
        categoryId: s.categoryId,
        code: s.code,
        name: s.name,
        active: !s.active,
        capital: Boolean(s.capital),
        employeeId: s.employeeId,
      });
      const nextSub: ExpenseSubcategoryDto = {
        ...s,
        ...(updated && updated.id ? updated : {}),
        active: updated?.active ?? !s.active,
        capital: updated?.capital ?? Boolean(s.capital),
      };
      masterMutationSeqRef.current += 1;
      setSubcategories(prev => upsertMasterById(prev, nextSub));
      if (!nextSub.active && inlineSubcategory === s.id) {
        setInlineSubcategory('');
      }
      if (editSubId === s.id) {
        setSubActive(nextSub.active);
      }
      await refreshAllVisibleViews();
      setToast(`${s.name} ${s.active ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setToast(extractExpenseApiError(err, 'Failed to toggle subcategory status.').message);
    }
  };

  const handleConfirmMasterDelete = async (): Promise<void> => {
    if (!confirmDeleteMaster) return;
    setMasterDeleteErr('');
    if (!perms.canDelete) {
      setMasterDeleteErr('Delete permission required.');
      return;
    }
    setMasterDeleteBusy(true);
    try {
      if (confirmDeleteMaster.kind === 'category') {
        const deletedId = confirmDeleteMaster.item.id;
        await deleteCategory(deletedId);
        masterMutationSeqRef.current += 1;
        setCategories(prev => prev.filter(c => c.id !== deletedId));
        setSubcategories(prev => prev.filter(s => s.categoryId !== deletedId));
        if (inlineCategory === deletedId) {
          setInlineCategory('');
          setInlineSubcategory('');
          setInlineEmployeeId('');
        }
        setToast(`Category "${confirmDeleteMaster.item.name}" deleted.`);
      } else {
        const deletedId = confirmDeleteMaster.item.id;
        await deleteSubcategory(deletedId);
        masterMutationSeqRef.current += 1;
        setSubcategories(prev => prev.filter(s => s.id !== deletedId));
        if (inlineSubcategory === deletedId) {
          setInlineSubcategory('');
        }
        setToast(`Subcategory "${confirmDeleteMaster.item.name}" deleted.`);
      }
      setConfirmDeleteMaster(null);
      await refreshAllVisibleViews();
    } catch (err) {
      setMasterDeleteErr(extractExpenseApiError(err, 'Unable to delete item.').message);
    } finally {
      setMasterDeleteBusy(false);
    }
  };

  // Daily Closing & Period handlers
  const handleConfirmLockDay = async (): Promise<void> => {
    setClosingModalErr('');
    if (!perms.canLock) {
      setClosingModalErr('Update permission is required to lock a day.');
      return;
    }
    setClosingBusy(true);
    try {
      await lockClosing({
        branchId: closingBranchParam,
        date: closingDate,
        reason: lockReasonInput.trim() || null,
      });
      setLockModalOpen(false);
      setLockReasonInput('');
      await refreshAllVisibleViews();
      setToast('Daily closing locked.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to lock day.');
      setClosingModalErr(parsed.message);
      if (parsed.isConflict) {
        setConflictBanner({ message: parsed.message, canRefresh: true });
      }
    } finally {
      setClosingBusy(false);
    }
  };

  const handleConfirmUnlockDay = async (): Promise<void> => {
    setClosingModalErr('');
    if (!perms.canUnlock) {
      setClosingModalErr('Update permission is required to unlock a day.');
      return;
    }
    if (!unlockReasonInput.trim()) {
      setClosingModalErr('Correction reason is required to unlock a closed day.');
      return;
    }
    setClosingBusy(true);
    try {
      await unlockClosing({
        branchId: closingBranchParam,
        date: closingDate,
        reason: unlockReasonInput.trim(),
      });
      setUnlockModalOpen(false);
      setUnlockReasonInput('');
      await refreshAllVisibleViews();
      setToast('Daily closing unlocked for corrections.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to unlock day.');
      setClosingModalErr(parsed.message);
      if (parsed.isConflict) {
        setConflictBanner({ message: parsed.message, canRefresh: true });
      }
    } finally {
      setClosingBusy(false);
    }
  };

  const _handleFinalizePeriod = async (): Promise<void> => {
    if (!perms.canFinalize) {
      setToast('Update permission is required to finalize periods.');
      return;
    }
    if (!isValidIsoDate(periodFrom) || !isValidIsoDate(periodTo) || periodFrom > periodTo) {
      setToast('Select a valid period start and end date.');
      return;
    }
    setClosingBusy(true);
    try {
      await finalizePeriod({
        branchId: closingBranchParam,
        periodFrom,
        periodTo,
      });
      await refreshAllVisibleViews();
      setToast('Financial period finalized.');
    } catch (err) {
      const parsed = extractExpenseApiError(err, 'Failed to finalize period.');
      setToast(parsed.message);
      if (parsed.isConflict) {
        setConflictBanner({ message: parsed.message, canRefresh: true });
      }
    } finally {
      setClosingBusy(false);
    }
  };

  const handleConfirmReopenPeriod = async (): Promise<void> => {
    if (!reopenPeriodTarget) return;
    setReopenModalErr('');
    if (!reopenReasonInput.trim()) {
      setReopenModalErr('Reason is required to reopen a period.');
      return;
    }
    setClosingBusy(true);
    try {
      await reopenPeriod(reopenPeriodTarget.id, reopenReasonInput.trim());
      setReopenPeriodTarget(null);
      setReopenReasonInput('');
      await refreshAllVisibleViews();
      setToast('Financial period reopened.');
    } catch (err) {
      setReopenModalErr(extractExpenseApiError(err, 'Failed to reopen period.').message);
    } finally {
      setClosingBusy(false);
    }
  };

  // Register filtering
  const activeColFilterEntries = useMemo(
    () =>
      (Object.entries(colFilters) as [RegisterColumnKey, ColumnFilterSpec][]).filter(([col, spec]) =>
        Boolean(spec && isColumnFilterActive(FILTERABLE_COLUMNS[col].kind, spec)),
      ),
    [colFilters],
  );
  const hasActiveRegisterFilters = activeColFilterEntries.length > 0 || regSearch.trim() !== '';

  const registerExpenses = useMemo(() => {
    const needle = regSearch.trim().toLowerCase();
    return mappedExpenses.filter(e => {
      if (needle) {
        const haystack = [
          formatExpenseDate(e.date),
          e.date,
          e.storeName,
          e.scope,
          e.categoryName,
          e.subcategoryName || '',
          e.comments || '',
          e.paidVia,
          e.paymentAccount || '',
          String(e.amount),
          e.attachment?.name || '',
          e.locked ? 'Locked' : e.status,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      for (const [col, spec] of activeColFilterEntries) {
        if (!matchesRegisterColumnFilter(col, spec, e)) return false;
      }
      return true;
    });
  }, [mappedExpenses, regSearch, activeColFilterEntries]);

  const registerDropdownOptions = useMemo((): Partial<Record<RegisterColumnKey, string[]>> => {
    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    return {
      Store: uniqSort([
        'Business / Owner',
        ...permittedStores.map(s => s.name),
        ...mappedExpenses.map(e => e.storeName),
      ]),
      Scope: ['Store', 'Business'],
      Category: uniqSort([
        ...categories.map(c => c.name),
        ...mappedExpenses.map(e => e.categoryName),
      ]),
      Subcategory: uniqSort([
        ...subcategories.map(s => s.name),
        ...mappedExpenses.map(e => e.subcategoryName || '-'),
      ]),
      'Paid Via': uniqSort([...paymentMethods, ...mappedExpenses.map(e => e.paidVia)]),
      Status: ['Submitted', 'Draft', 'Locked'],
    };
  }, [permittedStores, mappedExpenses, categories, subcategories, paymentMethods]);

  const clearAllRegisterFilters = (): void => {
    setColFilters({});
    setRegSearch('');
    setOpenColFilter(null);
  };

  const toggleColumnFilter = (col: RegisterColumnKey, btn: HTMLButtonElement): void => {
    setOpenColFilter(prev => (prev?.col === col ? null : { col, anchorEl: btn }));
  };

  const applyColumnFilter = (col: RegisterColumnKey, spec: ColumnFilterSpec | null): void => {
    setColFilters(prev => {
      const next = { ...prev };
      if (!spec) delete next[col];
      else next[col] = spec;
      return next;
    });
    setOpenColFilter(null);
  };

  // Activity table local filtering
  const activeActFilterEntries = useMemo(
    () =>
      (Object.entries(actColFilters) as [ActivityColumnKey, ColumnFilterSpec][]).filter(([col, spec]) =>
        Boolean(spec && isColumnFilterActive(ACTIVITY_FILTERABLE_COLUMNS[col].kind, spec)),
      ),
    [actColFilters],
  );
  const hasActiveActivityFilters = activeActFilterEntries.length > 0 || actSearch.trim() !== '';

  const filteredActivityLogs = useMemo(() => {
    const needle = actSearch.trim().toLowerCase();
    return actItems.filter(l => {
      if (needle) {
        const haystack = [
          l.dateLabel,
          l.timeLabel,
          l.at,
          l.actor,
          l.action,
          l.moduleLabel,
          l.category,
          l.storeName,
          l.text,
          l.reason,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      for (const [col, spec] of activeActFilterEntries) {
        if (!matchesActivityColumnFilter(col, spec, l)) return false;
      }
      return true;
    });
  }, [actItems, actSearch, activeActFilterEntries]);

  const activityDropdownOptions = useMemo((): Partial<Record<ActivityColumnKey, string[]>> => {
    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    return {
      Actor: uniqSort(actItems.map(l => l.actor)),
      Action: uniqSort(actItems.map(l => l.action)),
      Module: uniqSort(actItems.map(l => l.moduleLabel)),
      'Store / Business': uniqSort(actItems.map(l => l.storeName)),
    };
  }, [actItems]);

  // CSV Exports
  const handleExportRegisterCsv = async (): Promise<void> => {
    try {
      const blob = await exportExpensesCsv();
      triggerBlobDownload(blob, `expenses_register_${todayStr()}.csv`);
    } catch (err) {
      setToast(extractExpenseApiError(err, 'Failed to export expenses CSV.').message);
    }
  };

  const maxSelectableDate = todayStr();

  const currentTitle = TABS.find(t => t.key === tab)?.label || 'Expenses';
  const currentDesc = TABS.find(t => t.key === tab)?.desc || '';

  /* ---------- RENDER: Dashboard ---------- */
  const renderDashboard = (): ReactNode => {
    const totals = computeExpenseStats(mappedDashboardExpenses);
    const useServerFallback =
      mappedDashboardExpenses.length === 0 &&
      dashFromDate === dashToDate &&
      dashStoreFilter !== BUSINESS_SCOPE_ID &&
      dashDto !== null &&
      dashDto.totalExpenses > 0;
    const isOwnerOnlyFilter = dashStoreFilter === BUSINESS_SCOPE_ID;
    const isSpecificStoreFilter = Boolean(dashStoreFilter) && !isOwnerOnlyFilter;

    const displayStoreOperating = useServerFallback ? dashDto.operatingExpenses : totals.storeOperating;
    const displayStoreCashOut = useServerFallback ? dashDto.cashOut : totals.storeCashOut;
    const displayStoreBankOut = useServerFallback ? dashDto.bankOut : totals.storeBankOut;
    const displayStoreOtherOut = useServerFallback ? dashDto.otherOut : totals.storeOtherOut;
    const totalOutflow = useServerFallback
      ? displayStoreCashOut + displayStoreBankOut + displayStoreOtherOut
      : totals.cashOut + totals.bankOut + totals.otherOut;

    const outflowLabel = isOwnerOnlyFilter
      ? 'Owner Cash & Bank Outflow'
      : isSpecificStoreFilter
        ? 'Store Cash & Bank Outflow'
        : 'Total Cash & Bank Outflow';
    const outflowSub = isOwnerOnlyFilter
      ? `Owner scope only · Cash ${formatInrMoney(totals.businessCashOut)} | Bank ${formatInrMoney(totals.businessBankOut)}`
      : isSpecificStoreFilter
        ? `Store scope only · Cash ${formatInrMoney(displayStoreCashOut)} | Bank ${formatInrMoney(displayStoreBankOut)}`
        : `Store: Cash ${formatInrMoney(displayStoreCashOut)} · Bank ${formatInrMoney(displayStoreBankOut)} | Owner: Cash ${formatInrMoney(totals.businessCashOut)} · Bank ${formatInrMoney(totals.businessBankOut)}`;

    const storeOperatingSub = isOwnerOnlyFilter
      ? 'Filtered to Business / Owner scope'
      : `${totals.storeCount} store entries (excludes Owner & Advance)`;
    const businessOwnerSub = isSpecificStoreFilter
      ? 'Filtered to selected store'
      : totals.businessCount > 0
        ? `${totals.businessCount} owner entries · Cash ${formatInrMoney(totals.businessCashOut)} | Bank ${formatInrMoney(totals.businessBankOut)}`
        : 'Separate Business / Owner scope (0 entries)';

    const storeRowsSource: { id: string; name: string }[] = [
      ...permittedStores.map(s => ({ id: s.id, name: s.name })),
      ...(perms.isAdmin || perms.allowedStoreIds.length === 0
        ? [{ id: BUSINESS_SCOPE_ID, name: 'Business / Owner' }]
        : []),
    ].filter(s => !dashStoreFilter || dashStoreFilter === s.id);

    const flatSummaryRows: DashSummaryRow[] = storeRowsSource.flatMap(s => {
      const ex = mappedDashboardExpenses.filter(e =>
        s.id === BUSINESS_SCOPE_ID ? e.scope === 'Business' : e.scope === 'Store' && e.branchId === s.id,
      );
      const t = computeExpenseStats(ex);
      const cats = [
        ...ex
          .reduce((m, e) => {
            const key = `${e.categoryId}||${e.subcategoryName || '-'}`;
            const cur = m.get(key) || {
              category: e.categoryName || '-',
              sub: e.subcategoryName || '-',
              amount: 0,
            };
            cur.amount += e.amount;
            m.set(key, cur);
            return m;
          }, new Map<string, { category: string; sub: string; amount: number }>())
          .values(),
      ].sort(
        (a, b) =>
          b.amount - a.amount || a.category.localeCompare(b.category) || a.sub.localeCompare(b.sub),
      );

      if (cats.length === 0) {
        return [
          {
            key: `${s.id}::empty`,
            storeName: s.name,
            category: '-',
            subcategory: '-',
            expenseAmount: 0,
            isFirstForStore: true,
            total: t.total,
            cashOut: t.cashOut,
            bankOut: t.bankOut,
            salaryAdvance: t.salaryAdvance,
          },
        ];
      }

      return cats.map((c, idx) => ({
        key: `${s.id}::${c.category}::${c.sub}::${idx}`,
        storeName: s.name,
        category: c.category,
        subcategory: c.sub,
        expenseAmount: c.amount,
        isFirstForStore: idx === 0,
        total: t.total,
        cashOut: t.cashOut,
        bankOut: t.bankOut,
        salaryAdvance: t.salaryAdvance,
      }));
    });

    const filteredSummaryRows = flatSummaryRows.filter(r => {
      for (const [col, spec] of dashSumFilterState.activeEntries) {
        if (!matchesDashSummaryFilter(col, spec, r)) return false;
      }
      return true;
    });

    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    const dashSumDropdownOptions = {
      'Store / Business': uniqSort(flatSummaryRows.map(r => r.storeName)),
      Category: uniqSort(flatSummaryRows.map(r => r.category)),
      Subcategory: uniqSort(flatSummaryRows.map(r => r.subcategory)),
    };

    const sumPageSize = 10;
    const sumTotalPages = Math.max(1, Math.ceil(filteredSummaryRows.length / sumPageSize));
    const sumPage = Math.min(dashStorePage, sumTotalPages);
    const sumStart = (sumPage - 1) * sumPageSize;
    const sumPaged = filteredSummaryRows.slice(sumStart, sumStart + sumPageSize);
    const sumCols: { key: string; render: (r: DashSummaryRow) => ReactNode }[] = [
      {
        key: 'Store / Business',
        render: r => (
          <span className="exp-sum-store-cell">
            <strong>{r.storeName}</strong>
          </span>
        ),
      },
      {
        key: 'Category',
        render: r =>
          r.category.toLowerCase().includes('advance') ? (
            <span className="exp-adv-cat-tag">{r.category}</span>
          ) : (
            <span className={r.category === '-' ? 'exp-muted' : ''}>{r.category}</span>
          ),
      },
      { key: 'Subcategory', render: r => <span className={r.subcategory === '-' ? 'exp-muted' : ''}>{r.subcategory}</span> },
      {
        key: 'Expense Amount (\u20B9)',
        render: r => (
          <span className={`exp-sum-num${r.expenseAmount === 0 ? ' is-zero' : ''}`}>
            {formatInrMoney(r.expenseAmount)}
          </span>
        ),
      },
      {
        key: 'Total Expenses',
        render: r =>
          r.isFirstForStore ? (
            <strong className={`exp-sum-num${r.total === 0 ? ' is-zero' : ''}`}>
              {formatInrMoney(r.total)}
            </strong>
          ) : (
            <span className="exp-muted">—</span>
          ),
      },
      {
        key: 'Cash Out',
        render: r =>
          r.isFirstForStore ? (
            <span className={`exp-sum-num${r.cashOut === 0 ? ' is-zero' : ''}`}>
              {formatInrMoney(r.cashOut)}
            </span>
          ) : (
            <span className="exp-muted">—</span>
          ),
      },
      {
        key: 'Bank / UPI Out',
        render: r =>
          r.isFirstForStore ? (
            <span className={`exp-sum-num${r.bankOut === 0 ? ' is-zero' : ''}`}>
              {formatInrMoney(r.bankOut)}
            </span>
          ) : (
            <span className="exp-muted">—</span>
          ),
      },
      {
        key: 'Salary Advance',
        render: r =>
          r.isFirstForStore ? (
            <strong className={`exp-sum-num${r.salaryAdvance > 0 ? ' is-adv' : ' is-zero'}`}>
              {formatInrMoney(r.salaryAdvance)}
            </strong>
          ) : (
            <span className="exp-muted">—</span>
          ),
      },
    ];
    const visibleSumCols = dashStoreCols.visibleIndices.map(i => sumCols[i]).filter(Boolean);

    return (
      <>
        <div className="att-filter-bar">
          <div className="att-inline">
            <select
              aria-label="Dashboard store filter"
              value={dashStoreFilter}
              onChange={e => {
                setDashStoreFilter(e.target.value);
                setDashStorePage(1);
              }}
            >
              <option value="">All stores / Business</option>
              {permittedStores.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              {(perms.isAdmin || perms.allowedStoreIds.length === 0) && (
                <option value={BUSINESS_SCOPE_ID}>Business / Owner</option>
              )}
            </select>
            <input
              type="date"
              aria-label="Dashboard from date"
              value={dashFromDate}
              max={dashToDate && dashToDate < maxSelectableDate ? dashToDate : maxSelectableDate}
              onChange={e => {
                const next = updateDateRangeFrom(e.target.value, dashToDate, maxSelectableDate);
                setDashFromDate(next.from);
                if (next.to !== dashToDate) setDashToDate(next.to);
                setDashStorePage(1);
              }}
            />
            <input
              type="date"
              aria-label="Dashboard to date"
              value={dashToDate}
              min={dashFromDate || undefined}
              max={maxSelectableDate}
              onChange={e => {
                const next = updateDateRangeTo(dashFromDate, e.target.value, maxSelectableDate);
                setDashToDate(next.to);
                setDashStorePage(1);
              }}
            />
            <button type="button" className="mini" disabled={dashLoading} onClick={() => void loadDashboardData()}>
              {dashLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {dashError && (
          <div className="exp-alert-banner" role="alert">
            <span className="exp-alert-banner-msg">{dashError}</span>
            <button type="button" className="mini" onClick={() => void loadDashboardData()}>
              Retry
            </button>
          </div>
        )}

        <div className="att-stats exp-stats">
          <Stat
            label="Store Operating Expenses"
            value={formatInrMoney(displayStoreOperating)}
            icon={<Icon name="register" size={18} />}
            tone="bad"
            sub={storeOperatingSub}
          />
          <Stat
            label="Business / Owner Expenses"
            value={formatInrMoney(totals.businessTotal)}
            icon={<Icon name="branches" size={18} />}
            tone="info"
            sub={businessOwnerSub}
          />
          <Stat
            label="Salary Advance"
            value={formatInrMoney(totals.salaryAdvance)}
            icon={<Icon name="reports" size={18} />}
            tone="warn"
            sub="Tracked separately (excluded from Operating)"
          />
          <Stat
            label={outflowLabel}
            value={formatInrMoney(totalOutflow)}
            icon={<Icon name="check" size={18} />}
            tone="ok"
            sub={outflowSub}
          />
        </div>

        <Card
          title="Store / Business Summary"
          icon={<Icon name="branches" size={18} />}
          right={
            <div className="att-inline">
              <span className="exp-scope-hint">Store Operating excludes Business / Owner &amp; Salary Advances</span>
              {dashSumFilterState.hasActive && (
                <button type="button" className="exp-clear-all-btn" onClick={dashSumFilterState.clearAll}>
                  <Icon name="reset" size={13} />
                  <span>Clear All Filters ({dashSumFilterState.activeEntries.length})</span>
                </button>
              )}
              <span className="exp-count-pill">{filteredSummaryRows.length} records</span>
              {dashStoreCols.control}
            </div>
          }
        >
          {flatSummaryRows.length === 0 ? (
            <p className="att-empty">No stores found.</p>
          ) : (
            <div className="att-tbl-wrap exp-register-tbl">
              <div className="att-scroll">
                <table>
                  <thead>
                    <tr>{visibleSumCols.map(c => <th key={c.key}>{dashSumFilterState.renderHead(c.key)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {filteredSummaryRows.length === 0 ? (
                      <tr>
                        <td colSpan={visibleSumCols.length} className="exp-table-empty-cell">
                          <span>No store summary rows match the active filters.</span>
                          <button type="button" className="exp-cf-link" onClick={dashSumFilterState.clearAll}>
                            Clear All Filters
                          </button>
                        </td>
                      </tr>
                    ) : (
                      sumPaged.map(r => (
                        <tr key={r.key}>{visibleSumCols.map(c => <td key={c.key}>{c.render(r)}</td>)}</tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {filteredSummaryRows.length > 0 && (
                <div className="att-pag" role="navigation" aria-label="Table pagination">
                  <div className="att-pag-size">
                    <span>Rows per page:</span>
                    <select className="att-pag-select" aria-label="Rows per page" value={sumPageSize} disabled>
                      <option value={sumPageSize}>{sumPageSize}</option>
                    </select>
                  </div>
                  <span className="att-pag-range">
                    {sumStart + 1}–{Math.min(sumStart + sumPageSize, filteredSummaryRows.length)} of {filteredSummaryRows.length}
                  </span>
                  <div className="att-pag-ctrl">
                    <button type="button" className="att-pag-icon-btn" disabled={sumPage <= 1} onClick={() => setDashStorePage(1)} aria-label="First page" title="First page">
                      <Icon name="chevronsLeft" size={16} />
                    </button>
                    <button type="button" className="att-pag-icon-btn" disabled={sumPage <= 1} onClick={() => setDashStorePage(sumPage - 1)} aria-label="Previous page" title="Previous page">
                      <Icon name="chevLeft" size={16} />
                    </button>
                    <button type="button" className="att-pag-icon-btn" disabled={sumPage >= sumTotalPages} onClick={() => setDashStorePage(sumPage + 1)} aria-label="Next page" title="Next page">
                      <Icon name="chevRight" size={16} />
                    </button>
                    <button type="button" className="att-pag-icon-btn" disabled={sumPage >= sumTotalPages} onClick={() => setDashStorePage(sumTotalPages)} aria-label="Last page" title="Last page">
                      <Icon name="chevronsRight" size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        {dashSumFilterState.openFilter && tab === 'dashboard' && (
          <ColumnFilterPopover
            key={`dash-sum-${dashSumFilterState.openFilter.col}`}
            col={dashSumFilterState.openFilter.col}
            meta={DASH_SUMMARY_FILTERABLE_COLUMNS[dashSumFilterState.openFilter.col]}
            anchorEl={dashSumFilterState.openFilter.anchorEl}
            initialSpec={dashSumFilterState.filters[dashSumFilterState.openFilter.col]}
            options={dashSumDropdownOptions[dashSumFilterState.openFilter.col]}
            onApply={dashSumFilterState.apply}
            onClear={dashSumFilterState.clear}
            onClose={dashSumFilterState.close}
          />
        )}
      </>
    );
  };

  /* ---------- RENDER: Daily Expense Register ---------- */
  const renderRegister = (): ReactNode => {
    const activeCategories = categories.filter(c => c.active);
    const activeSubcatsForInline = subcategories.filter(
      s => s.categoryId === inlineCategory && s.active,
    );
    const apiEmployeeChoices =
      inlineScope === 'Store' && inlineBranchEmployees !== null
        ? inlineBranchEmployees
        : allEmployees.filter(
            e =>
              inlineScope === 'Business' ||
              !inlineStore ||
              !e.branchId ||
              e.branchId === inlineStore,
          );
    const employeeChoicesForInline: AdvanceEmployeeDto[] = (() => {
      const seen = new Set(apiEmployeeChoices.map(e => e.id));
      const merged = [...apiEmployeeChoices];
      for (const se of STATIC_ADVANCE_EMPLOYEES) {
        if (!seen.has(se.id)) {
          merged.push({
            id: se.id,
            code: se.code,
            name: se.name,
            branchId: se.branchId,
            status: se.status,
          });
        }
      }
      return merged;
    })();

    const colClassName = (_colIdx: number, label: string): string => {
      const m: Record<string, string> = {
        Date: 'exp-col-date',
        Store: 'exp-col-store',
        Scope: 'exp-col-scope',
        Category: 'exp-col-category',
        Subcategory: 'exp-col-subcategory',
        Comments: 'exp-col-comments',
        'Paid Via': 'exp-col-paid',
        Amount: 'exp-col-amount',
        'Proof / Bill Attachment': 'exp-col-proof',
        Status: 'exp-col-status',
        Actions: 'exp-col-actions',
      };
      return m[label] || '';
    };

    const renderRegisterHead = (label: string): ReactNode => {
      const displayLabel = label === 'Amount' ? 'Amount (\u20B9)' : label;
      if (label === 'Actions' || !(label in FILTERABLE_COLUMNS)) {
        return <span className="exp-th-label">{displayLabel}</span>;
      }
      const colKey = label as RegisterColumnKey;
      const spec = colFilters[colKey];
      const active = isColumnFilterActive(FILTERABLE_COLUMNS[colKey].kind, spec);
      const isOpen = openColFilter?.col === colKey;
      return (
        <div className="exp-th-inner">
          <span className="exp-th-label">{displayLabel}</span>
          <button
            type="button"
            className={`exp-th-filter-btn${active ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}
            aria-label={`Filter ${displayLabel}`}
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            title={active ? `${displayLabel} filter active` : `Filter ${displayLabel}`}
            onClick={ev => toggleColumnFilter(colKey, ev.currentTarget)}
          >
            <FilterFunnelIcon active={active} />
          </button>
        </div>
      );
    };

    const renderInlineStatusField = (spanClass: string): ReactNode => (
      <label className={`exp-add-fld ${spanClass}`}>
        <span className="exp-add-lbl">Status <span className="exp-req">*</span></span>
        <div className="exp-ctrl-wrap">
          <span className="exp-ctrl-ico" aria-hidden="true">
            <Icon name="check" size={15} />
          </span>
          <select
            value={inlineStatus}
            onChange={e => setInlineStatus(e.target.value === 'Draft' ? 'Draft' : 'Submitted')}
          >
            <option value="Submitted">Submitted</option>
            <option value="Draft">Draft</option>
          </select>
        </div>
      </label>
    );

    return (
      <>
        {perms.canCreate && (
          <section className="exp-add-card" aria-label="Add Expense">
            <div className="exp-add-head">
              <div className="exp-add-head-left">
                <span className="exp-add-plus-badge" aria-hidden="true">+</span>
                <h3>Add Expense</h3>
              </div>
              <div className="exp-add-head-hint">
                <Icon name="register" size={16} />
                <span>Fill in the details below to add a new expense</span>
              </div>
            </div>

            <div className="exp-add-body">
              <div className="exp-add-grid">
                <label className="exp-add-fld exp-fld-6">
                  <span className="exp-add-lbl">Expense Scope <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="dashboard" size={15} />
                    </span>
                    <select
                      value={inlineScope}
                      onChange={e => {
                        const next = e.target.value === 'Business' ? 'Business' : 'Store';
                        setInlineScope(next);
                        if (next === 'Store' && !inlineStore && permittedStores.length > 0) {
                          setInlineStore(permittedStores[0].id);
                        }
                        if (inlineIsAdvance) setInlineEmployeeId('');
                      }}
                    >
                      <option value="Store">Store Expense</option>
                      {perms.canCreateBusiness && (
                        <option value="Business">Business / Owner Expense</option>
                      )}
                    </select>
                  </div>
                </label>

                <label className="exp-add-fld exp-fld-6">
                  <span className="exp-add-lbl">Date <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap exp-date-ctrl">
                    <input
                      type="date"
                      aria-label="Expense date"
                      value={inlineDate}
                      max={maxSelectableDate}
                      onChange={e => setInlineDate(clampDateNotFuture(e.target.value, maxSelectableDate))}
                    />
                  </div>
                </label>

                <label className="exp-add-fld exp-fld-6">
                  <span className="exp-add-lbl">Store <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="branches" size={15} />
                    </span>
                    {inlineScope === 'Business' ? (
                      <select value={BUSINESS_SCOPE_ID} disabled aria-label="Store">
                        <option value={BUSINESS_SCOPE_ID}>Business / Owner</option>
                      </select>
                    ) : (
                      <select
                        value={inlineStore}
                        onChange={e => {
                          setInlineStore(e.target.value);
                          if (inlineIsAdvance) setInlineEmployeeId('');
                        }}
                        aria-label="Store"
                      >
                        {permittedStores.length === 0 && <option value="">Select store</option>}
                        {permittedStores.map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </label>

                <label className="exp-add-fld exp-fld-6">
                  <span className="exp-add-lbl">Expense Category <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="settings" size={15} />
                    </span>
                    <select
                      value={inlineCategory}
                      onChange={e => {
                        setInlineCategory(e.target.value);
                        setInlineSubcategory('');
                        setInlineEmployeeId('');
                      }}
                    >
                      <option value="">Select category</option>
                      {activeCategories.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name}{c.advance ? ' (Salary Advance)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                <label className="exp-add-fld exp-fld-6">
                  <span className="exp-add-lbl">
                    {inlineIsAdvance ? 'Employee (Salary Advance)' : 'Subcategory'}
                    {inlineIsAdvance && <span className="exp-req"> *</span>}
                  </span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="settings" size={15} />
                    </span>
                    {inlineIsAdvance ? (
                      <select
                        value={inlineEmployeeId}
                        disabled={!inlineCategory}
                        onChange={e => setInlineEmployeeId(e.target.value)}
                      >
                        <option value="">Select employee</option>
                        {employeeChoicesForInline.map(emp => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}{emp.code ? ` (${emp.code})` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={inlineSubcategory}
                        disabled={!inlineCategory}
                        onChange={e => setInlineSubcategory(e.target.value)}
                      >
                        <option value="">Select subcategory</option>
                        {activeSubcatsForInline.map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </label>

                <label className={`exp-add-fld exp-fld-6`}>
                  <span className="exp-add-lbl">Amount ({'\u20B9'}) <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico exp-rupee-ico" aria-hidden="true">{'\u20B9'}</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="2000"
                      value={inlineAmount}
                      onChange={e => setInlineAmount(e.target.value)}
                    />
                  </div>
                </label>

                <label className="exp-add-fld exp-fld-6">
                  <span className="exp-add-lbl">Mode of Payment <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="reports" size={15} />
                    </span>
                    <select value={inlinePaidVia} onChange={e => setInlinePaidVia(e.target.value)}>
                      {paymentMethods.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </label>

                {renderInlineStatusField('exp-fld-6')}

                {inlineIsAdvance && (
                  <>
                    <label className="exp-add-fld exp-fld-6">
                      <span className="exp-add-lbl">Deduction / Repayment Type <span className="exp-req">*</span></span>
                      <div className="exp-ctrl-wrap">
                        <span className="exp-ctrl-ico" aria-hidden="true">
                          <Icon name="settings" size={15} />
                        </span>
                        <select
                          value={inlineAdvRecoveryType}
                          onChange={e => {
                            setInlineAdvRecoveryType(e.target.value as AdvanceRecoveryType);
                            setInlineErr('');
                          }}
                        >
                          <option value="Monthly Salary Deduction">Monthly Salary Deduction</option>
                          <option value="Custom Return Date">Custom Return Date</option>
                          <option value="Manual Repayment">Manual Repayment</option>
                        </select>
                      </div>
                    </label>

                    {inlineAdvRecoveryType === 'Monthly Salary Deduction' ? (
                      <>
                        <label className="exp-add-fld exp-fld-6">
                          <span className="exp-add-lbl">Monthly Deduction ({'\u20B9'}) <span className="exp-req">*</span></span>
                          <div className="exp-ctrl-wrap">
                            <span className="exp-ctrl-ico exp-rupee-ico" aria-hidden="true">{'\u20B9'}</span>
                            <input
                              type="number"
                              min="1"
                              placeholder={String(
                                STATIC_ADVANCE_EMPLOYEES.find(e => e.id === inlineEmployeeId)?.monthlyRecoveryDefault ?? 2500,
                              )}
                              value={inlineAdvMonthlyRecovery}
                              onChange={e => {
                                setInlineAdvMonthlyRecovery(e.target.value);
                                setInlineErr('');
                              }}
                            />
                          </div>
                        </label>
                        <label className="exp-add-fld exp-fld-6">
                          <span className="exp-add-lbl">Salary Adjustment Month <span className="exp-req">*</span></span>
                          <div className="exp-ctrl-wrap exp-date-ctrl">
                            <input
                              type="month"
                              value={inlineAdvAdjustmentMonth}
                              onChange={e => {
                                setInlineAdvAdjustmentMonth(e.target.value);
                                setInlineErr('');
                              }}
                            />
                          </div>
                        </label>
                      </>
                    ) : (
                      <label className="exp-add-fld exp-fld-6">
                        <span className="exp-add-lbl">
                          Expected Return Date
                          {inlineAdvRecoveryType === 'Custom Return Date' && <span className="exp-req"> *</span>}
                        </span>
                        <div className="exp-ctrl-wrap exp-date-ctrl">
                          <input
                            type="date"
                            min={inlineDate}
                            value={inlineAdvReturnDate}
                            onChange={e => {
                              setInlineAdvReturnDate(e.target.value);
                              setInlineErr('');
                            }}
                          />
                        </div>
                      </label>
                    )}
                  </>
                )}

                <div className={`exp-add-fld ${inlineIsAdvance ? 'exp-fld-6' : inlineScope === 'Business' ? 'exp-fld-7' : 'exp-fld-9'}`}>
                  <span className="exp-add-lbl">Attachment</span>
                  <input
                    ref={inlineFileRef}
                    type="file"
                    className="exp-file-hidden"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    disabled={!perms.canUpdate}
                    onChange={e => {
                      const file = e.target.files?.[0] ?? null;
                      setInlineAttachment(file);
                      setInlineErr('');
                    }}
                  />
                  <div className="exp-ctrl-wrap exp-file-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="download" size={15} />
                    </span>
                    <button
                      type="button"
                      className="exp-file-btn"
                      disabled={!perms.canUpdate}
                      onClick={() => inlineFileRef.current?.click()}
                    >
                      Choose File
                    </button>
                    <span className="exp-file-name" title={inlineAttachment ? inlineAttachment.name : 'No file chosen'}>
                      {inlineAttachment ? inlineAttachment.name : perms.canUpdate ? 'No file chosen' : 'Update perm needed'}
                    </span>
                    {inlineAttachment && (
                      <div className="exp-file-actions">
                        <button
                          type="button"
                          className="exp-file-mini"
                          title="Preview attachment"
                          aria-label="Preview attachment"
                          onClick={() => openInlinePreview(inlineAttachment)}
                        >
                          <Icon name="eye" size={13} />
                        </button>
                        <button
                          type="button"
                          className="exp-file-mini"
                          title="Remove attachment"
                          aria-label="Remove attachment"
                          onClick={() => {
                            setInlineAttachment(null);
                            if (inlineFileRef.current) inlineFileRef.current.value = '';
                          }}
                        >
                          <Icon name="close" size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                  <span className="exp-file-hint">PDF, JPG, JPEG or PNG (Max 5 MB)</span>
                  {uploadProgress?.target === 'inline' && (
                    <div className="exp-upload-progress" role="status">
                      <div className="exp-upload-bar"><span style={{ width: `${uploadProgress.percent}%` }} /></div>
                      <span>{uploadProgress.percent}%</span>
                    </div>
                  )}
                </div>

                {(inlineScope === 'Business' || inlineIsAdvance) && (
                  <label className={`exp-add-fld ${inlineIsAdvance ? 'exp-fld-6' : 'exp-fld-5'}`}>
                    <span className="exp-add-lbl">
                      {inlineScope === 'Business' ? 'Owner Payment Account' : 'Payment Account / Ref'}
                    </span>
                    <div className="exp-ctrl-wrap">
                      <span className="exp-ctrl-ico" aria-hidden="true">
                        <Icon name="reports" size={15} />
                      </span>
                      <input
                        type="text"
                        maxLength={120}
                        placeholder={
                          inlineScope === 'Business'
                            ? 'Owner account / payment ref'
                            : 'Payment reference (optional)'
                        }
                        value={inlinePaymentAccount}
                        onChange={e => setInlinePaymentAccount(e.target.value)}
                      />
                    </div>
                  </label>
                )}

                <label
                  className={`exp-add-fld ${
                    inlineIsAdvance
                      ? inlineAdvRecoveryType === 'Monthly Salary Deduction'
                        ? 'exp-fld-12'
                        : 'exp-fld-18'
                      : inlineScope === 'Business'
                        ? 'exp-fld-8'
                        : 'exp-fld-10'
                  }`}
                >
                  <span className="exp-add-lbl">Comments / Notes</span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <Icon name="edit" size={15} />
                    </span>
                    <input
                      type="text"
                      value={inlineComments}
                      maxLength={500}
                      placeholder="Enter expense comments (optional)"
                      onChange={e => setInlineComments(e.target.value)}
                    />
                  </div>
                </label>

                <div className={`exp-add-fld exp-add-submit-wrap ${inlineIsAdvance ? 'exp-span-6' : inlineScope === 'Business' ? 'exp-span-4' : 'exp-span-5'}`}>
                  <span className="exp-add-lbl exp-add-lbl-spacer" aria-hidden="true">&nbsp;</span>
                  <button
                    type="button"
                    className="exp-add-btn"
                    disabled={inlineSubmitting}
                    onClick={() => {
                      if (inlineIsAdvance) {
                        setInlineErr('');
                        if (inlineScope === 'Store' && !inlineStore) {
                          setInlineErr('Please select a store for Store Expense advance.');
                          return;
                        }
                        if (!inlineDate) {
                          setInlineErr('Please select the advance date.');
                          return;
                        }
                        if (!inlineEmployeeId) {
                          setInlineErr('Please select an employee for the advance.');
                          return;
                        }
                        const parsedAmt = Number(inlineAmount);
                        if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
                          setInlineErr('Enter a valid advance amount greater than 0.');
                          return;
                        }
                        if (inlineAdvRecoveryType === 'Monthly Salary Deduction') {
                          const monthlyVal = inlineAdvMonthlyRecovery.trim();
                          if (monthlyVal !== '') {
                            const parsedMonthly = Number(monthlyVal);
                            if (!Number.isFinite(parsedMonthly) || parsedMonthly <= 0) {
                              setInlineErr('Monthly deduction amount must be greater than 0.');
                              return;
                            }
                            if (parsedMonthly > parsedAmt) {
                              setInlineErr('Monthly deduction cannot exceed the advance amount.');
                              return;
                            }
                          }
                          if (!inlineAdvAdjustmentMonth) {
                            setInlineErr('Please select the salary adjustment month.');
                            return;
                          }
                        } else if (inlineAdvRecoveryType === 'Custom Return Date') {
                          if (!inlineAdvReturnDate) {
                            setInlineErr('Please select an Expected Return Date.');
                            return;
                          }
                          if (inlineAdvReturnDate < inlineDate) {
                            setInlineErr('Expected Return Date cannot be earlier than the advance date.');
                            return;
                          }
                        } else if (inlineAdvReturnDate && inlineAdvReturnDate < inlineDate) {
                          setInlineErr('Expected Return Date cannot be earlier than the advance date.');
                          return;
                        }
                        if (inlineAttachment) {
                          const fileErr = validateAttachmentFile(inlineAttachment);
                          if (fileErr) {
                            setInlineErr(fileErr);
                            return;
                          }
                        }
                        const trimmedRef = inlinePaymentAccount.trim();
                        if (
                          trimmedRef &&
                          staticAdvances.some(a => a.paymentReference.toLowerCase() === trimmedRef.toLowerCase())
                        ) {
                          setInlineErr(`Duplicate payment reference "${trimmedRef}". Please enter a unique reference.`);
                          return;
                        }
                        setInlineAdvConfirmOpen(true);
                      } else {
                        void handleInlineCreate();
                      }
                    }}
                  >
                    {inlineSubmitting
                      ? uploadProgress?.target === 'inline'
                        ? `Uploading (${uploadProgress.percent}%)...`
                        : 'Saving...'
                      : inlineIsAdvance
                        ? 'Record Advance'
                        : '+ Add Expense'}
                  </button>
                </div>
              </div>
              {inlineIsAdvance && (() => {
                const selectedEmp = employeeChoicesForInline.find(e => e.id === inlineEmployeeId) ?? null;
                const staticEmpMeta = STATIC_ADVANCE_EMPLOYEES.find(e => e.id === inlineEmployeeId) ?? null;
                const staticSummary = selectedEmp
                  ? computeEmployeeAdvanceSummary(selectedEmp.id, staticAdvances, staticRepayments)
                  : {
                      totalAdvanceReceived: 0,
                      totalRepaid: 0,
                      previousOutstanding: 0,
                      pendingDeductionsCount: 0,
                      pendingDeductionsAmount: 0,
                      recoveryStatus: 'Fully Recovered' as AdvanceRecoveryStatus,
                    };
                const parsedNewAdv = Number(inlineAmount);
                const newAdvAmt = Number.isFinite(parsedNewAdv) && parsedNewAdv > 0 ? parsedNewAdv : 0;
                const newOutstanding = staticSummary.previousOutstanding + newAdvAmt;
                const estSalary = staticEmpMeta
                  ? formatInrMoney(staticEmpMeta.monthlySalary)
                  : selectedEmp && inlineLop.summary?.perDayRate
                    ? formatInrMoney(Math.round(inlineLop.summary.perDayRate * 26))
                    : selectedEmp
                      ? '₹18,000'
                      : '—';
                const repaymentSummaryText =
                  inlineAdvRecoveryType === 'Monthly Salary Deduction'
                    ? `${formatInrMoney(Number(inlineAdvMonthlyRecovery) > 0 ? Number(inlineAdvMonthlyRecovery) : staticEmpMeta?.monthlyRecoveryDefault ?? 2500)}/mo from ${inlineAdvAdjustmentMonth}`
                    : inlineAdvReturnDate
                      ? `Return by ${formatExpenseDate(inlineAdvReturnDate)}`
                      : 'Return date flexible';

                return selectedEmp ? (
                  <div
                    className={staticSummary.previousOutstanding > 0 ? 'exp-adv-warn' : 'exp-adv-pending-strip'}
                    role="status"
                    aria-label="Selected employee advance summary"
                  >
                    <Icon name="overtime" size={15} />
                    <span>
                      <strong>{selectedEmp.name} ({selectedEmp.code || selectedEmp.id.slice(0, 8)})</strong>
                      {' · '}Salary: {estSalary}
                      {' · '}Prev. Outstanding: {formatInrMoney(staticSummary.previousOutstanding)}
                      {' · '}New Advance: {formatInrMoney(newAdvAmt)}
                      {' · '}<strong>New Outstanding: {formatInrMoney(newOutstanding)}</strong>
                      {' · '}{inlineAdvRecoveryType}: {repaymentSummaryText}
                    </span>
                  </div>
                ) : null;
              })()}
              {inlineErr && <p className="exp-err" role="alert">{inlineErr}</p>}
            </div>
          </section>
        )}

        <Card
          title="Daily Expense Register"
          icon={<Icon name="register" size={18} />}
          right={
            <div className="att-inline">
              <span className="exp-count-pill">{registerExpenses.length} records</span>
              {perms.canExport && (
                <button type="button" className="mini" onClick={() => void handleExportRegisterCsv()}>
                  <Icon name="download" size={14} />
                  <span>CSV Export</span>
                </button>
              )}
              <button
                type="button"
                className="mini"
                disabled={refreshing}
                onClick={() => void refreshAllVisibleViews()}
              >
                <Icon name="reset" size={14} />
                <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
              {registerCols.control}
            </div>
          }
        >
          <div className="exp-reg-toolbar">
            <div className="exp-reg-search-wrap">
              <Icon name="search" size={14} />
              <input
                aria-label="Search expenses"
                type="text"
                className="exp-reg-search"
                value={regSearch}
                placeholder="Search store, category, subcategory, comments, amount..."
                onChange={e => setRegSearch(e.target.value)}
              />
              {regSearch && (
                <button
                  type="button"
                  className="exp-reg-search-clear"
                  aria-label="Clear search"
                  title="Clear search"
                  onClick={() => setRegSearch('')}
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </div>
            <div className="exp-reg-filter-actions">
              {activeColFilterEntries.length > 0 && (
                <div className="exp-reg-active-chips" aria-label="Active column filters">
                  {activeColFilterEntries.map(([col]) => (
                    <span key={col} className="exp-filter-chip">
                      <span>{col === 'Amount' ? 'Amount (\u20B9)' : col}</span>
                      <button
                        type="button"
                        className="exp-filter-chip-x"
                        aria-label={`Remove ${col} filter`}
                        title={`Remove ${col} filter`}
                        onClick={() => applyColumnFilter(col, null)}
                      >
                        <Icon name="close" size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {hasActiveRegisterFilters ? (
                <button type="button" className="exp-clear-all-btn" onClick={clearAllRegisterFilters}>
                  <Icon name="reset" size={13} />
                  <span>
                    Clear All Filters
                    {activeColFilterEntries.length > 0 ? ` (${activeColFilterEntries.length})` : ''}
                  </span>
                </button>
              ) : (
                <span className="exp-reg-filter-hint">
                  <FilterFunnelIcon />
                  <span>Use column funnels to filter</span>
                </span>
              )}
            </div>
          </div>

          {mappedExpenses.length === 0 ? (
            <div className="exp-empty-state">
              <Icon name="register" size={32} />
              <p className="exp-empty-title">No expenses recorded yet.</p>
              <p className="exp-empty-sub">Add an expense using the form above to get started.</p>
            </div>
          ) : registerExpenses.length === 0 ? (
            <div className="att-tbl-wrap exp-register-tbl">
              <div className="att-scroll">
                <table>
                  <thead>
                    <tr>
                      {registerCols.visibleHead.map((label, colIdx) => (
                        <th key={`${label}-${colIdx}`} className={colClassName(colIdx, label)}>
                          {renderRegisterHead(label)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={registerCols.visibleHead.length} className="exp-table-empty-cell">
                        <span>No expenses match the active filters.</span>
                        {hasActiveRegisterFilters && (
                          <button type="button" className="exp-cf-link" onClick={clearAllRegisterFilters}>
                            Clear All Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Tbl
              className="exp-register-tbl"
              colClassName={colClassName}
              renderHead={label => renderRegisterHead(label)}
              head={registerCols.visibleHead}
              rows={registerCols.filterRows(
                registerExpenses.map(e => {
                  const syncPill = e.advance ? payrollSyncBadge(e.payrollSyncStatus) : null;
                  const canRetrySync =
                    perms.canUpdate &&
                    !e.locked &&
                    e.advance &&
                    (e.payrollPending ||
                      e.payrollSyncStatus === 'Pending' ||
                      e.payrollSyncStatus === 'Failed');

                  return [
                    formatExpenseDate(e.date),
                    e.storeName,
                    e.scope,
                    e.advance ? (
                      <span className="exp-adv-cat-tag">{e.categoryName}</span>
                    ) : (
                      e.categoryName
                    ),
                    e.subcategoryName || '-',
                    <span className="exp-comments" title={e.comments || ''}>{e.comments || '-'}</span>,
                    e.paidVia + (e.paymentAccount ? ` / ${e.paymentAccount}` : ''),
                    <span className="exp-amount">
                      {formatInrMoney(e.amount)}
                      {syncPill && <span className={syncPill.className}>{syncPill.text}</span>}
                    </span>,
                    <div className="att-inline exp-proof-cell">
                      {uploadProgress?.target === e.id ? (
                        <span className="exp-sync-pill is-pending">
                          Uploading {uploadProgress.percent}%
                        </span>
                      ) : e.attachment?.knownPresent ? (
                        <>
                          {e.attachment.name && (
                            <span className="exp-attach-name" title={e.attachment.name}>
                              {e.attachment.name}
                            </span>
                          )}
                          <button
                            type="button"
                            className="mini"
                            title="Preview attachment"
                            aria-label="Preview attachment"
                            onClick={() => void handleViewOrDownloadAttachment(e, 'view')}
                          >
                            <Icon name="eye" size={14} />
                          </button>
                          <button
                            type="button"
                            className="mini"
                            title="Download attachment"
                            aria-label="Download attachment"
                            onClick={() => void handleViewOrDownloadAttachment(e, 'download')}
                          >
                            <Icon name="download" size={14} />
                          </button>
                          {perms.canUpdate && !e.locked && (
                            <>
                              <label className="mini" title="Replace attachment">
                                Replace
                                <input
                                  type="file"
                                  hidden
                                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                  onChange={ev => {
                                    const file = ev.target.files?.[0];
                                    ev.target.value = '';
                                    void handleRowAttachmentUpload(e, file);
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                className="mini"
                                title="Remove attachment"
                                aria-label="Remove attachment"
                                onClick={() => void handleRowAttachmentRemove(e)}
                              >
                                <Icon name="close" size={13} />
                              </button>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="muted">No proof</span>
                          {perms.canUpdate && !e.locked && (
                            <label className="mini" title="Upload bill or proof">
                              Upload
                              <input
                                type="file"
                                hidden
                                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                onChange={ev => {
                                  const file = ev.target.files?.[0];
                                  ev.target.value = '';
                                  void handleRowAttachmentUpload(e, file);
                                }}
                              />
                            </label>
                          )}
                        </>
                      )}
                    </div>,
                    <Badge t={e.locked ? 'Locked' : e.status} />,
                    <div className="att-inline exp-actions">
                      <button
                        type="button"
                        className="mini"
                        title="View expense details"
                        onClick={() => setViewingExpense(e)}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className="mini"
                        disabled={!perms.canUpdate || e.locked}
                        title={e.locked ? 'Daily closing is locked' : !perms.canUpdate ? 'Update permission required' : 'Edit expense'}
                        onClick={() => void openEditModal(e)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="mini"
                        disabled={!perms.canDelete || e.locked}
                        title={e.locked ? 'Daily closing is locked' : !perms.canDelete ? 'Delete permission required' : 'Delete expense'}
                        onClick={() => {
                          setDeleteTarget(e);
                          setDeleteReason('');
                          setDeleteErr('');
                        }}
                      >
                        Delete
                      </button>
                      {canRetrySync && (
                        <button
                          type="button"
                          className="mini"
                          title="Retry Payroll Advance Sync"
                          onClick={() => void handleSinglePayrollSync(e)}
                        >
                          Sync
                        </button>
                      )}
                    </div>,
                  ] as ReactNode[];
                }),
              )}
              empty="No expenses match the active filters."
            />
          )}
        </Card>

        {openColFilter && tab === 'register' && (
          <ColumnFilterPopover
            key={openColFilter.col}
            col={openColFilter.col}
            meta={FILTERABLE_COLUMNS[openColFilter.col]}
            anchorEl={openColFilter.anchorEl}
            initialSpec={colFilters[openColFilter.col]}
            options={registerDropdownOptions[openColFilter.col]}
            onApply={applyColumnFilter}
            onClear={col => applyColumnFilter(col, null)}
            onClose={() => setOpenColFilter(null)}
          />
        )}
      </>
    );
  };

  /* ---------- RENDER: Employee Advances & Repayments (Static) ---------- */
  const renderAdvances = (): ReactNode => {
    const repaymentEmployeeOptions = (() => {
      const map = new Map<string, { id: string; name: string; code: string }>();
      for (const se of STATIC_ADVANCE_EMPLOYEES) {
        map.set(se.id, { id: se.id, name: se.name, code: se.code });
      }
      for (const adv of staticAdvances) {
        if (!map.has(adv.employeeId)) {
          map.set(adv.employeeId, {
            id: adv.employeeId,
            name: adv.employeeName,
            code: adv.employeeCode,
          });
        }
      }
      return Array.from(map.values());
    })();
    const selectedRepEmp = repaymentEmployeeOptions.find(e => e.id === repEmpId) ?? repaymentEmployeeOptions[0];
    const selectedRepSummary = computeEmployeeAdvanceSummary(selectedRepEmp.id, staticAdvances, staticRepayments);

    const filteredAdvRows = staticAdvances.filter(a => {
      if (advStatusFilter !== 'ALL' && a.recoveryStatus !== advStatusFilter) return false;
      if (advSearch.trim()) {
        const q = advSearch.trim().toLowerCase();
        const hay = `${a.id} ${a.employeeName} ${a.employeeCode} ${a.storeName} ${a.paymentMethod} ${a.paymentReference}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const handleExportStaticAdvancesCsv = (): void => {
      const headers = [
        'Advance ID', 'Date', 'Scope', 'Store', 'Employee', 'Employee ID',
        'Advance Amount', 'Recovered', 'Remaining', 'Payment Method', 'Payment Status',
        'Recovery Status', 'Approval Status', 'Reference',
      ];
      const lines = [
        headers.join(','),
        ...filteredAdvRows.map(a =>
          [
            a.id,
            a.date,
            a.scope,
            `"${a.storeName}"`,
            `"${a.employeeName}"`,
            a.employeeCode,
            a.amount,
            a.recoveredAmount,
            Math.max(0, a.amount - a.recoveredAmount),
            a.paymentMethod,
            a.paymentStatus,
            a.recoveryStatus,
            a.approvalStatus,
            a.paymentReference,
          ].join(','),
        ),
      ];
      triggerBlobDownload(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `employee-advances-${todayStr()}.csv`);
    };

    const totalAdvOutflow = staticAdvances
      .filter(a => a.approvalStatus !== 'Rejected' && a.paymentStatus !== 'Unpaid')
      .reduce((s, a) => s + a.amount, 0);
    const totalAdvRecovered = staticRepayments.reduce((s, r) => s + r.amount, 0);
    const totalAdvPending = Math.max(0, totalAdvOutflow - totalAdvRecovered);

    return (
      <>
        <div className="att-stats exp-stats">
          <Stat label="Total Advances Paid" value={formatInrMoney(totalAdvOutflow)} tone="info" icon={<Icon name="register" size={18} />} />
          <Stat label="Total Recovered" value={formatInrMoney(totalAdvRecovered)} tone="ok" icon={<Icon name="check" size={18} />} />
          <Stat label="Outstanding Balance" value={formatInrMoney(totalAdvPending)} tone={totalAdvPending > 0 ? 'warn' : 'ok'} icon={<Icon name="overtime" size={18} />} />
          <Stat label="Employees Tracked" value={repaymentEmployeeOptions.length} icon={<Icon name="branches" size={18} />} />
        </div>

        <Card
          title="Record Advance Repayment"
          icon={<Icon name="check" size={18} />}
          right={
            <div className="att-inline">
              <span className="exp-static-mode-pill">Local Static Mode</span>
              <button
                type="button"
                className="mini"
                title="Reset static demo advances, repayments, deductions, and audit logs"
                onClick={() => {
                  const defaults = resetStaticAdvanceStore();
                  setStaticAdvances(defaults.advances);
                  setStaticRepayments(defaults.repayments);
                  setStaticDeductions(defaults.deductions);
                  setStaticAuditLogs(defaults.auditLogs);
                  setStaticExpenses([]);
                  setRawExpenses(prev => prev.filter(r => !r.id.startsWith('ADV-')));
                  setRepAmount('');
                  setRepRef('');
                  setRepNotes('');
                  setRepErr('');
                  setToast('Static demo advance data reset to defaults.');
                }}
              >
                <Icon name="reset" size={13} />
                <span>Reset Demo Data</span>
              </button>
            </div>
          }
        >
          <div className="exp-adv-repay-grid">
            <label className="exp-adv-mini-fld">
              <span>Employee *</span>
              <select
                value={repEmpId}
                onChange={e => {
                  setRepEmpId(e.target.value);
                  setRepErr('');
                }}
              >
                {repaymentEmployeeOptions.map(emp => {
                  const s = computeEmployeeAdvanceSummary(emp.id, staticAdvances, staticRepayments);
                  return (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code}) — Out: {formatInrMoney(s.previousOutstanding)}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="exp-adv-mini-fld">
              <span>Current Outstanding</span>
              <input
                type="text"
                readOnly
                value={formatInrMoney(selectedRepSummary.previousOutstanding)}
                className="exp-readonly-input"
              />
            </label>

            <label className="exp-adv-mini-fld">
              <span>Repayment Amount (₹) *</span>
              <input
                type="number"
                min="1"
                max={selectedRepSummary.previousOutstanding || undefined}
                placeholder="Enter amount"
                value={repAmount}
                onChange={e => {
                  setRepAmount(e.target.value);
                  setRepErr('');
                }}
              />
            </label>

            <label className="exp-adv-mini-fld">
              <span>Repayment Date *</span>
              <input
                type="date"
                value={repDate}
                max={todayStr()}
                onChange={e => setRepDate(e.target.value)}
              />
            </label>

            <label className="exp-adv-mini-fld">
              <span>Repayment Method *</span>
              <select
                value={repMethod}
                onChange={e => setRepMethod(e.target.value as 'Cash' | 'UPI' | 'Bank Transfer' | 'Payroll Recovery')}
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Payroll Recovery">Payroll Recovery</option>
              </select>
            </label>

            <label className="exp-adv-mini-fld">
              <span>Payroll Adjustment Month</span>
              <input type="month" value={repMonth} onChange={e => setRepMonth(e.target.value)} />
            </label>

            <label className="exp-adv-mini-fld">
              <span>Transaction Reference</span>
              <input
                type="text"
                placeholder="e.g. RCPT-412 / PAY-JAN"
                value={repRef}
                onChange={e => setRepRef(e.target.value)}
              />
            </label>

            <label className="exp-adv-mini-fld">
              <span>Notes</span>
              <input
                type="text"
                placeholder="Optional repayment note"
                value={repNotes}
                onChange={e => setRepNotes(e.target.value)}
              />
            </label>
          </div>

          <div className="exp-adv-repay-foot">
            <span className="exp-muted">
              Balance after repayment:{' '}
              <strong>
                {formatInrMoney(
                  Math.max(0, selectedRepSummary.previousOutstanding - (Number(repAmount) > 0 ? Number(repAmount) : 0)),
                )}
              </strong>
            </span>
            <button
              type="button"
              className="primary exp-repay-submit-btn"
              onClick={() => {
                setRepErr('');
                const amt = Number(repAmount);
                if (!Number.isFinite(amt) || amt <= 0) {
                  setRepErr('Enter a valid repayment amount greater than 0.');
                  return;
                }
                if (amt > selectedRepSummary.previousOutstanding) {
                  setRepErr(
                    `Repayment (${formatInrMoney(amt)}) cannot exceed outstanding balance (${formatInrMoney(selectedRepSummary.previousOutstanding)}).`,
                  );
                  return;
                }
                setRepConfirmOpen(true);
              }}
            >
              Record Repayment
            </button>
          </div>
          {repErr && <p className="exp-err" role="alert">{repErr}</p>}
        </Card>

        <Card
          title="Employee Advance Ledger"
          icon={<Icon name="register" size={18} />}
          right={
            <div className="att-inline exp-adv-toolbar">
              <span className="exp-count-pill">{filteredAdvRows.length} advances</span>
              <input
                type="search"
                className="exp-search-sm"
                placeholder="Search employee, ID, ref..."
                value={advSearch}
                onChange={e => setAdvSearch(e.target.value)}
              />
              <select
                className="exp-select-sm"
                aria-label="Filter recovery status"
                value={advStatusFilter}
                onChange={e => setAdvStatusFilter(e.target.value as 'ALL' | AdvanceRecoveryStatus)}
              >
                <option value="ALL">All Recovery Statuses</option>
                <option value="Unrecovered">Unrecovered</option>
                <option value="Partially Recovered">Partially Recovered</option>
                <option value="Fully Recovered">Fully Recovered</option>
              </select>
              <button type="button" className="mini" onClick={handleExportStaticAdvancesCsv}>
                <Icon name="download" size={14} />
                <span>CSV Export</span>
              </button>
            </div>
          }
        >
          <Tbl
            head={[
              'Date', 'ID', 'Store / Scope', 'Employee', 'Amount', 'Recovered',
              'Balance', 'Paid Via', 'Payment Status', 'Recovery Status', 'Proof',
            ]}
            rows={filteredAdvRows.map(a => [
              formatExpenseDate(a.date),
              a.id,
              a.storeName,
              `${a.employeeName} (${a.employeeCode})`,
              formatInrMoney(a.amount),
              formatInrMoney(a.recoveredAmount),
              formatInrMoney(Math.max(0, a.amount - a.recoveredAmount)),
              `${a.paymentMethod} (${a.paymentReference})`,
              <span className={`att-badge ${a.paymentStatus === 'Paid' ? 't-present' : a.paymentStatus === 'Partially Paid' ? 't-pending' : 't-absent'}`}>
                {a.paymentStatus}
              </span>,
              <span className={`att-badge ${a.recoveryStatus === 'Fully Recovered' ? 't-present' : a.recoveryStatus === 'Partially Recovered' ? 't-pending' : 't-absent'}`}>
                {a.recoveryStatus}
              </span>,
              a.attachmentName ?? '—',
            ])}
            defaultPageSize={10}
            empty="No advance records match your filter."
          />
        </Card>

        <Card
          title="Advance Deductions & Schedule (Payroll Sync)"
          icon={<Icon name="overtime" size={18} />}
          right={<span className="exp-count-pill">{staticDeductions.length} schedules</span>}
        >
          <Tbl
            head={[
              'Deduction ID', 'Advance ID', 'Employee', 'Month / Return Date',
              'Total Advance', 'Monthly Deduction', 'Paid', 'Pending', 'Status', 'Action',
            ]}
            rows={staticDeductions.map(d => [
              d.id,
              d.advanceId,
              `${d.employeeName} (${d.employeeCode})`,
              d.expectedReturnDate
                ? `Return: ${formatExpenseDate(d.expectedReturnDate)}`
                : d.adjustmentMonth,
              formatInrMoney(d.totalAdvanceAmount),
              formatInrMoney(d.installmentAmount),
              formatInrMoney(d.paidAmount),
              formatInrMoney(d.pendingAmount),
              <span
                className={`att-badge ${
                  d.status === 'Closed' ? 't-present' : d.status === 'Partially Paid' ? 't-pending' : 't-absent'
                }`}
              >
                {d.status}
              </span>,
              d.status !== 'Closed' ? (
                <button
                  type="button"
                  className="mini"
                  onClick={() => {
                    setStaticDeductions(prev =>
                      prev.map(x =>
                        x.id === d.id
                          ? { ...x, paidAmount: x.totalAdvanceAmount, pendingAmount: 0, status: 'Closed' }
                          : x,
                      ),
                    );
                    setStaticAdvances(prev =>
                      prev.map(a =>
                        a.id === d.advanceId
                          ? { ...a, recoveredAmount: a.amount, recoveryStatus: 'Fully Recovered' }
                          : a,
                      ),
                    );
                    setStaticAuditLogs(prev => [
                      {
                        id: `AUD-${Date.now()}`,
                        at: new Date().toISOString(),
                        actor: 'Owner / Admin',
                        action: 'Closed',
                        target: `${d.advanceId} · ${d.employeeName} (${d.employeeCode})`,
                        details: `Closed advance deduction schedule (${formatInrMoney(d.totalAdvanceAmount)})`,
                      },
                      ...prev,
                    ]);
                    setToast(`Advance ${d.advanceId} marked as Closed.`);
                  }}
                >
                  Close Advance
                </button>
              ) : (
                <span className="exp-muted">Settled</span>
              ),
            ])}
            defaultPageSize={10}
            empty="No advance deductions synced to Payroll yet. Click Sync on a Salary Advance row in Daily Expense Register."
          />
        </Card>

        <Card
          title="Repayment & Recovery History"
          icon={<Icon name="activity" size={18} />}
          right={<span className="exp-count-pill">{staticRepayments.length} repayments</span>}
        >
          <Tbl
            head={['Date', 'Repayment ID', 'Employee', 'Amount', 'Method', 'Adjustment Month', 'Reference', 'Notes']}
            rows={staticRepayments.map(r => [
              formatExpenseDate(r.date),
              r.id,
              `${r.employeeName} (${r.employeeCode})`,
              formatInrMoney(r.amount),
              r.method,
              r.adjustmentMonth,
              r.reference,
              r.notes ?? '—',
            ])}
            defaultPageSize={10}
            empty="No repayments recorded."
          />
        </Card>
      </>
    );
  };

  /* ---------- RENDER: Category & Subcategory ---------- */
  const renderCategories = (): ReactNode => (
    <>
      <Card
        title="Category Management"
        icon={<Icon name="settings" size={18} />}
        right={
          <div className="att-inline">
            {!perms.canManageCategories && <Badge t="Read Only" />}
            {catCols.control}
          </div>
        }
      >
        {(perms.canCreate || perms.canUpdate) && (
          <>
            <div className="exp-inline-form wrap">
              <input
                value={catName}
                maxLength={120}
                onChange={e => setCatName(e.target.value)}
                placeholder={editCatId ? 'Update category name' : 'New category name'}
              />
              <input
                className="exp-inline-code"
                value={catCode}
                maxLength={40}
                onChange={e => setCatCode(e.target.value)}
                placeholder="Code (optional)"
              />
              <label className="exp-check">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={e => setCatActive(e.target.checked)}
                />
                <span>Active</span>
              </label>
              <label className="exp-check">
                <input
                  type="checkbox"
                  checked={catAdvance}
                  onChange={e => setCatAdvance(e.target.checked)}
                />
                <span>Salary Advance</span>
              </label>
              <button
                type="button"
                className="primary"
                disabled={catSaving || (editCatId ? !perms.canUpdate : !perms.canCreate)}
                onClick={() => void handleSaveCategory()}
              >
                {catSaving ? 'Saving...' : editCatId ? 'Update Category' : 'Add Category'}
              </button>
              {editCatId && (
                <button type="button" className="mini" onClick={resetCategoryForm}>
                  Cancel
                </button>
              )}
            </div>
            {catErr && <p className="exp-err" role="alert">{catErr}</p>}
          </>
        )}
        <Tbl
          head={catCols.visibleHead}
          rows={catCols.filterRows(
            categories.map(c => [
              c.code ? <span className="exp-code-pill">{c.code}</span> : '-',
              c.name,
              c.advance ? <Badge t="Salary Advance" /> : 'Standard',
              <Badge t={c.active ? 'Active' : 'Inactive'} />,
              <div className="att-inline">
                <button
                  type="button"
                  className="mini"
                  disabled={!perms.canUpdate}
                  onClick={() => {
                    setEditCatId(c.id);
                    setCatName(c.name);
                    setCatCode(c.code || '');
                    setCatActive(Boolean(c.active));
                    setCatAdvance(Boolean(c.advance));
                    setCatErr('');
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="mini"
                  disabled={!perms.canUpdate}
                  onClick={() => void handleToggleCategoryActive(c)}
                >
                  {c.active ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  type="button"
                  className="mini"
                  disabled={!perms.canDelete}
                  onClick={() => {
                    setConfirmDeleteMaster({ kind: 'category', item: c });
                    setMasterDeleteErr('');
                  }}
                >
                  Delete
                </button>
              </div>,
            ] as ReactNode[]),
          )}
          empty="No categories found."
        />
      </Card>

      <Card
        title="Subcategory Management"
        icon={<Icon name="settings" size={18} />}
        right={
          <div className="att-inline">
            {!perms.canManageCategories && <Badge t="Read Only" />}
            {subCols.control}
          </div>
        }
      >
        {(perms.canCreate || perms.canUpdate) && (
          <>
            <div className="exp-inline-form wrap">
              <select value={subCatId} onChange={e => setSubCatId(e.target.value)}>
                <option value="">Select category</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                className="exp-inline-code"
                value={subCode}
                maxLength={40}
                onChange={e => setSubCode(e.target.value)}
                placeholder="Code (optional)"
              />
              <input
                value={subName}
                maxLength={120}
                onChange={e => setSubName(e.target.value)}
                placeholder={editSubId ? 'Update subcategory name' : 'New subcategory name'}
              />
              <select value={subEmployeeId} onChange={e => setSubEmployeeId(e.target.value)}>
                <option value="">No linked employee</option>
                {allEmployees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}{emp.code ? ` (${emp.code})` : ''}
                  </option>
                ))}
              </select>
              <label className="exp-check">
                <input
                  type="checkbox"
                  checked={subActive}
                  onChange={e => setSubActive(e.target.checked)}
                />
                <span>Active</span>
              </label>
              <label className="exp-check">
                <input
                  type="checkbox"
                  checked={subCapital}
                  onChange={e => setSubCapital(e.target.checked)}
                />
                <span>Capital Outflow</span>
              </label>
              <button
                type="button"
                className="primary"
                disabled={subSaving || (editSubId ? !perms.canUpdate : !perms.canCreate)}
                onClick={() => void handleSaveSubcategory()}
              >
                {subSaving ? 'Saving...' : editSubId ? 'Update Subcategory' : 'Add Subcategory'}
              </button>
              {editSubId && (
                <button type="button" className="mini" onClick={resetSubcategoryForm}>
                  Cancel
                </button>
              )}
            </div>
            {subErr && <p className="exp-err" role="alert">{subErr}</p>}
          </>
        )}
        <Tbl
          head={subCols.visibleHead}
          rows={subCols.filterRows(
            subcategories.map(s => [
              s.code ? <span className="exp-code-pill">{s.code}</span> : '-',
              categoriesById.get(s.categoryId)?.name || s.categoryId,
              s.name,
              s.capital ? <Badge t="Capital" /> : 'Standard',
              <Badge t={s.active ? 'Active' : 'Inactive'} />,
              <div className="att-inline">
                <button
                  type="button"
                  className="mini"
                  disabled={!perms.canUpdate}
                  onClick={() => {
                    setEditSubId(s.id);
                    setSubCatId(s.categoryId);
                    setSubName(s.name);
                    setSubCode(s.code || '');
                    setSubActive(Boolean(s.active));
                    setSubCapital(Boolean(s.capital));
                    setSubEmployeeId(s.employeeId || '');
                    setSubErr('');
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="mini"
                  disabled={!perms.canUpdate}
                  onClick={() => void handleToggleSubcategoryActive(s)}
                >
                  {s.active ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  type="button"
                  className="mini"
                  disabled={!perms.canDelete}
                  onClick={() => {
                    setConfirmDeleteMaster({ kind: 'subcategory', item: s });
                    setMasterDeleteErr('');
                  }}
                >
                  Delete
                </button>
              </div>,
            ] as ReactNode[]),
          )}
          empty="No subcategories found."
        />
        <p className="exp-muted">
          Salary Advance uses the dynamic active employee directory and keeps historical expense links intact.
        </p>
      </Card>
    </>
  );

  /* ---------- RENDER: Daily Account Closing ---------- */
  const renderClosing = (): ReactNode => {
    const targetName =
      closingTarget === BUSINESS_SCOPE_ID
        ? 'Business / Owner'
        : storesById.get(closingTarget)?.name || 'Store';
    const isFinalized = periods.some(
      p =>
        p.finalized &&
        closingDate >= p.periodFrom &&
        closingDate <= p.periodTo &&
        (p.branchId === null || p.branchId === closingBranchParam),
    );
    const isDayLocked = Boolean(closingSummary?.locked);

    const dayExpenses = mappedExpenses.filter(
      e =>
        e.date === closingDate &&
        (closingBranchParam === null
          ? e.scope === 'Business' && e.branchId === null
          : e.scope === 'Store' && e.branchId === closingBranchParam),
    );
    const dayStats = computeExpenseStats(dayExpenses);
    const cashOut = closingSummary?.cashOut ?? dayStats.cashOut;
    const bankOut = closingSummary?.bankOut ?? dayStats.bankOut;
    const otherOut = closingSummary?.otherOut ?? dayStats.otherOut;
    const totalOut = closingSummary?.total ?? dayStats.total;
    const collection = closingSummary?.collection ?? 0;
    const netCashMovement = closingSummary?.netCashMovement ?? collection - cashOut;

    const _lockDisabledReason = !closingTarget
      ? 'Select a store or Business scope.'
      : isFinalized
        ? 'This date falls inside a finalized period.'
        : isDayLocked
          ? !perms.canUnlock
            ? 'Permissions.Expenses.Update required to unlock.'
            : ''
          : !perms.canLock
            ? 'Permissions.Expenses.Update required to lock.'
            : '';

    const closingSummaryRows: ReactNode[][] = [
      [
        <span className="exp-fin-label">
          <span className="exp-dot exp-dot-bad" aria-hidden="true" />
          Operating &amp; Day Total Expenses
          <button
            type="button"
            className="exp-fin-expand"
            onClick={() => setClosingBreakdownOpen(v => !v)}
            aria-expanded={closingBreakdownOpen}
            aria-controls="exp-closing-breakdown"
            aria-label={closingBreakdownOpen ? 'Hide payment breakdown' : 'Show payment breakdown'}
            title={closingBreakdownOpen ? 'Hide breakdown' : 'View breakdown'}
          >
            <Icon name={closingBreakdownOpen ? 'chevronDown' : 'chevronRight'} size={14} />
          </button>
        </span>,
        <span className="exp-fin-amount exp-fin-bad">{formatInrMoney(totalOut)}</span>,
      ],
      ...(closingBreakdownOpen
        ? ([
            [
              <span className="exp-fin-label exp-fin-detail">
                <span className="exp-dot exp-dot-bad" aria-hidden="true" />
                Cash Expenses
              </span>,
              <span className="exp-fin-amount exp-fin-bad">{formatInrMoney(cashOut)}</span>,
            ],
            [
              <span className="exp-fin-label exp-fin-detail">
                <span className="exp-dot exp-dot-muted" aria-hidden="true" />
                Bank / UPI Expenses
              </span>,
              <span className="exp-fin-amount exp-fin-muted">{formatInrMoney(bankOut)}</span>,
            ],
            [
              <span className="exp-fin-label exp-fin-detail">
                <span className="exp-dot exp-dot-muted" aria-hidden="true" />
                Other Payment Expenses
              </span>,
              <span className="exp-fin-amount exp-fin-muted">{formatInrMoney(otherOut)}</span>,
            ],
            [
              <span className="exp-fin-label exp-fin-detail exp-fin-detail-sep">
                <span className="exp-dot exp-dot-warn" aria-hidden="true" />
                Operating vs Capital Split
              </span>,
              <span className="exp-fin-amount exp-fin-warn">
                {formatInrMoney(dayStats.operating)} / {formatInrMoney(dayStats.capitalOut)}
              </span>,
            ],
          ] as ReactNode[][])
        : []),
      [
        <span className="exp-fin-label">
          <span className="exp-dot exp-dot-warn" aria-hidden="true" />
          Salary Advance Paid
        </span>,
        <span className="exp-fin-amount exp-fin-warn">{formatInrMoney(dayStats.salaryAdvance)}</span>,
      ],
      [
        <span className="exp-fin-label">
          <span className="exp-dot exp-dot-info" aria-hidden="true" />
          Recorded Collection
        </span>,
        <span className="exp-fin-amount exp-fin-info">{formatInrMoney(collection)}</span>,
      ],
      [
        <span className="exp-fin-label">
          <span className={`exp-dot ${netCashMovement >= 0 ? 'exp-dot-ok' : 'exp-dot-bad'}`} aria-hidden="true" />
          Net Store Cash Movement
        </span>,
        <span className={`exp-fin-amount ${netCashMovement >= 0 ? 'exp-fin-ok' : 'exp-fin-bad'}`}>
          {formatInrMoney(netCashMovement)}
        </span>,
      ],
    ];

    return (
      <>
        <div className="att-filter-bar">
          <div className="att-inline">
            <select
              aria-label="Closing store or scope"
              value={closingTarget}
              onChange={e => setClosingTarget(e.target.value)}
            >
              {permittedStores.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
              {(perms.isAdmin || perms.allowedStoreIds.length === 0) && (
                <option value={BUSINESS_SCOPE_ID}>Business / Owner</option>
              )}
            </select>
            <input
              type="date"
              aria-label="Closing date"
              value={closingDate}
              max={maxSelectableDate}
              onChange={e => setClosingDate(clampDateNotFuture(e.target.value, maxSelectableDate))}
            />
            <button type="button" className="mini" disabled={closingLoading} onClick={() => void loadClosingData()}>
              {closingLoading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
          <div className="att-inline">
            <span className="exp-code-pill">{targetName}</span>
            <span className={`att-badge ${isFinalized ? 't-present' : isDayLocked ? 't-absent' : 't-pending'}`}>
              {isFinalized ? 'Finalized' : isDayLocked ? 'Locked' : 'Open'}
            </span>
            {closingDate !== todayStr() && (
              <button
                type="button"
                className="mini"
                onClick={() => setClosingDate(todayStr())}
              >
                Today
              </button>
            )}
          </div>
          {/* <div className="att-inline">
            {perms.canUpdate && (
              <button
                type="button"
                className="mini"
                disabled={closingBusy}
                onClick={() => void handleBatchPayrollSync()}
              >
                Sync Pending Advances
              </button>
            )}
            <button
              type="button"
              className={isDayLocked ? 'mini' : 'primary'}
              disabled={Boolean(lockDisabledReason) || closingBusy}
              title={lockDisabledReason || undefined}
              onClick={() => {
                setClosingModalErr('');
                if (isDayLocked) {
                  setUnlockReasonInput('');
                  setUnlockModalOpen(true);
                } else {
                  setLockReasonInput('');
                  setLockModalOpen(true);
                }
              }}
            >
              {isFinalized ? 'Finalized' : isDayLocked ? 'Unlock Day' : 'Lock Day'}
            </button>
          </div> */}
        </div>

        {closingError && (
          <div className="exp-alert-banner" role="alert">
            <span className="exp-alert-banner-msg">{closingError}</span>
            <button type="button" className="mini" onClick={() => void loadClosingData()}>
              Retry
            </button>
          </div>
        )}

        <div className="att-stats exp-stats">
          <Stat
            label="Day Total Expenses"
            value={formatInrMoney(totalOut)}
            icon={<Icon name="register" size={18} />}
            tone="bad"
            sub={`${closingSummary?.count ?? dayStats.count} entries (${targetName})`}
          />
          <Stat
            label="Salary Advance Paid"
            value={formatInrMoney(dayStats.salaryAdvance)}
            icon={<Icon name="branches" size={18} />}
            tone="info"
            sub="Day advance outflow (tracked separately)"
          />
          <Stat
            label="Cash Outflow"
            value={formatInrMoney(cashOut)}
            icon={<Icon name="reports" size={18} />}
            tone="warn"
            sub={`Bank out ${formatInrMoney(bankOut)} | Other ${formatInrMoney(otherOut)}`}
          />
          <Stat
            label="Net Cash Movement"
            value={formatInrMoney(netCashMovement)}
            icon={<Icon name="check" size={18} />}
            tone={netCashMovement >= 0 ? 'ok' : 'bad'}
            sub={`Collection ${formatInrMoney(collection)} − Cash ${formatInrMoney(cashOut)}`}
          />
        </div>

        <Card
          title="Daily Account Closing"
          icon={<Icon name="lock" size={18} />}
          right={<div className="att-inline">{closingCols.control}</div>}
        >
          <div className="exp-closing-summary" id="exp-closing-breakdown">
            <Tbl
              head={closingCols.visibleHead}
              rows={closingCols.filterRows(closingSummaryRows)}
              rowClassName={(_r, i) => {
                const count = closingCols.filterRows(closingSummaryRows).length;
                if (i === count - 1) return `exp-fin-net ${netCashMovement >= 0 ? 'is-pos' : 'is-neg'}`;
                return closingBreakdownOpen && i >= 1 && i <= 4 ? 'exp-fin-child' : '';
              }}
            />
          </div>
        </Card>

        {/* <Card
          title="Lock / Audit"
          icon={<Icon name="activity" size={18} />}
          right={<div className="att-inline">{lockAuditCols.control}</div>}
        >
          <div className="exp-meta">
            <div><span>Scope / Store</span><strong>{targetName}</strong></div>
            <div><span>Status</span><strong>{isFinalized ? 'Finalized' : isDayLocked ? 'Locked' : 'Open'}</strong></div>
            <div><span>Locked By</span><strong>{closingSummary?.lockedBy || '-'}</strong></div>
            <div><span>Locked At</span><strong>{formatDateTime(closingSummary?.lockedAt)}</strong></div>
            <div><span>Closing ID</span><strong>{closingSummary?.closingId ? closingSummary.closingId.slice(0, 8) : '-'}</strong></div>
          </div>
          <Tbl
            head={lockAuditCols.visibleHead}
            rows={lockAuditCols.filterRows(
              closingAudit.map(a => [
                formatDateTime(a.createdAt),
                a.createdBy,
                <Badge t={a.action} />,
                formatClosingAuditDetails(a),
              ] as ReactNode[]),
            )}
            empty="No lock/unlock audit events recorded for this date yet."
          />
        </Card> */}

        {/* <Card
          title="Financial Period Finalization"
          icon={<Icon name="lock" size={18} />}
          right={periodCols.control}
        >
          {perms.canFinalize && (
            <div className="exp-inline-form wrap" style={{ marginBottom: 12 }}>
              <span className="exp-code-pill">{targetName}</span>
              <input
                aria-label="Period start"
                type="date"
                value={periodFrom}
                onChange={e => setPeriodFrom(e.target.value)}
              />
              <input
                aria-label="Period end"
                type="date"
                value={periodTo}
                min={periodFrom}
                onChange={e => setPeriodTo(e.target.value)}
              />
              <button
                type="button"
                className="primary"
                disabled={closingBusy}
                onClick={() => void handleFinalizePeriod()}
              >
                Finalize Period
              </button>
            </div>
          )}
          <Tbl
            head={periodCols.visibleHead}
            rows={periodCols.filterRows(
              periods.map(p => [
                formatExpenseDate(p.periodFrom),
                formatExpenseDate(p.periodTo),
                <Badge t={p.finalized ? 'Finalized' : 'Reopened'} />,
                p.reopenedBy || '-',
                p.reason || '-',
                p.finalized && perms.canFinalize ? (
                  <button
                    type="button"
                    className="mini"
                    disabled={closingBusy}
                    onClick={() => {
                      setReopenPeriodTarget(p);
                      setReopenReasonInput('');
                      setReopenModalErr('');
                    }}
                  >
                    Reopen
                  </button>
                ) : (
                  '-'
                ),
              ] as ReactNode[]),
            )}
            empty="No finalized periods recorded."
          />
        </Card> */}

        {(() => {
          const dateAdvancesPaid = staticAdvances.filter(
            a => a.date === closingDate && a.approvalStatus !== 'Rejected' && a.paymentStatus !== 'Unpaid',
          );
          const advancesPaid = dateAdvancesPaid.reduce((s, a) => s + a.amount, 0);

          const dateRepayments = staticRepayments.filter(r => r.date === closingDate);
          const directCashRepayments = dateRepayments
            .filter(r => r.method === 'Cash')
            .reduce((s, r) => s + r.amount, 0);
          const directBankUpiRepayments = dateRepayments
            .filter(r => r.method === 'UPI' || r.method === 'Bank Transfer')
            .reduce((s, r) => s + r.amount, 0);
          const payrollDeductionRecoveries = dateRepayments
            .filter(r => r.method === 'Payroll Recovery')
            .reduce((s, r) => s + r.amount, 0);
          const totalDirectRepayments = directCashRepayments + directBankUpiRepayments;

          const closingBal =
            STATIC_ACCOUNT_BASELINE.openingBalance +
            STATIC_ACCOUNT_BASELINE.totalIncome +
            totalDirectRepayments -
            STATIC_ACCOUNT_BASELINE.normalExpenses -
            advancesPaid -
            STATIC_ACCOUNT_BASELINE.salaryPayments;

          return (
            <Card
              title={`Daily Account & Advance Closing Summary (${formatExpenseDate(closingDate)})`}
              icon={<Icon name="dashboard" size={18} />}
              right={
                <button type="button" className="mini" onClick={() => setTab('advances')}>
                  Open Employee Advances →
                </button>
              }
            >
              <div className="exp-closing-kpis">
                <div className="exp-closing-kpi">
                  <span>Advances Paid</span>
                  <strong className="is-bad">{formatInrMoney(advancesPaid)}</strong>
                </div>
                <div className="exp-closing-kpi">
                  <span>Direct Repayments</span>
                  <strong className="is-ok">{formatInrMoney(totalDirectRepayments)}</strong>
                </div>
                <div className="exp-closing-kpi">
                  <span>Payroll Deductions</span>
                  <strong>{formatInrMoney(payrollDeductionRecoveries)}</strong>
                </div>
                <div className="exp-closing-kpi is-net">
                  <span>Calculated Closing Balance</span>
                  <strong>{formatInrMoney(closingBal)}</strong>
                </div>
              </div>
              <Tbl
                head={['Account Line Item', 'Flow / Type', 'Amount']}
                rows={[
                  ['Opening Balance', <span className="att-badge">Baseline</span>, formatInrMoney(STATIC_ACCOUNT_BASELINE.openingBalance)],
                  ['Total Income', <span className="att-badge t-present">Inflow (+)</span>, formatInrMoney(STATIC_ACCOUNT_BASELINE.totalIncome)],
                  ['Normal Operating Expenses', <span className="att-badge t-absent">Outflow (-)</span>, formatInrMoney(STATIC_ACCOUNT_BASELINE.normalExpenses)],
                  ['Employee Advances Paid (Actual Outflow)', <span className="att-badge t-absent">Outflow (-)</span>, formatInrMoney(advancesPaid)],
                  ['Direct Employee Repayments — Cash (via Admin)', <span className="att-badge t-present">Inflow (+)</span>, formatInrMoney(directCashRepayments)],
                  ['Direct Employee Repayments — UPI / Bank (via Admin)', <span className="att-badge t-present">Inflow (+)</span>, formatInrMoney(directBankUpiRepayments)],
                  ['Payroll Salary Deduction Recoveries', <span className="att-badge t-pending">Salary Deduction (No double-count)</span>, formatInrMoney(payrollDeductionRecoveries)],
                  ['Salary Payments', <span className="att-badge t-absent">Outflow (-)</span>, formatInrMoney(STATIC_ACCOUNT_BASELINE.salaryPayments)],
                  [<strong>Calculated Closing Balance</strong>, <span className="att-badge t-present">Net Cash &amp; Bank</span>, <strong>{formatInrMoney(closingBal)}</strong>],
                ]}
              />
              {(dateAdvancesPaid.length > 0 || dateRepayments.length > 0) && (
                <div style={{ marginTop: 14 }}>
                  <Tbl
                    head={['Type', 'ID', 'Employee', 'Method / Mode', 'Reference', 'Amount']}
                    rows={[
                      ...dateAdvancesPaid.map(a => [
                        <span className="att-badge t-absent">Advance Paid (-)</span>,
                        a.id,
                        `${a.employeeName} (${a.employeeCode})`,
                        a.paymentMethod,
                        a.paymentReference,
                        formatInrMoney(a.amount),
                      ]),
                      ...dateRepayments.map(r => [
                        <span className={`att-badge ${r.method === 'Payroll Recovery' ? 't-pending' : 't-present'}`}>
                          {r.method === 'Payroll Recovery' ? 'Salary Deduction' : 'Direct Repayment (+)'}
                        </span>,
                        r.id,
                        `${r.employeeName} (${r.employeeCode})`,
                        r.method,
                        r.reference,
                        formatInrMoney(r.amount),
                      ]),
                    ]}
                  />
                </div>
              )}
            </Card>
          );
        })()}
      </>
    );
  };

  /* ---------- RENDER: Expense Reports ---------- */
  const renderReports = (): ReactNode => {
    const totals = computeExpenseStats(mappedReportExpenses);
    const reportFiltered = mappedReportExpenses.filter(e => {
      for (const [col, spec] of reportFilterState.activeEntries) {
        if (!matchesRegisterColumnFilter(col, spec, e)) return false;
      }
      return true;
    });

    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    const reportDropdownOptions: Partial<Record<RegisterColumnKey, string[]>> = {
      Store: uniqSort(['Business / Owner', ...mappedReportExpenses.map(e => e.storeName)]),
      Scope: ['Store', 'Business'],
      Category: uniqSort(mappedReportExpenses.map(e => e.categoryName)),
      Subcategory: uniqSort(mappedReportExpenses.map(e => e.subcategoryName || '-')),
      'Paid Via': uniqSort([...paymentMethods, ...mappedReportExpenses.map(e => e.paidVia)]),
      Status: ['Submitted', 'Draft', 'Locked'],
    };

    const selectedStoreLabel =
      repApplied.store === BUSINESS_SCOPE_ID
        ? 'Business / Owner'
        : repApplied.store
          ? storesById.get(repApplied.store)?.name ?? 'Selected Store'
          : 'All stores / consolidated';

    const handleExportReportExcel = (): void => {
      if (!reportFiltered.length && !repSummary) {
        setToast('No expense report data to export.');
        return;
      }
      try {
        exportExpenseReportExcel({
          expenses: reportFiltered,
          visibleHead: reportCols.visibleHead,
          filterRows: reportCols.filterRows,
          from: repApplied.from,
          to: repApplied.to,
          storeLabel: selectedStoreLabel,
          serverSummary: repSummary,
          resolveStoreName: (id, fallback) => (id ? storesById.get(id)?.name ?? fallback : fallback),
        });
      } catch (err) {
        setToast(extractExpenseApiError(err, 'Failed to export report Excel.').message);
      }
    };

    const handleExportReportPdf = (): void => {
      if (!reportFiltered.length && !repSummary) {
        setToast('No expense report data to export.');
        return;
      }
      try {
        exportExpenseReportPdf({
          expenses: reportFiltered,
          visibleHead: reportCols.visibleHead,
          filterRows: reportCols.filterRows,
          from: repApplied.from,
          to: repApplied.to,
          storeLabel: selectedStoreLabel,
          serverSummary: repSummary,
          resolveStoreName: (id, fallback) => (id ? storesById.get(id)?.name ?? fallback : fallback),
        });
      } catch (err) {
        setToast(extractExpenseApiError(err, 'Failed to export report PDF.').message);
      }
    };

    return (
      <>
        <div className="exp-report-filter-card no-print">
          <div className="exp-report-filter-top">
            <label className="exp-report-fld exp-report-fld-store">
              <span>Store / Consolidated</span>
              <select aria-label="Report store filter" value={repStore} onChange={e => setRepStore(e.target.value)}>
                <option value="">All stores / consolidated</option>
                {permittedStores.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
                {(perms.isAdmin || perms.allowedStoreIds.length === 0) && (
                  <option value={BUSINESS_SCOPE_ID}>Business / Owner</option>
                )}
              </select>
            </label>
            <label className="exp-report-fld exp-report-fld-date">
              <span>From Date</span>
              <input
                type="date"
                aria-label="Report from date"
                value={repFrom}
                max={repTo && repTo < maxSelectableDate ? repTo : maxSelectableDate}
                onChange={e => {
                  const next = updateDateRangeFrom(e.target.value, repTo, maxSelectableDate);
                  setRepFrom(next.from);
                  if (next.to !== repTo) setRepTo(next.to);
                }}
              />
            </label>
            <label className="exp-report-fld exp-report-fld-date">
              <span>To Date</span>
              <input
                type="date"
                aria-label="Report to date"
                value={repTo}
                min={repFrom || undefined}
                max={maxSelectableDate}
                onChange={e => {
                  const next = updateDateRangeTo(repFrom, e.target.value, maxSelectableDate);
                  setRepTo(next.to);
                }}
              />
            </label>
          </div>

          <div className="exp-report-filter-row">
            <label className="exp-report-fld">
              <span>Scope</span>
              <select aria-label="Report scope filter" value={repScope} onChange={e => setRepScope(e.target.value)}>
                <option value="">All scopes</option>
                <option value="Store">Store</option>
                <option value="Business">Business / Owner</option>
              </select>
            </label>
            <label className="exp-report-fld">
              <span>Category</span>
              <select
                aria-label="Report category filter"
                value={repCategoryId}
                onChange={e => {
                  setRepCategoryId(e.target.value);
                  setRepSubcategoryId('');
                }}
              >
                <option value="">All categories</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="exp-report-fld">
              <span>Subcategory</span>
              <select aria-label="Report subcategory filter" value={repSubcategoryId} onChange={e => setRepSubcategoryId(e.target.value)}>
                <option value="">All subcategories</option>
                {subcategories
                  .filter(s => !repCategoryId || s.categoryId === repCategoryId)
                  .map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
              </select>
            </label>
            <label className="exp-report-fld">
              <span>Payment</span>
              <select aria-label="Report payment filter" value={repPaidVia} onChange={e => setRepPaidVia(e.target.value)}>
                <option value="">All payments</option>
                {paymentMethods.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="exp-report-fld">
              <span>Status</span>
              <select aria-label="Report status filter" value={repStatus} onChange={e => setRepStatus(e.target.value)}>
                <option value="">All statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Draft">Draft</option>
                <option value="Locked">Locked</option>
              </select>
            </label>
            <label className="exp-report-fld exp-report-fld-search">
              <span>Search expenses</span>
              <div className="exp-report-search-wrap">
                <Icon name="search" size={14} />
                <input
                  type="search"
                  aria-label="Search expenses"
                  value={repQ}
                  onChange={e => setRepQ(e.target.value)}
                  placeholder="Search expenses"
                />
              </div>
            </label>
          </div>

          <div className="exp-report-actions-row">
            <button
              type="button"
              className="primary exp-report-apply-btn"
              disabled={repLoading}
              onClick={() => {
                const dateErr = validateExpenseDateRange(repFrom, repTo, maxSelectableDate);
                if (dateErr) {
                  setToast(dateErr);
                  return;
                }
                setRepApplied({
                  from: repFrom,
                  to: repTo,
                  store: repStore,
                  scope: repScope,
                  categoryId: repCategoryId,
                  subcategoryId: repSubcategoryId,
                  paidVia: repPaidVia,
                  status: repStatus,
                  q: repQ,
                });
              }}
            >
              <FilterFunnelIcon />
              <span>{repLoading ? 'Loading...' : 'Apply'}</span>
            </button>
            <button
              type="button"
              className="mini exp-report-btn"
              onClick={() => {
                const defaultFrom = `${todayStr().slice(0, 8)}01`;
                const defaultTo = todayStr();
                setRepStore('');
                setRepFrom(defaultFrom);
                setRepTo(defaultTo);
                setRepScope('');
                setRepCategoryId('');
                setRepSubcategoryId('');
                setRepPaidVia('');
                setRepStatus('');
                setRepQ('');
                setRepApplied({
                  from: defaultFrom,
                  to: defaultTo,
                  store: '',
                  scope: '',
                  categoryId: '',
                  subcategoryId: '',
                  paidVia: '',
                  status: '',
                  q: '',
                });
              }}
            >
              <Icon name="reset" size={14} />
              <span>Reset</span>
            </button>
            {perms.canExport && (
              <>
                <button
                  type="button"
                  className="mini exp-report-btn"
                  disabled={repLoading || (!reportFiltered.length && !repSummary)}
                  onClick={handleExportReportExcel}
                  title="Download Expense Report Excel (.xlsx)"
                >
                  <Icon name="download" size={14} />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  className="mini exp-report-btn"
                  disabled={repLoading || (!reportFiltered.length && !repSummary)}
                  onClick={handleExportReportPdf}
                  title="Download Expense Report PDF (.pdf)"
                >
                  <Icon name="download" size={14} />
                  <span>Export PDF</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="mini exp-report-btn"
              onClick={() => window.print()}
              title="Print Expense Report"
            >
              <Icon name="printer" size={14} />
              <span>Print</span>
            </button>
          </div>
        </div>

        {repError && (
          <div className="exp-alert-banner" role="alert">
            <span className="exp-alert-banner-msg">{repError}</span>
            <button type="button" className="mini" onClick={() => void loadReportData()}>
              Retry
            </button>
          </div>
        )}

        <div className="att-stats">
          <Stat
            label="Filtered Total"
            value={formatInrMoney(totals.total)}
            icon={<Icon name="register" size={18} />}
            tone="bad"
            sub={`${totals.count} entries`}
          />
          <Stat
            label="Cash Outflow"
            value={formatInrMoney(totals.cashOut)}
            icon={<Icon name="reports" size={18} />}
            tone="warn"
          />
          <Stat
            label="Bank / UPI Outflow"
            value={formatInrMoney(totals.bankOut)}
            icon={<Icon name="dashboard" size={18} />}
            tone="info"
          />
          <Stat
            label="Operating / Capital"
            value={`${formatInrMoney(totals.operating)} / ${formatInrMoney(totals.capitalOut)}`}
            icon={<Icon name="register" size={18} />}
          />
          <Stat
            label="Salary Advance"
            value={formatInrMoney(totals.salaryAdvance)}
            icon={<Icon name="reports" size={18} />}
          />
          {repSummary && (
            <Stat
              label="Server Summary Total"
              value={formatInrMoney(repSummary.totalAmount)}
              icon={<Icon name="check" size={18} />}
              sub="Store + Date range"
            />
          )}
        </div>

        {repSummary && (
          <div className="exp-split-grid">
            <Card title="By Category" icon={<Icon name="settings" size={16} />}>
              {(repSummary.byCategory ?? []).length === 0 ? (
                <p className="att-empty">No category breakdown.</p>
              ) : (
                <div className="exp-breakdown-list">
                  {repSummary.byCategory.map((item, idx) => (
                    <div key={`${item.id ?? item.label}-${idx}`} className="exp-breakdown-row">
                      <span>
                        <strong>{item.label}</strong>
                        <span className="exp-breakdown-meta">({item.count})</span>
                      </span>
                      <strong>{formatInrMoney(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="By Payment Method" icon={<Icon name="reports" size={16} />}>
              {(repSummary.byPaymentMethod ?? []).length === 0 ? (
                <p className="att-empty">No payment breakdown.</p>
              ) : (
                <div className="exp-breakdown-list">
                  {repSummary.byPaymentMethod.map((item, idx) => (
                    <div key={`${item.label}-${idx}`} className="exp-breakdown-row">
                      <span>
                        <strong>{item.label}</strong>
                        <span className="exp-breakdown-meta">({item.count})</span>
                      </span>
                      <strong>{formatInrMoney(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="By Store / Scope" icon={<Icon name="branches" size={16} />}>
              {(repSummary.byBranch ?? []).length === 0 ? (
                <p className="att-empty">No store breakdown.</p>
              ) : (
                <div className="exp-breakdown-list">
                  {repSummary.byBranch.map((item, idx) => (
                    <div key={`${item.id ?? item.label}-${idx}`} className="exp-breakdown-row">
                      <span>
                        <strong>{item.id ? storesById.get(item.id)?.name ?? item.label : item.label}</strong>
                        <span className="exp-breakdown-meta">({item.count})</span>
                      </span>
                      <strong>{formatInrMoney(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        <Card
          title="Expense Report"
          icon={<Icon name="reports" size={18} />}
          right={
            <div className="att-inline">
              {reportFilterState.hasActive && (
                <button type="button" className="exp-clear-all-btn" onClick={reportFilterState.clearAll}>
                  <Icon name="reset" size={13} />
                  <span>Clear All Filters ({reportFilterState.activeEntries.length})</span>
                </button>
              )}
              <span className="exp-count-pill">{reportFiltered.length} records</span>
              {reportCols.control}
            </div>
          }
        >
          {mappedReportExpenses.length === 0 ? (
            <p className="att-empty">No report rows for the selected filters.</p>
          ) : reportFiltered.length === 0 ? (
            <div className="att-tbl-wrap exp-register-tbl">
              <div className="att-scroll">
                <table>
                  <thead>
                    <tr>
                      {reportCols.visibleHead.map((label, colIdx) => (
                        <th key={`${label}-${colIdx}`}>
                          {reportFilterState.renderHead(label, label === 'Amount' ? 'Amount (\u20B9)' : label)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={reportCols.visibleHead.length} className="exp-table-empty-cell">
                        <span>No report rows match the active column filters.</span>
                        <button type="button" className="exp-cf-link" onClick={reportFilterState.clearAll}>
                          Clear All Filters
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Tbl
              className="exp-register-tbl"
              renderHead={label => reportFilterState.renderHead(label, label === 'Amount' ? 'Amount (\u20B9)' : label)}
              head={reportCols.visibleHead}
              rows={reportCols.filterRows(
                reportFiltered.map(e => [
                  formatExpenseDate(e.date),
                  e.storeName,
                  e.scope,
                  e.categoryName,
                  e.subcategoryName || '-',
                  formatInrMoney(e.amount),
                  e.paidVia,
                  <Badge t={e.locked ? 'Locked' : e.status} />,
                ] as ReactNode[]),
              )}
              empty="No report rows match the active filters."
            />
          )}
        </Card>

        {reportFilterState.openFilter && tab === 'reports' && (
          <ColumnFilterPopover
            key={`rep-${reportFilterState.openFilter.col}`}
            col={reportFilterState.openFilter.col}
            meta={FILTERABLE_COLUMNS[reportFilterState.openFilter.col]}
            anchorEl={reportFilterState.openFilter.anchorEl}
            initialSpec={reportFilterState.filters[reportFilterState.openFilter.col]}
            options={reportDropdownOptions[reportFilterState.openFilter.col]}
            onApply={reportFilterState.apply}
            onClear={reportFilterState.clear}
            onClose={reportFilterState.close}
          />
        )}

        {(() => {
          const empReportRows = STATIC_ADVANCE_EMPLOYEES.filter(emp => {
            if (advRepEmpId && emp.id !== advRepEmpId) return false;
            if (advRepStore && emp.branchId !== advRepStore) return false;
            const summary = computeEmployeeAdvanceSummary(emp.id, staticAdvances, staticRepayments);
            if (advRepRecoveryStatus !== 'ALL' && summary.recoveryStatus !== advRepRecoveryStatus) return false;
            return true;
          }).map(emp => {
            const filteredAdvs = staticAdvances.filter(
              a =>
                a.employeeId === emp.id &&
                (!advRepFrom || a.date >= advRepFrom) &&
                (!advRepTo || a.date <= advRepTo),
            );
            const filteredReps = staticRepayments.filter(
              r =>
                r.employeeId === emp.id &&
                (!advRepFrom || r.date >= advRepFrom) &&
                (!advRepTo || r.date <= advRepTo),
            );
            const summary = computeEmployeeAdvanceSummary(emp.id, filteredAdvs, filteredReps);
            return { emp, summary };
          });

          const exportAdvanceReportCsv = (): void => {
            const head = ['Employee ID', 'Employee Name', 'Store', 'Total Advance', 'Total Recovered', 'Outstanding', 'Monthly Recovery', 'Pending Recovery', 'Recovery Status'];
            const lines = [
              head.join(','),
              ...empReportRows.map(({ emp, summary }) =>
                [
                  emp.code,
                  `"${emp.name}"`,
                  `"${emp.branchName}"`,
                  summary.totalAdvanceReceived,
                  summary.totalRepaid,
                  summary.previousOutstanding,
                  emp.monthlyRecoveryDefault,
                  summary.pendingDeductionsAmount,
                  summary.recoveryStatus,
                ].join(','),
              ),
            ];
            triggerBlobDownload(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `employee-advance-report-${todayStr()}.csv`);
          };

          return (
            <Card
              title="Employee Advance Report (Static)"
              icon={<Icon name="reports" size={18} />}
              right={
                <button type="button" className="mini" onClick={exportAdvanceReportCsv}>
                  <Icon name="download" size={14} />
                  <span>Export Advance CSV</span>
                </button>
              }
            >
              <div className="exp-adv-controls-row" style={{ marginBottom: 12 }}>
                <label className="exp-adv-mini-fld">
                  <span>Employee</span>
                  <select value={advRepEmpId} onChange={e => setAdvRepEmpId(e.target.value)}>
                    <option value="">All employees</option>
                    {STATIC_ADVANCE_EMPLOYEES.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.name} ({emp.code})</option>
                    ))}
                  </select>
                </label>
                <label className="exp-adv-mini-fld">
                  <span>From Date</span>
                  <input type="date" value={advRepFrom} onChange={e => setAdvRepFrom(e.target.value)} />
                </label>
                <label className="exp-adv-mini-fld">
                  <span>To Date</span>
                  <input type="date" value={advRepTo} max={todayStr()} onChange={e => setAdvRepTo(e.target.value)} />
                </label>
                <label className="exp-adv-mini-fld">
                  <span>Store</span>
                  <select value={advRepStore} onChange={e => setAdvRepStore(e.target.value)}>
                    <option value="">All stores</option>
                    <option value="main_branch">Main Branch</option>
                    <option value="ranipet">Ranipet</option>
                    <option value="velachery">Velachery</option>
                  </select>
                </label>
                <label className="exp-adv-mini-fld">
                  <span>Recovery Status</span>
                  <select
                    value={advRepRecoveryStatus}
                    onChange={e => setAdvRepRecoveryStatus(e.target.value as 'ALL' | AdvanceRecoveryStatus)}
                  >
                    <option value="ALL">All</option>
                    <option value="Unrecovered">Unrecovered</option>
                    <option value="Partially Recovered">Partially Recovered</option>
                    <option value="Fully Recovered">Fully Recovered</option>
                  </select>
                </label>
              </div>
              <Tbl
                head={[
                  'Employee', 'Store', 'Total Advance Received', 'Total Recovered',
                  'Outstanding Balance', 'Monthly Recovery', 'Pending Recovery', 'Recovery Status',
                ]}
                rows={empReportRows.map(({ emp, summary }) => [
                  `${emp.name} (${emp.code})`,
                  emp.branchName,
                  formatInrMoney(summary.totalAdvanceReceived),
                  formatInrMoney(summary.totalRepaid),
                  formatInrMoney(summary.previousOutstanding),
                  formatInrMoney(emp.monthlyRecoveryDefault),
                  formatInrMoney(summary.pendingDeductionsAmount),
                  <span className={`att-badge ${summary.recoveryStatus === 'Fully Recovered' ? 't-present' : summary.recoveryStatus === 'Partially Recovered' ? 't-pending' : 't-absent'}`}>
                    {summary.recoveryStatus}
                  </span>,
                ])}
                defaultPageSize={10}
                empty="No employee advance records match the selected filters."
              />
            </Card>
          );
        })()}
      </>
    );
  };

  /* ---------- RENDER: Activity History ---------- */
  const renderActivity = (): ReactNode => {
    const renderActivityHead = (label: string): ReactNode => {
      if (!(label in ACTIVITY_FILTERABLE_COLUMNS)) {
        return <span className="exp-th-label">{label}</span>;
      }
      const colKey = label as ActivityColumnKey;
      const spec = actColFilters[colKey];
      const active = isColumnFilterActive(ACTIVITY_FILTERABLE_COLUMNS[colKey].kind, spec);
      const isOpen = openActColFilter?.col === colKey;
      return (
        <div className="exp-th-inner">
          <span className="exp-th-label">{label}</span>
          <button
            type="button"
            className={`exp-th-filter-btn${active ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}
            aria-label={`Filter ${label}`}
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            title={active ? `${label} filter active` : `Filter ${label}`}
            onClick={ev => {
              const btn = ev.currentTarget;
              setOpenActColFilter(prev => (prev?.col === colKey ? null : { col: colKey, anchorEl: btn }));
            }}
          >
            <FilterFunnelIcon active={active} />
          </button>
        </div>
      );
    };

    const pageStart = actTotalCount === 0 ? 0 : actApplied.page * 20 + 1;
    const pageEnd = Math.min((actApplied.page + 1) * 20, actTotalCount);

    return (
      <>
        <div className="att-filter-bar">
          <div className="att-inline">
            <select aria-label="Activity kind filter" value={actKind} onChange={e => setActKind(e.target.value)}>
              <option value="">All activity kinds</option>
              <option value="Expense">Expense</option>
              <option value="ExpenseCategory">Expense Category</option>
              <option value="ExpenseSubcategory">Expense Subcategory</option>
              <option value="ExpenseAttachment">Attachment</option>
              <option value="ExpensePayrollSync">Payroll Sync</option>
              <option value="DailyClosing">Daily Closing</option>
              <option value="ExpensePeriod">Expense Period</option>
            </select>
            <select aria-label="Activity store filter" value={actStore} onChange={e => setActStore(e.target.value)}>
              <option value="">All stores / global</option>
              {permittedStores.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Activity from date"
              value={actFrom}
              max={actTo && actTo < maxSelectableDate ? actTo : maxSelectableDate}
              onChange={e => {
                const next = updateDateRangeFrom(e.target.value, actTo, maxSelectableDate);
                setActFrom(next.from);
                if (next.to !== actTo) setActTo(next.to);
              }}
            />
            <input
              type="date"
              aria-label="Activity to date"
              value={actTo}
              min={actFrom || undefined}
              max={maxSelectableDate}
              onChange={e => {
                const next = updateDateRangeTo(actFrom, e.target.value, maxSelectableDate);
                setActTo(next.to);
              }}
            />
            <input
              value={actQ}
              onChange={e => setActQ(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !actLoading) {
                  const dateErr = validateExpenseDateRange(actFrom, actTo, maxSelectableDate);
                  if (dateErr) {
                    setToast(dateErr);
                    return;
                  }
                  setActApplied({
                    kind: actKind,
                    store: actStore,
                    from: actFrom,
                    to: actTo,
                    q: actQ,
                    page: 0,
                  });
                }
              }}
              placeholder="Search backend logs..."
            />
            <button
              type="button"
              className="primary"
              disabled={actLoading}
              onClick={() => {
                const dateErr = validateExpenseDateRange(actFrom, actTo, maxSelectableDate);
                if (dateErr) {
                  setToast(dateErr);
                  return;
                }
                setActApplied({
                  kind: actKind,
                  store: actStore,
                  from: actFrom,
                  to: actTo,
                  q: actQ,
                  page: 0,
                });
              }}
            >
              {actLoading ? 'Loading...' : 'Apply'}
            </button>
            <button
              type="button"
              className="mini"
              disabled={actLoading}
              onClick={() => {
                setActKind('');
                setActStore('');
                setActFrom('');
                setActTo('');
                setActQ('');
                setActApplied({ kind: '', store: '', from: '', to: '', q: '', page: 0 });
              }}
            >
              Reset
            </button>
          </div>
        </div>

        {actError && (
          <div className="exp-alert-banner" role="alert">
            <span className="exp-alert-banner-msg">{actError}</span>
            <button type="button" className="mini" disabled={actLoading} onClick={() => void loadActivityData()}>
              {actLoading ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        )}

        <Card
          title="Activity History"
          icon={<Icon name="activity" size={18} />}
          right={
            <div className="att-inline">
              <span className="exp-count-pill">{actTotalCount} total events</span>
              <button
                type="button"
                className="mini"
                disabled={actLoading}
                onClick={() => void loadActivityData()}
              >
                <Icon name="reset" size={14} />
                <span>{actLoading ? 'Refreshing...' : 'Refresh'}</span>
              </button>
              {activityCols.control}
            </div>
          }
        >
          <div className="exp-reg-toolbar">
            <div className="exp-reg-search-wrap">
              <Icon name="search" size={14} />
              <input
                aria-label="Filter loaded activity rows"
                type="text"
                className="exp-reg-search"
                value={actSearch}
                placeholder="Quick filter actor, action, module, description, reason on this page..."
                onChange={e => setActSearch(e.target.value)}
              />
              {actSearch && (
                <button
                  type="button"
                  className="exp-reg-search-clear"
                  aria-label="Clear search"
                  title="Clear search"
                  onClick={() => setActSearch('')}
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </div>
            <div className="exp-reg-filter-actions">
              {hasActiveActivityFilters && (
                <button
                  type="button"
                  className="exp-clear-all-btn"
                  onClick={() => {
                    setActColFilters({});
                    setActSearch('');
                    setOpenActColFilter(null);
                  }}
                >
                  <Icon name="reset" size={13} />
                  <span>
                    Clear Column Filters
                    {activeActFilterEntries.length > 0 ? ` (${activeActFilterEntries.length})` : ''}
                  </span>
                </button>
              )}
            </div>
          </div>

          {actLoading && actItems.length === 0 ? (
            <p className="exp-muted">Loading activity history from server...</p>
          ) : actError && actItems.length === 0 ? (
            <p className="exp-muted">Unable to load activity history. Use Retry above to try again.</p>
          ) : actItems.length === 0 ? (
            <p className="att-empty">No activity logs found for the selected criteria.</p>
          ) : (
            <div className="att-tbl-wrap exp-register-tbl">
              <Tbl
                className="exp-register-tbl"
                renderHead={label => renderActivityHead(label)}
                head={activityCols.visibleHead}
                rows={activityCols.filterRows(
                  filteredActivityLogs.map(l => [
                    l.dateLabel,
                    <span title={l.at}>{l.timeLabel}</span>,
                    l.actor,
                    <Badge t={l.action} />,
                    <Badge t={l.moduleLabel} />,
                    l.storeName,
                    l.text,
                    l.reason || '-',
                  ] as ReactNode[]),
                )}
                empty="No activity records match the active column filters."
              />
              {actTotalCount > 0 && (
                <div className="att-pag" role="navigation" aria-label="Activity pagination">
                  <span className="att-pag-range">
                    {pageStart}–{pageEnd} of {actTotalCount}
                  </span>
                  <div className="att-pag-ctrl">
                    <button
                      type="button"
                      className="att-pag-icon-btn"
                      disabled={actApplied.page <= 0 || actLoading}
                      onClick={() => setActApplied(p => ({ ...p, page: 0 }))}
                      aria-label="First page"
                    >
                      <Icon name="chevronsLeft" size={16} />
                    </button>
                    <button
                      type="button"
                      className="att-pag-icon-btn"
                      disabled={actApplied.page <= 0 || actLoading}
                      onClick={() => setActApplied(p => ({ ...p, page: Math.max(0, p.page - 1) }))}
                      aria-label="Previous page"
                    >
                      <Icon name="chevLeft" size={16} />
                    </button>
                    <span className="exp-code-pill">
                      Page {actApplied.page + 1} / {actTotalPages}
                    </span>
                    <button
                      type="button"
                      className="att-pag-icon-btn"
                      disabled={actApplied.page + 1 >= actTotalPages || actLoading}
                      onClick={() => setActApplied(p => ({ ...p, page: p.page + 1 }))}
                      aria-label="Next page"
                    >
                      <Icon name="chevRight" size={16} />
                    </button>
                    <button
                      type="button"
                      className="att-pag-icon-btn"
                      disabled={actApplied.page + 1 >= actTotalPages || actLoading}
                      onClick={() => setActApplied(p => ({ ...p, page: actTotalPages - 1 }))}
                      aria-label="Last page"
                    >
                      <Icon name="chevronsRight" size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        {openActColFilter && tab === 'activity' && (
          <ColumnFilterPopover
            key={openActColFilter.col}
            col={openActColFilter.col}
            meta={ACTIVITY_FILTERABLE_COLUMNS[openActColFilter.col]}
            anchorEl={openActColFilter.anchorEl}
            initialSpec={actColFilters[openActColFilter.col]}
            options={activityDropdownOptions[openActColFilter.col]}
            onApply={(col, spec) => {
              setActColFilters(prev => {
                const next = { ...prev };
                if (!spec) delete next[col];
                else next[col] = spec;
                return next;
              });
              setOpenActColFilter(null);
            }}
            onClear={col => {
              setActColFilters(prev => {
                const next = { ...prev };
                delete next[col];
                return next;
              });
              setOpenActColFilter(null);
            }}
            onClose={() => setOpenActColFilter(null)}
          />
        )}

        <Card title="Salary Advance & Repayment Audit Log (Static)" icon={<Icon name="activity" size={18} />}>
          <Tbl
            head={['Timestamp', 'Actor', 'Action', 'Target', 'Details', 'Notes / Attachment']}
            rows={staticAuditLogs.map(log => [
              new Date(log.at).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }),
              log.actor,
              <span
                className={`att-badge ${
                  log.action === 'Created' || log.action === 'Synced' || log.action === 'Closed'
                    ? 't-present'
                    : log.action === 'Deleted'
                      ? 't-absent'
                      : 't-pending'
                }`}
              >
                {log.action}
              </span>,
              log.target,
              log.details,
              [log.notes, log.attachmentName ? `Attachment: ${log.attachmentName}` : ''].filter(Boolean).join(' · ') || '—',
            ])}
            defaultPageSize={10}
            empty="No advance audit events recorded yet."
          />
        </Card>
      </>
    );
  };

  /* ---------- RENDER: Modals ---------- */
  const renderEditModal = (): ReactNode => {
    if (!editing || !editForm) return null;
    const subcatsForEdit = subcategories.filter(
      s => s.categoryId === editForm.categoryId && (s.active || s.id === editing.subcategoryId),
    );
    const categoriesForEdit = categories.filter(c => c.active || c.id === editing.categoryId);
    const apiEditEmployees =
      editForm.scope === 'Store' && editBranchEmployees !== null
        ? editBranchEmployees
        : allEmployees.filter(
            e =>
              editForm.scope === 'Business' ||
              !editForm.branchId ||
              !e.branchId ||
              e.branchId === editForm.branchId,
          );
    const employeeChoicesForEdit: AdvanceEmployeeDto[] = (() => {
      const seen = new Set(apiEditEmployees.map(e => e.id));
      const merged = [...apiEditEmployees];
      for (const se of STATIC_ADVANCE_EMPLOYEES) {
        if (!seen.has(se.id)) {
          merged.push({
            id: se.id,
            code: se.code,
            name: se.name,
            branchId: se.branchId,
            status: se.status,
          });
        }
      }
      return merged;
    })();
    const editSelectedEmp = editIsAdvance
      ? employeeChoicesForEdit.find(e => e.id === editForm.employeeId) ?? null
      : null;
    const editStaticEmpMeta = editSelectedEmp
      ? STATIC_ADVANCE_EMPLOYEES.find(e => e.id === editSelectedEmp.id) ?? null
      : null;
    const editAdvanceSummary = editSelectedEmp
      ? computeEmployeeAdvanceSummary(editSelectedEmp.id, staticAdvances, staticRepayments)
      : null;
    const editParsedAmt = Number(editForm.amount);
    const editNewAdvAmt = Number.isFinite(editParsedAmt) && editParsedAmt > 0 ? editParsedAmt : 0;
    const editEstSalary = editStaticEmpMeta
      ? formatInrMoney(editStaticEmpMeta.monthlySalary)
      : editSelectedEmp
        ? '₹18,000'
        : '—';

    return (
      <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Edit Expense">
        <div className="exp-modal">
          <div className="exp-modal-head">
            <div>
              <h3>Edit Expense</h3>
              <p className="exp-muted">
                Optimistic locking enabled (version {editForm.version}). Closed days block changes with HTTP 409.
              </p>
            </div>
            <button
              type="button"
              className="iconbtn"
              onClick={() => {
                setEditing(null);
                setEditForm(null);
              }}
              aria-label="Close"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="exp-modal-body">
            <div className="exp-grid">
              <Field label="Expense Date">
                <input
                  type="date"
                  value={editForm.expenseDate}
                  max={maxSelectableDate}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      expenseDate: clampDateNotFuture(e.target.value, maxSelectableDate),
                    })
                  }
                />
              </Field>
              <Field label="Scope">
                <select
                  value={editForm.scope}
                  onChange={e => {
                    const nextScope = e.target.value === 'Business' ? 'Business' : 'Store';
                    setEditForm({
                      ...editForm,
                      scope: nextScope,
                      branchId:
                        nextScope === 'Store'
                          ? editForm.branchId || permittedStores[0]?.id || ''
                          : '',
                    });
                  }}
                >
                  <option value="Store">Store Expense</option>
                  {perms.canCreateBusiness && <option value="Business">Business / Owner</option>}
                </select>
              </Field>
              <Field label="Store">
                <select
                  value={editForm.scope === 'Business' ? BUSINESS_SCOPE_ID : editForm.branchId}
                  disabled={editForm.scope === 'Business'}
                  onChange={e => setEditForm({ ...editForm, branchId: e.target.value })}
                >
                  {editForm.scope === 'Business' ? (
                    <option value={BUSINESS_SCOPE_ID}>Business / Owner</option>
                  ) : (
                    permittedStores.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))
                  )}
                </select>
              </Field>
              <Field label="Category">
                <select
                  value={editForm.categoryId}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      categoryId: e.target.value,
                      subcategoryId: '',
                      employeeId: '',
                    })
                  }
                >
                  <option value="">Select category</option>
                  {categoriesForEdit.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}{!c.active ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={editIsAdvance ? 'Employee (Salary Advance)' : 'Subcategory'}>
                {editIsAdvance ? (
                  <select
                    value={editForm.employeeId}
                    onChange={e => setEditForm({ ...editForm, employeeId: e.target.value, subcategoryId: '' })}
                  >
                    <option value="">Select employee</option>
                    {employeeChoicesForEdit.map(emp => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}{emp.code ? ` (${emp.code})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={editForm.subcategoryId}
                    onChange={e => setEditForm({ ...editForm, subcategoryId: e.target.value, employeeId: '' })}
                  >
                    <option value="">Select subcategory</option>
                    {subcatsForEdit.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}{!s.active ? ' (inactive)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              {editIsAdvance && (
                <Field label="Employee LOP (Reference)">
                  <input
                    type="text"
                    readOnly
                    aria-readonly="true"
                    tabIndex={-1}
                    className="exp-readonly-input"
                    value={editLop.displayText}
                    title={editLop.titleText}
                    aria-label="Employee LOP reference"
                  />
                </Field>
              )}
              <Field label="Payment Source">
                <select
                  value={editForm.paidVia}
                  onChange={e => setEditForm({ ...editForm, paidVia: e.target.value })}
                >
                  {[...new Set([...paymentMethods, editForm.paidVia])].map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </Field>
              {(editForm.scope === 'Business' || editIsAdvance) && (
                <Field label={editForm.scope === 'Business' ? 'Owner Payment Account' : 'Payment Account / Ref'}>
                  <input
                    value={editForm.paymentAccount}
                    onChange={e => setEditForm({ ...editForm, paymentAccount: e.target.value })}
                    placeholder={editForm.scope === 'Business' ? 'Account reference' : 'Payment reference (optional)'}
                  />
                </Field>
              )}
              <Field label="Amount (₹)">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={editForm.amount}
                  onChange={e => setEditForm({ ...editForm, amount: e.target.value })}
                />
              </Field>
              <Field label="Status">
                <select
                  value={editForm.status}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      status: e.target.value === 'Draft' ? 'Draft' : 'Submitted',
                    })
                  }
                >
                  <option value="Submitted">Submitted</option>
                  <option value="Draft">Draft</option>
                </select>
              </Field>
              <Field label="Bill / Proof Attachment">
                <input
                  ref={editFileRef}
                  type="file"
                  className="exp-file-hidden"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  disabled={editAttachmentLoading}
                  onChange={e => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleEditAttachmentUpload(file);
                  }}
                />
                <div className="exp-ctrl-wrap exp-file-wrap">
                  <span className="exp-ctrl-ico" aria-hidden="true">
                    <Icon name="download" size={15} />
                  </span>
                  <button
                    type="button"
                    className="exp-file-btn"
                    disabled={editAttachmentLoading}
                    onClick={() => editFileRef.current?.click()}
                  >
                    {editing.attachment?.knownPresent ? 'Replace File' : 'Choose File'}
                  </button>
                  <span
                    className="exp-file-name"
                    title={
                      editing.attachment?.knownPresent && editing.attachment.name
                        ? editing.attachment.name
                        : 'No file chosen'
                    }
                  >
                    {editing.attachment?.knownPresent && editing.attachment.name
                      ? editing.attachment.name
                      : 'No file chosen'}
                  </span>
                  {editing.attachment?.knownPresent && (
                    <div className="exp-file-actions">
                      <button
                        type="button"
                        className="exp-file-mini"
                        title="View attachment"
                        aria-label="View attachment"
                        disabled={editAttachmentLoading}
                        onClick={() => void handleViewOrDownloadAttachment(editing, 'view')}
                      >
                        <Icon name="eye" size={13} />
                      </button>
                      <button
                        type="button"
                        className="exp-file-mini"
                        title="Download attachment"
                        aria-label="Download attachment"
                        disabled={editAttachmentLoading}
                        onClick={() => void handleViewOrDownloadAttachment(editing, 'download')}
                      >
                        <Icon name="download" size={13} />
                      </button>
                      <button
                        type="button"
                        className="exp-file-mini"
                        title="Remove attachment"
                        aria-label="Remove attachment"
                        disabled={editAttachmentLoading}
                        onClick={() => void handleEditAttachmentRemove()}
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </div>
                  )}
                </div>
                <span className="exp-file-hint">PDF, JPG, JPEG or PNG (Max 5 MB)</span>
              </Field>
              <Field label="Comments" wide>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editForm.comments}
                  onChange={e => setEditForm({ ...editForm, comments: e.target.value })}
                />
              </Field>
            </div>

            {editIsAdvance && editSelectedEmp && editAdvanceSummary && (
              <div
                className={editAdvanceSummary.previousOutstanding > 0 ? 'exp-adv-warn' : 'exp-adv-pending-strip'}
                style={{ marginTop: 12 }}
                role="status"
                aria-label="Selected employee advance summary"
              >
                <Icon name="overtime" size={15} />
                <span>
                  <strong>{editSelectedEmp.name} ({editSelectedEmp.code || editSelectedEmp.id.slice(0, 8)})</strong>
                  {' · '}Salary: {editEstSalary}
                  {' · '}Prev. Outstanding: {formatInrMoney(editAdvanceSummary.previousOutstanding)}
                  {' · '}Edited Advance: {formatInrMoney(editNewAdvAmt)}
                  {' · '}<strong>Total Outstanding: {formatInrMoney(editAdvanceSummary.previousOutstanding + editNewAdvAmt)}</strong>
                </span>
              </div>
            )}
            {uploadProgress?.target === 'edit' && (
              <div className="exp-upload-progress" role="status">
                <div className="exp-upload-bar"><span style={{ width: `${uploadProgress.percent}%` }} /></div>
                <span>Uploading {uploadProgress.fileName} ({uploadProgress.percent}%)</span>
              </div>
            )}

            {editErr && (
              <div className="exp-alert-banner" style={{ marginTop: 12 }} role="alert">
                <span className="exp-alert-banner-msg">{editErr}</span>
                {editVersionStale && (
                  <button type="button" className="mini" onClick={() => void reloadEditingExpense()}>
                    Reload Latest
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="exp-modal-foot">
            <button
              type="button"
              className="mini"
              onClick={() => {
                setEditing(null);
                setEditForm(null);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              disabled={editSaving}
              onClick={() => void handleSaveEdit()}
            >
              {editSaving ? 'Updating...' : 'Update Expense'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`att ${collapsed ? 'is-side-collapsed' : ''} exp-root`}>
      <aside className="att-side no-print" aria-label="Expense sidebar">
        <div className="att-side-head">
          {!collapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Icon name="register" size={20} /></span>
              <div className="att-side-meta"><strong>Expenses</strong></div>
            </div>
          )}
          <button
            type="button"
            className="att-side-toggle"
            onClick={() => setCollapsed(v => !v)}
            aria-label={collapsed ? 'Expand Expenses Panel' : 'Collapse Expenses Panel'}
            title={collapsed ? 'Expand Expenses Panel' : 'Collapse Expenses Panel'}
          >
            <Icon name={collapsed ? 'chevronsRight' : 'chevronsLeft'} size={16} />
          </button>
        </div>
        <nav className="att-nav" aria-label="Expense sections">
          {GROUPS.map(g => (
            <div key={g.label} className="grp">
              <p>{g.label}</p>
              {g.keys.map(k => {
                const t = TABS.find(x => x.key === k)!;
                return (
                  <button
                    key={k}
                    type="button"
                    className={tab === k ? 'on' : ''}
                    onClick={() => setTab(k)}
                    title={collapsed ? t.label : undefined}
                    aria-current={tab === k ? 'page' : undefined}
                  >
                    <span className="att-nav-lbl">
                      <Icon name={t.icon} size={16} />
                      <span>{t.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <main className="att-main">
        <header className="att-head">
          <div>
            <h2>{currentTitle}</h2>
            <p>{currentDesc}</p>
          </div>
          <div className="att-inline">
            <span className="exp-head-date">
              <Icon name="calendarCheck" size={14} />
              <span>
                {new Date().toLocaleDateString('en-IN', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </span>
          </div>
        </header>

        {conflictBanner && (
          <div className="exp-alert-banner" role="alert">
            <span className="exp-alert-banner-msg">{conflictBanner.message}</span>
            <div className="exp-alert-banner-actions">
              {conflictBanner.canRefresh && (
                <button type="button" className="mini" onClick={() => void refreshAllVisibleViews()}>
                  Refresh Data
                </button>
              )}
              <button type="button" className="mini" onClick={() => setConflictBanner(null)}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {initialLoading ? (
          <Card title="Loading Expense Workspace" icon={<Icon name="register" size={18} />}>
            <p className="exp-muted">Loading expenses, categories, stores and closings from server...</p>
          </Card>
        ) : loadError ? (
          <Card title="Unable to Load Expenses" icon={<Icon name="register" size={18} />}>
            <div className="exp-alert-banner" role="alert">
              <span className="exp-alert-banner-msg">{loadError}</span>
              <button type="button" className="primary" onClick={() => void loadCoreData(true)}>
                Retry
              </button>
            </div>
          </Card>
        ) : (
          <>
            {tab === 'dashboard' && renderDashboard()}
            {tab === 'register' && renderRegister()}
            {tab === 'advances' && renderAdvances()}
            {tab === 'categories' && renderCategories()}
            {tab === 'closing' && renderClosing()}
            {tab === 'reports' && renderReports()}
            {tab === 'activity' && renderActivity()}
          </>
        )}
      </main>

      {renderEditModal()}

      {viewingExpense && (() => {
        const advMeta = staticAdvances.find(a => a.id === viewingExpense.id) ?? null;
        return (
          <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="View Expense Details">
            <div className="exp-modal small">
              <div className="exp-modal-head">
                <div>
                  <h3>{viewingExpense.advance ? 'Salary Advance Details' : 'Expense Details'}</h3>
                  <p className="exp-muted">
                    {viewingExpense.id} · {formatExpenseDate(viewingExpense.date)}
                  </p>
                </div>
                <button type="button" className="iconbtn" onClick={() => setViewingExpense(null)} aria-label="Close">
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div className="exp-modal-body">
                <div className="exp-adv-confirm-hero">
                  <div>
                    <div className="exp-adv-confirm-emp">
                      {viewingExpense.advance
                        ? viewingExpense.employeeName || viewingExpense.subcategoryName || 'Employee'
                        : viewingExpense.categoryName}
                    </div>
                    <div className="exp-adv-confirm-sub">
                      {viewingExpense.scope} · {viewingExpense.storeName}
                    </div>
                  </div>
                  <div className="exp-adv-confirm-amt">{formatInrMoney(viewingExpense.amount)}</div>
                </div>
                <div className="exp-adv-confirm-list">
                  <div><span>Category</span><strong>{viewingExpense.categoryName}</strong></div>
                  <div><span>Payment Mode</span><strong>{viewingExpense.paidVia}</strong></div>
                  <div><span>Account / Ref</span><strong>{viewingExpense.paymentAccount || '—'}</strong></div>
                  <div><span>Status</span><strong>{viewingExpense.locked ? 'Locked' : viewingExpense.status}</strong></div>
                  {viewingExpense.advance && (
                    <div><span>Payroll Sync</span><strong>{viewingExpense.payrollSyncStatus || 'Pending Sync'}</strong></div>
                  )}
                  {advMeta && (
                    <>
                      <div><span>Deduction / Repayment</span><strong>{advMeta.recoveryType}</strong></div>
                      <div>
                        <span>{advMeta.customReturnDate ? 'Expected Return Date' : 'Adjustment Month'}</span>
                        <strong>{advMeta.customReturnDate ? formatExpenseDate(advMeta.customReturnDate) : advMeta.adjustmentMonth}</strong>
                      </div>
                      <div><span>Recovery Status</span><strong>{advMeta.recoveryStatus}</strong></div>
                    </>
                  )}
                  <div><span>Notes / Comments</span><strong>{viewingExpense.comments || '—'}</strong></div>
                  <div><span>Attachment</span><strong>{viewingExpense.attachment?.name || advMeta?.attachmentName || 'No attachment'}</strong></div>
                </div>
              </div>
              <div className="exp-modal-foot">
                <button type="button" className="primary" onClick={() => setViewingExpense(null)}>Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {inlineAdvConfirmOpen && (() => {
        const emp =
          STATIC_ADVANCE_EMPLOYEES.find(e => e.id === inlineEmployeeId) ??
          allEmployees.find(e => e.id === inlineEmployeeId);
        const staticEmpMeta = STATIC_ADVANCE_EMPLOYEES.find(e => e.id === inlineEmployeeId) ?? null;
        const amt = Number(inlineAmount) || 0;
        const summary = emp
          ? computeEmployeeAdvanceSummary(emp.id, staticAdvances, staticRepayments)
          : { previousOutstanding: 0 };
        const storeLabel =
          inlineScope === 'Business'
            ? 'Business / Owner Expense'
            : `Store · ${storesById.get(inlineStore)?.name ?? 'Selected Store'}`;
        const repaymentDetail =
          inlineAdvRecoveryType === 'Monthly Salary Deduction'
            ? `${formatInrMoney(Number(inlineAdvMonthlyRecovery) > 0 ? Number(inlineAdvMonthlyRecovery) : staticEmpMeta?.monthlyRecoveryDefault ?? 2500)}/mo (${inlineAdvAdjustmentMonth})`
            : inlineAdvReturnDate
              ? `Return by ${formatExpenseDate(inlineAdvReturnDate)}`
              : 'Flexible return date';
        return (
          <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Confirm Employee Advance">
            <div className="exp-modal small">
              <div className="exp-modal-head">
                <div>
                  <h3>Confirm Employee Advance</h3>
                  <p className="exp-muted">Review payment and balance details before saving.</p>
                </div>
                <button type="button" className="iconbtn" onClick={() => setInlineAdvConfirmOpen(false)} aria-label="Close">
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div className="exp-modal-body">
                <div className="exp-adv-confirm-hero">
                  <div>
                    <div className="exp-adv-confirm-emp">
                      {emp ? `${emp.name}${emp.code ? ` (${emp.code})` : ''}` : inlineEmployeeId}
                    </div>
                    <div className="exp-adv-confirm-sub">{storeLabel} · {formatExpenseDate(inlineDate)}</div>
                  </div>
                  <div className="exp-adv-confirm-amt">{formatInrMoney(amt)}</div>
                </div>

                <div className="exp-adv-confirm-kpis">
                  <div className="exp-adv-confirm-kpi">
                    <span>Prev. Outstanding</span>
                    <strong>{formatInrMoney(summary.previousOutstanding)}</strong>
                  </div>
                  <div className="exp-adv-confirm-kpi">
                    <span>+ New Advance</span>
                    <strong>{formatInrMoney(amt)}</strong>
                  </div>
                  <div className="exp-adv-confirm-kpi is-highlight">
                    <span>New Outstanding</span>
                    <strong>{formatInrMoney(summary.previousOutstanding + amt)}</strong>
                  </div>
                </div>

                <div className="exp-adv-confirm-list">
                  <div><span>Payment Mode</span><strong>{inlinePaidVia}</strong></div>
                  <div><span>Account / Reference</span><strong>{inlinePaymentAccount.trim() || 'Auto / Optional'}</strong></div>
                  <div><span>Repayment Plan</span><strong>{inlineAdvRecoveryType} · {repaymentDetail}</strong></div>
                  {inlineAttachment && <div><span>Attachment</span><strong>{inlineAttachment.name}</strong></div>}
                  {inlineComments.trim() && <div><span>Comments</span><strong>{inlineComments.trim()}</strong></div>}
                </div>
              </div>
              <div className="exp-modal-foot">
                <button type="button" className="mini" onClick={() => setInlineAdvConfirmOpen(false)}>Cancel</button>
                <button type="button" className="primary" onClick={handleStaticAdvanceSubmit}>Confirm &amp; Save Advance</button>
              </div>
            </div>
          </div>
        );
      })()}

      {repConfirmOpen && (() => {
        const empFromStatic = STATIC_ADVANCE_EMPLOYEES.find(e => e.id === repEmpId);
        const empFromAdv = staticAdvances.find(a => a.employeeId === repEmpId);
        const emp = empFromStatic
          ? { id: empFromStatic.id, name: empFromStatic.name, code: empFromStatic.code }
          : empFromAdv
            ? { id: empFromAdv.employeeId, name: empFromAdv.employeeName, code: empFromAdv.employeeCode }
            : undefined;
        const amt = Number(repAmount) || 0;
        const summary = emp
          ? computeEmployeeAdvanceSummary(emp.id, staticAdvances, staticRepayments)
          : { previousOutstanding: 0 };
        return (
          <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Confirm Advance Repayment">
            <div className="exp-modal small">
              <div className="exp-modal-head">
                <div>
                  <h3>Confirm Advance Repayment</h3>
                  <p className="exp-muted">Verify repayment details before updating outstanding balance.</p>
                </div>
                <button type="button" className="iconbtn" onClick={() => setRepConfirmOpen(false)} aria-label="Close">
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div className="exp-modal-body">
                <div className="exp-adv-confirm-hero">
                  <div>
                    <div className="exp-adv-confirm-emp">{emp ? `${emp.name} (${emp.code})` : repEmpId}</div>
                    <div className="exp-adv-confirm-sub">{repMethod} · {formatExpenseDate(repDate)}</div>
                  </div>
                  <div className="exp-adv-confirm-amt">{formatInrMoney(amt)}</div>
                </div>
                <div className="exp-adv-confirm-list">
                  <div><span>Previous Outstanding</span><strong>{formatInrMoney(summary.previousOutstanding)}</strong></div>
                  <div><span>Repayment Amount</span><strong>{formatInrMoney(amt)}</strong></div>
                  <div><span>Adjustment Month</span><strong>{repMonth}</strong></div>
                  <div><span>Remaining Balance</span><strong>{formatInrMoney(Math.max(0, summary.previousOutstanding - amt))}</strong></div>
                </div>
              </div>
              <div className="exp-modal-foot">
                <button type="button" className="mini" onClick={() => setRepConfirmOpen(false)}>Cancel</button>
                <button type="button" className="primary" onClick={handleRecordRepayment}>Confirm Repayment</button>
              </div>
            </div>
          </div>
        );
      })()}

      {deleteTarget && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Delete Expense">
          <div className="exp-modal small">
            <div className="exp-modal-head">
              <div>
                <h3>Delete Expense</h3>
                <p className="exp-muted">
                  {deleteTarget.categoryName} ({formatInrMoney(deleteTarget.amount)}) on {formatExpenseDate(deleteTarget.date)}
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setDeleteTarget(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="exp-modal-body">
              <Field label="Deletion reason (audited)" wide>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={deleteReason}
                  onChange={e => setDeleteReason(e.target.value)}
                  placeholder="Optional reason recorded in expense activity history"
                />
              </Field>
              {deleteErr && <p className="exp-err" role="alert">{deleteErr}</p>}
            </div>
            <div className="exp-modal-foot">
              <button type="button" className="mini" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={deleteSubmitting}
                onClick={() => void handleConfirmDeleteExpense()}
              >
                {deleteSubmitting ? 'Deleting...' : 'Delete Expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {lockModalOpen && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Lock Daily Closing">
          <div className="exp-modal small">
            <div className="exp-modal-head">
              <div>
                <h3>Lock Daily Closing</h3>
                <p className="exp-muted">
                  {closingTarget === BUSINESS_SCOPE_ID
                    ? 'Business / Owner'
                    : storesById.get(closingTarget)?.name || 'Store'}{' '}
                  - {formatExpenseDate(closingDate)}
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setLockModalOpen(false)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="exp-modal-body">
              <Field label="Lock note / reason (optional)" wide>
                <textarea
                  rows={3}
                  value={lockReasonInput}
                  onChange={e => setLockReasonInput(e.target.value)}
                  placeholder="Optional closing note"
                />
              </Field>
              <p className="exp-muted">
                Once locked, expenses in this store/scope for {formatExpenseDate(closingDate)} cannot be created, modified or deleted until unlocked.
              </p>
              {closingModalErr && <p className="exp-err" role="alert">{closingModalErr}</p>}
            </div>
            <div className="exp-modal-foot">
              <button type="button" className="mini" onClick={() => setLockModalOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={closingBusy}
                onClick={() => void handleConfirmLockDay()}
              >
                {closingBusy ? 'Locking...' : 'Lock Day'}
              </button>
            </div>
          </div>
        </div>
      )}

      {unlockModalOpen && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Unlock Daily Closing">
          <div className="exp-modal small">
            <div className="exp-modal-head">
              <div>
                <h3>Unlock Daily Closing</h3>
                <p className="exp-muted">
                  {closingTarget === BUSINESS_SCOPE_ID
                    ? 'Business / Owner'
                    : storesById.get(closingTarget)?.name || 'Store'}{' '}
                  - {formatExpenseDate(closingDate)}
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setUnlockModalOpen(false)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="exp-modal-body">
              <Field label="Correction reason (required)" wide>
                <textarea
                  rows={3}
                  value={unlockReasonInput}
                  onChange={e => setUnlockReasonInput(e.target.value)}
                  placeholder="Why is this day being unlocked?"
                />
              </Field>
              <p className="exp-muted">
                Unlock will be recorded in the closing audit trail. Lock the day again after corrections.
              </p>
              {closingModalErr && <p className="exp-err" role="alert">{closingModalErr}</p>}
            </div>
            <div className="exp-modal-foot">
              <button type="button" className="mini" onClick={() => setUnlockModalOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={closingBusy}
                onClick={() => void handleConfirmUnlockDay()}
              >
                {closingBusy ? 'Unlocking...' : 'Unlock Day'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reopenPeriodTarget && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Reopen Financial Period">
          <div className="exp-modal small">
            <div className="exp-modal-head">
              <div>
                <h3>Reopen Period</h3>
                <p className="exp-muted">
                  {formatExpenseDate(reopenPeriodTarget.periodFrom)} to {formatExpenseDate(reopenPeriodTarget.periodTo)}
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setReopenPeriodTarget(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="exp-modal-body">
              <Field label="Reopen reason (required)" wide>
                <textarea
                  rows={3}
                  value={reopenReasonInput}
                  onChange={e => setReopenReasonInput(e.target.value)}
                  placeholder="Reason for reopening finalized period"
                />
              </Field>
              {reopenModalErr && <p className="exp-err" role="alert">{reopenModalErr}</p>}
            </div>
            <div className="exp-modal-foot">
              <button type="button" className="mini" onClick={() => setReopenPeriodTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={closingBusy}
                onClick={() => void handleConfirmReopenPeriod()}
              >
                {closingBusy ? 'Reopening...' : 'Reopen Period'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteMaster && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" aria-label="Confirm Master Delete">
          <div className="exp-modal small">
            <div className="exp-modal-head">
              <div>
                <h3>Delete {confirmDeleteMaster.kind === 'category' ? 'Category' : 'Subcategory'}</h3>
                <p className="exp-muted">{confirmDeleteMaster.item.name}</p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setConfirmDeleteMaster(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="exp-modal-body">
              <p className="exp-muted">
                This will soft-delete the {confirmDeleteMaster.kind}. Items linked to existing expenses may be blocked by server validation.
              </p>
              {masterDeleteErr && <p className="exp-err" role="alert">{masterDeleteErr}</p>}
            </div>
            <div className="exp-modal-foot">
              <button type="button" className="mini" onClick={() => setConfirmDeleteMaster(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={masterDeleteBusy}
                onClick={() => void handleConfirmMasterDelete()}
              >
                {masterDeleteBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" onClick={closePreview}>
          <div className="exp-modal" onClick={e => e.stopPropagation()}>
            <div className="exp-modal-head">
              <div>
                <h3>Bill / Proof</h3>
                <p className="exp-muted">{preview.name}</p>
              </div>
              <div className="att-inline">
                {preview.url && (
                  <a className="mini" href={preview.url} download={preview.name} style={{ textDecoration: 'none' }}>
                    Download
                  </a>
                )}
                <button type="button" className="iconbtn" onClick={closePreview} aria-label="Close">
                  <Icon name="close" size={16} />
                </button>
              </div>
            </div>
            <div className="exp-modal-body exp-preview">
              {preview.loading && <p className="exp-muted">Loading preview...</p>}
              {!preview.loading && preview.error && <p className="exp-err" role="alert">{preview.error}</p>}
              {!preview.loading && !preview.error && preview.url && (
                preview.type.includes('pdf') || preview.name.toLowerCase().endsWith('.pdf') ? (
                  <iframe title={preview.name} src={preview.url} />
                ) : preview.type.startsWith('image/') || /\.(jpe?g|png)$/i.test(preview.name) ? (
                  <img src={preview.url} alt={preview.name} />
                ) : (
                  <p className="exp-muted">This file type cannot be previewed. Use Download.</p>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="att-toast no-print" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
