import type { AuthUser } from '../../types/auth.ts';
import type { ApiProblem } from '../../types/api.types.ts';
import type { EmployeeCompensationProfileDto } from '../staff-management/types/employeeCompensation.types.ts';
import type {
  AttendanceRecordDto,
  LeaveRequestDto,
  LeaveTypeDto,
  MonthMatrixDto,
} from '../staff-management/services/attendanceApiService.ts';
import type { StoreOption } from '../../services/storeService.ts';
import type {
  AdvanceEmployeeDto,
  ClosingAuditDto,
  ClosingSummaryDto,
  ExpenseActivityDto,
  ExpenseAttachmentDto,
  ExpenseCategoryDto,
  ExpenseDto,
  ExpenseRequest,
  ExpenseRequestStatusDto,
  ExpenseSubcategoryDto,
} from '../../services/expenseApiService.ts';

export const BUSINESS_SCOPE_ID = '__business__';
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
export const BANK_PAYMENT_METHODS = new Set([
  'UPI',
  'Card',
  'NetBanking',
  'Bank Transfer',
  'Wallet',
]);
export const DEFAULT_PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Card',
  'NetBanking',
  'Wallet',
  'Bank Transfer',
  'Credit',
  'Other',
];

export interface ExpenseAttachmentMeta {
  id?: string;
  name: string;
  type: string;
  size?: number;
  knownPresent?: boolean;
  knownMissing?: boolean;
}

export interface ApiExpenseRecord {
  id: string;
  date: string;
  storeId: string;
  branchId: string | null;
  storeName: string;
  scope: 'Business' | 'Store';
  categoryId: string;
  categoryName: string;
  categoryCode: string | null;
  advance: boolean;
  subcategoryId: string;
  subcategoryName: string;
  capital: boolean;
  employeeId: string | null;
  employeeName: string;
  comments: string;
  paidVia: string;
  paymentAccount: string;
  amount: number;
  status: 'Draft' | 'Submitted' | 'Locked';
  rawStatus: string;
  locked: boolean;
  payrollPending: boolean;
  payrollSyncStatus: string | null;
  version: number;
  attachment?: ExpenseAttachmentMeta;
}

export interface ApiExpenseActivityRecord {
  id: string;
  at: string;
  isoDate: string;
  dateLabel: string;
  timeLabel: string;
  logDate: string;
  actor: string;
  action: string;
  category: string;
  moduleLabel: string;
  text: string;
  branchId: string | null;
  storeName: string;
  expenseId: string | null;
  reason: string;
}

export interface ExpensePermissions {
  actorName: string;
  isAdmin: boolean;
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canManageCategories: boolean;
  canLock: boolean;
  canUnlock: boolean;
  canFinalize: boolean;
  canCreateBusiness: boolean;
  canExport: boolean;
  allowedStoreIds: string[];
}

export interface ExtractedApiError {
  message: string;
  status?: number;
  isConflict: boolean;
  isClosingLocked: boolean;
  isVersionConflict: boolean;
  isForbidden: boolean;
  fieldErrors?: Record<string, string[]>;
}

const ADMIN_ROLE_SET = new Set([
  'ADMIN',
  'SUPER_ADMIN',
  'OWNER',
  'STORE_OWNER',
  'BUSINESS_OWNER',
]);

function normalizeToken(value: string): string {
  return value.trim().toUpperCase().replace(/^ROLE_/, '').replace(/[\s-]+/g, '_');
}

export function getExpensePermissionsFromAuth(user: AuthUser | null): ExpensePermissions {
  const rawRoles = Array.isArray(user?.roles) ? user.roles : [];
  const rawPerms = Array.isArray(user?.permissions) ? user.permissions : [];
  const roles = new Set(rawRoles.map(r => normalizeToken(String(r))));
  const perms = new Set(rawPerms.map(p => normalizeToken(String(p))));
  const allowedStoreIds = Array.from(
    new Set(
      (Array.isArray(user?.authorizedStoreIds) ? user.authorizedStoreIds : [])
        .map(id => String(id).trim())
        .filter(Boolean),
    ),
  );

  const hasAllPerms = perms.has('PERMISSIONS.ALL') || perms.has('*');
  const isAdmin =
    Boolean(user) &&
    (Array.from(roles).some(r => ADMIN_ROLE_SET.has(r)) || hasAllPerms);

  const hasPerm = (token: string): boolean => perms.has(normalizeToken(token));

  const canCreate = Boolean(
    user && (isAdmin || hasPerm('Permissions.Expenses.Create') || hasPerm('EXPENSE_CREATE')),
  );
  const canUpdate = Boolean(
    user && (isAdmin || hasPerm('Permissions.Expenses.Update')),
  );
  const canDelete = Boolean(
    user && (isAdmin || hasPerm('Permissions.Expenses.Delete')),
  );
  const canRead = Boolean(
    user &&
    (isAdmin ||
      hasPerm('Permissions.Expenses.Read') ||
      hasPerm('EXPENSE_VIEW') ||
      canCreate ||
      canUpdate ||
      canDelete),
  );

  return {
    actorName: user?.username || user?.email || 'User',
    isAdmin,
    canRead,
    canCreate,
    canUpdate,
    canDelete,
    canManageCategories: canCreate || canUpdate || canDelete,
    canLock: canUpdate || (canRead && hasPerm('EXPENSE_LOCK')),
    canUnlock: canUpdate || hasPerm('EXPENSE_UNLOCK'),
    canFinalize: canUpdate || (isAdmin && hasPerm('EXPENSE_FINALIZE')),
    canCreateBusiness: canCreate && (isAdmin || allowedStoreIds.length === 0),
    canExport: canRead && (!hasPerm('EXPENSE_VIEW') || isAdmin || hasPerm('Permissions.Expenses.Read') || hasPerm('EXPENSE_EXPORT')),
    allowedStoreIds,
  };
}

export function extractExpenseApiError(err: unknown, fallback: string): ExtractedApiError {
  const errObj =
    err && typeof err === 'object'
      ? (err as {
        status?: number;
        data?: ApiProblem | null;
        userMessage?: string;
        message?: string;
      })
      : {};

  const status = typeof errObj.status === 'number' ? errObj.status : undefined;
  const problem = errObj.data && typeof errObj.data === 'object' ? errObj.data : undefined;
  const detail = typeof problem?.detail === 'string' ? problem.detail.trim() : '';
  const title = typeof problem?.title === 'string' ? problem.title.trim() : '';
  const userMessage = typeof errObj.userMessage === 'string' ? errObj.userMessage.trim() : '';
  const rawMessage = typeof errObj.message === 'string' ? errObj.message.trim() : '';
  const fieldErrors =
    problem?.errors && typeof problem.errors === 'object' ? problem.errors : undefined;

  const flatFieldMessages: string[] = [];
  if (fieldErrors) {
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (Array.isArray(messages) && messages.length > 0) {
        flatFieldMessages.push(`${field}: ${messages.join(', ')}`);
      }
    }
  }

  let message = detail || userMessage || rawMessage || title || fallback;
  if (flatFieldMessages.length > 0) {
    const joinedFields = flatFieldMessages.join('; ');
    message = detail && !detail.includes(joinedFields) ? `${detail} (${joinedFields})` : joinedFields;
  }

  if (status === 403 && !detail) {
    message = 'You do not have permission to perform this expense action.';
  }

  const lower = `${detail} ${message} ${title}`.toLowerCase();
  const isConflict = status === 409;
  const isClosingLocked =
    isConflict &&
    (lower.includes('closing') || lower.includes('locked') || lower.includes('finalized'));
  const isVersionConflict =
    isConflict &&
    !isClosingLocked &&
    (lower.includes('version') ||
      lower.includes('optimistic') ||
      lower.includes('stale') ||
      lower.includes('modified') ||
      lower.includes('conflict'));

  return {
    message,
    status,
    isConflict,
    isClosingLocked,
    isVersionConflict,
    isForbidden: status === 403,
    fieldErrors,
  };
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function formatExpenseDate(iso: string): string {
  if (!isValidIsoDate(iso)) return iso || '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function localTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function clampDateNotFuture(value: string, maxDate: string = localTodayIso()): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isValidIsoDate(trimmed) && isValidIsoDate(maxDate) && trimmed > maxDate) {
    return maxDate;
  }
  return trimmed;
}

export function updateDateRangeFrom(
  nextFrom: string,
  currentTo: string,
  maxDate: string = localTodayIso(),
): { from: string; to: string } {
  const from = clampDateNotFuture(nextFrom, maxDate);
  let to = clampDateNotFuture(currentTo, maxDate);
  if (isValidIsoDate(from) && isValidIsoDate(to) && from > to) {
    to = from;
  }
  return { from, to };
}

export function updateDateRangeTo(
  currentFrom: string,
  nextTo: string,
  maxDate: string = localTodayIso(),
): { from: string; to: string } {
  const from = clampDateNotFuture(currentFrom, maxDate);
  let to = clampDateNotFuture(nextTo, maxDate);
  if (isValidIsoDate(from) && isValidIsoDate(to) && to < from) {
    to = from;
  }
  return { from, to };
}

export function validateExpenseDateRange(
  from: string,
  to: string,
  maxDate: string = localTodayIso(),
): string | null {
  const f = from.trim();
  const t = to.trim();
  if (f && !isValidIsoDate(f)) {
    return 'Please select a valid Start / From date.';
  }
  if (t && !isValidIsoDate(t)) {
    return 'Please select a valid End / To date.';
  }
  if (isValidIsoDate(maxDate) && ((f && f > maxDate) || (t && t > maxDate))) {
    return 'Future dates are not allowed.';
  }
  if (f && t && f > t) {
    return 'Start Date must be on or before End Date.';
  }
  return null;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function toIsoDateFromTimestamp(iso: string | null | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatInrMoney(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return `\u20B9${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function validateAttachmentFile(file: File | null | undefined): string | null {
  if (!file) return null;
  if (file.size <= 0) return 'Selected attachment file is empty.';
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return 'Attachment size must be 5 MB or smaller.';
  }
  const type = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const validExt = ext === 'pdf' || ext === 'jpg' || ext === 'jpeg' || ext === 'png';
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(type) && !validExt) {
    return 'Only PDF, JPG, JPEG, or PNG files are allowed.';
  }
  return null;
}

export function attachmentDtoToMeta(dto: ExpenseAttachmentDto): ExpenseAttachmentMeta {
  return {
    id: dto.id,
    name: dto.fileName,
    type: dto.mimeType,
    size: dto.sizeBytes,
    knownPresent: true,
    knownMissing: false,
  };
}

export function mapExpenseDtoToViewModel(
  dto: ExpenseDto,
  lookups: {
    storesById: Map<string, StoreOption>;
    categoriesById: Map<string, ExpenseCategoryDto>;
    subcategoriesById: Map<string, ExpenseSubcategoryDto>;
    employeesById: Map<string, AdvanceEmployeeDto>;
    attachmentsByExpenseId?: Map<string, ExpenseAttachmentMeta>;
  },
): ApiExpenseRecord {
  const scope: 'Business' | 'Store' =
    dto.scope === 'Business' || !dto.branchId ? 'Business' : 'Store';
  const storeName =
    scope === 'Business'
      ? 'Business / Owner'
      : lookups.storesById.get(dto.branchId ?? '')?.name ?? dto.branchId ?? 'Store';

  const cat = lookups.categoriesById.get(dto.categoryId);
  const sub = dto.subcategoryId ? lookups.subcategoriesById.get(dto.subcategoryId) : undefined;
  const emp = dto.employeeId ? lookups.employeesById.get(dto.employeeId) : undefined;

  const isAdvance = Boolean(cat?.advance);
  const employeeName = emp
    ? `${emp.name}${emp.code ? ` (${emp.code})` : ''}`
    : dto.employeeId ?? '';

  const subcategoryName = isAdvance
    ? employeeName || '-'
    : sub?.name || (dto.subcategoryId ? dto.subcategoryId : '-');

  const normalizedStatus: ApiExpenseRecord['status'] = dto.locked
    ? 'Locked'
    : dto.status === 'Draft'
      ? 'Draft'
      : 'Submitted';

  return {
    id: dto.id,
    date: dto.expenseDate,
    storeId: scope === 'Business' ? BUSINESS_SCOPE_ID : dto.branchId ?? '',
    branchId: scope === 'Business' ? null : dto.branchId,
    storeName,
    scope,
    categoryId: dto.categoryId,
    categoryName: cat?.name ?? dto.categoryId,
    categoryCode: cat?.code ?? null,
    advance: isAdvance,
    subcategoryId: dto.subcategoryId ?? '',
    subcategoryName,
    capital: Boolean(sub?.capital),
    employeeId: dto.employeeId,
    employeeName,
    comments: dto.comments ?? '',
    paidVia: dto.paidVia,
    paymentAccount: dto.paymentAccount ?? '',
    amount: Number(dto.amount) || 0,
    status: normalizedStatus,
    rawStatus: dto.status,
    locked: Boolean(dto.locked),
    payrollPending: Boolean(dto.payrollPending),
    payrollSyncStatus: dto.payrollSyncStatus ?? null,
    version: typeof dto.version === 'number' ? dto.version : 0,
    attachment: lookups.attachmentsByExpenseId?.get(dto.id),
  };
}

const ACTIVITY_MODULE_LABELS: Record<string, string> = {
  Expense: 'Expense',
  ExpenseCategory: 'Category',
  ExpenseSubcategory: 'Subcategory',
  ExpenseAttachment: 'Attachment',
  ExpensePayrollSync: 'Payroll Sync',
  DailyClosing: 'Daily Closing',
  ExpensePeriod: 'Expense Period',
};

export function deriveActivityModule(kind: string | null | undefined): string {
  const trimmed = (kind ?? '').trim();
  if (!trimmed) return 'Expense';
  return ACTIVITY_MODULE_LABELS[trimmed] ?? trimmed;
}

export function deriveActivityAction(text: string | null | undefined): string {
  const norm = (text ?? '').trim().toLowerCase();
  if (!norm) return 'Recorded';
  if (norm.startsWith('created') || norm.startsWith('create')) return 'Created';
  if (norm.startsWith('updated') || norm.startsWith('update')) return 'Updated';
  if (norm.startsWith('deleted') || norm.startsWith('delete')) return 'Deleted';
  if (norm.startsWith('uploaded') || norm.startsWith('upload')) return 'Uploaded';
  if (norm.startsWith('replaced') || norm.startsWith('replace')) return 'Replaced';
  if (norm.startsWith('removed') || norm.startsWith('remove')) return 'Removed';
  if (norm.startsWith('unlocked') || norm.startsWith('unlock')) return 'Unlocked';
  if (norm.startsWith('locked') || norm.startsWith('lock')) return 'Locked';
  if (norm.startsWith('finalized') || norm.startsWith('finalize')) return 'Finalized';
  if (norm.startsWith('reopened') || norm.startsWith('reopen')) return 'Reopened';
  if (
    norm.startsWith('payroll sync') ||
    norm.startsWith('payroll_sync') ||
    norm.startsWith('synced') ||
    norm.startsWith('sync')
  ) {
    return 'Synced';
  }
  if (norm.startsWith('failed') || norm.startsWith('fail')) return 'Failed';
  return 'Recorded';
}

export function mapActivityDtoToViewModel(
  dto: ExpenseActivityDto,
  storesById: Map<string, StoreOption>,
): ApiExpenseActivityRecord {
  const kind = (dto.kind || 'Expense').trim() || 'Expense';
  const rawLogDate = dto.logDate && isValidIsoDate(dto.logDate) ? dto.logDate : '';
  const isoDate = rawLogDate || toIsoDateFromTimestamp(dto.createdAt);
  const dateLabel = isoDate ? formatExpenseDate(isoDate) : '-';
  const timeLabel = formatTimeOnly(dto.createdAt);

  return {
    id: dto.id,
    at: formatDateTime(dto.createdAt),
    isoDate,
    dateLabel,
    timeLabel,
    logDate: dto.logDate || '',
    actor: (dto.createdBy || '').trim() || 'System',
    action: deriveActivityAction(dto.text),
    category: kind,
    moduleLabel: deriveActivityModule(kind),
    text: dto.text || '',
    branchId: dto.branchId ?? null,
    storeName: dto.branchId
      ? storesById.get(dto.branchId)?.name ?? dto.branchId
      : 'Business / Global',
    expenseId: dto.expenseId ?? null,
    reason: dto.reason || '',
  };
}

export interface ExpenseFormInput {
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
  version?: number | null;
}

export function buildExpenseRequest(
  input: ExpenseFormInput,
  categoriesById: Map<string, ExpenseCategoryDto>,
  subcategoriesById: Map<string, ExpenseSubcategoryDto>,
  options: { isEdit?: boolean; maxDate?: string } = {},
): { payload?: ExpenseRequest; error?: string } {
  if (!isValidIsoDate(input.expenseDate)) {
    return { error: 'Please select a valid expense date.' };
  }
  if (options.maxDate && isValidIsoDate(options.maxDate) && input.expenseDate > options.maxDate) {
    return { error: 'Future dates are not allowed for expenses.' };
  }

  const scope = input.scope === 'Business' ? 'Business' : 'Store';
  const branchId = scope === 'Business' ? null : input.branchId.trim();
  if (scope === 'Store' && (!branchId || branchId === BUSINESS_SCOPE_ID)) {
    return { error: 'Please select a store.' };
  }

  if (!input.categoryId) {
    return { error: 'Expense category is required.' };
  }
  const cat = categoriesById.get(input.categoryId);
  if (!cat) {
    return { error: 'Selected category was not found.' };
  }

  let subcategoryId: string | null = null;
  let employeeId: string | null = null;

  if (cat.advance) {
    if (!input.employeeId.trim()) {
      return { error: 'Select an employee for Salary Advance.' };
    }
    employeeId = input.employeeId.trim();
  } else if (input.subcategoryId.trim()) {
    const sub = subcategoriesById.get(input.subcategoryId.trim());
    if (!sub || sub.categoryId !== cat.id) {
      return { error: 'Selected subcategory does not belong to the chosen category.' };
    }
    subcategoryId = sub.id;
  }

  const amountNum = Number(input.amount);
  if (!Number.isFinite(amountNum) || amountNum < 0.01) {
    return { error: 'Enter a valid amount greater than 0.' };
  }
  const amount = Math.round(amountNum * 100) / 100;

  if (!input.paidVia.trim()) {
    return { error: 'Payment method is required.' };
  }

  const status: ExpenseRequestStatusDto =
    input.status === 'Draft' ? 'Draft' : 'Submitted';

  if (options.isEdit && typeof input.version !== 'number') {
    return { error: 'Expense version is missing. Refresh and retry.' };
  }

  return {
    payload: {
      expenseDate: input.expenseDate,
      scope,
      branchId,
      categoryId: cat.id,
      subcategoryId,
      employeeId,
      paidVia: input.paidVia.trim(),
      paymentAccount: scope === 'Business' && input.paymentAccount.trim()
        ? input.paymentAccount.trim()
        : null,
      amount,
      comments: input.comments.trim(),
      status,
      ...(options.isEdit ? { version: input.version ?? 0 } : {}),
    },
  };
}

export interface ComputedExpenseStats {
  count: number;
  storeCount: number;
  businessCount: number;
  total: number;
  storeTotal: number;
  businessTotal: number;
  operating: number;
  storeOperating: number;
  businessOperating: number;
  salaryAdvance: number;
  storeSalaryAdvance: number;
  businessSalaryAdvance: number;
  capitalOut: number;
  storeCapitalOut: number;
  businessCapitalOut: number;
  cashOut: number;
  cashOperatingOut: number;
  cashCapitalOut: number;
  bankOut: number;
  otherOut: number;
  storeCashOut: number;
  storeBankOut: number;
  storeOtherOut: number;
  businessCashOut: number;
  businessBankOut: number;
  businessOtherOut: number;
}

export function computeExpenseStats(rows: ApiExpenseRecord[]): ComputedExpenseStats {
  const out: ComputedExpenseStats = {
    count: rows.length,
    storeCount: 0,
    businessCount: 0,
    total: 0,
    storeTotal: 0,
    businessTotal: 0,
    operating: 0,
    storeOperating: 0,
    businessOperating: 0,
    salaryAdvance: 0,
    storeSalaryAdvance: 0,
    businessSalaryAdvance: 0,
    capitalOut: 0,
    storeCapitalOut: 0,
    businessCapitalOut: 0,
    cashOut: 0,
    cashOperatingOut: 0,
    cashCapitalOut: 0,
    bankOut: 0,
    otherOut: 0,
    storeCashOut: 0,
    storeBankOut: 0,
    storeOtherOut: 0,
    businessCashOut: 0,
    businessBankOut: 0,
    businessOtherOut: 0,
  };

  for (const r of rows) {
    const amt = Number(r.amount) || 0;
    const isBusiness = r.scope === 'Business';
    out.total += amt;
    if (isBusiness) {
      out.businessCount += 1;
      out.businessTotal += amt;
    } else {
      out.storeCount += 1;
      out.storeTotal += amt;
    }

    if (r.advance) {
      out.salaryAdvance += amt;
      if (isBusiness) out.businessSalaryAdvance += amt;
      else out.storeSalaryAdvance += amt;
    } else if (r.capital) {
      out.capitalOut += amt;
      if (isBusiness) out.businessCapitalOut += amt;
      else out.storeCapitalOut += amt;
    } else {
      out.operating += amt;
      if (isBusiness) out.businessOperating += amt;
      else out.storeOperating += amt;
    }

    if (r.paidVia === 'Cash') {
      out.cashOut += amt;
      if (r.capital) out.cashCapitalOut += amt;
      else out.cashOperatingOut += amt;
      if (isBusiness) out.businessCashOut += amt;
      else out.storeCashOut += amt;
    } else if (BANK_PAYMENT_METHODS.has(r.paidVia)) {
      out.bankOut += amt;
      if (isBusiness) out.businessBankOut += amt;
      else out.storeBankOut += amt;
    } else {
      out.otherOut += amt;
      if (isBusiness) out.businessOtherOut += amt;
      else out.storeOtherOut += amt;
    }
  }

  return out;
}

export function payrollSyncBadge(status: string | null): { text: string; className: string } {
  const norm = (status ?? 'Pending').trim();
  const key = norm.toLowerCase();
  if (key === 'synced' || key === 'linked' || key === 'settled') {
    return { text: norm, className: `exp-sync-pill is-${key}` };
  }
  if (key === 'failed') {
    return { text: 'Sync Failed', className: 'exp-sync-pill is-failed' };
  }
  return { text: 'Pending Sync', className: 'exp-sync-pill is-pending' };
}

export function closingDisplayStatus(summary: ClosingSummaryDto | null): 'Open' | 'Locked' {
  return summary?.locked ? 'Locked' : 'Open';
}

export function formatClosingAuditDetails(audit: ClosingAuditDto): string {
  return audit.reason ? `${audit.details} (Reason: ${audit.reason})` : audit.details;
}

export function upsertMasterById<T extends { id: string }>(items: T[], next: T): T[] {
  if (!next || !next.id) return items;
  let replaced = false;
  const updated = items.map(item => {
    if (item.id === next.id) {
      replaced = true;
      return next;
    }
    return item;
  });
  return replaced ? updated : [...updated, next];
}

export interface PayRuleLopConfig {
  monthDays?: number;
  weekDays?: number;
  hoursPerDay?: number;
}

export interface EmployeeLopInput {
  employeeId: string;
  month: string;
  records: AttendanceRecordDto[];
  matrix: MonthMatrixDto | null;
  leaves: LeaveRequestDto[];
  leaveTypes: LeaveTypeDto[];
  compensation: EmployeeCompensationProfileDto | null;
  payRules: PayRuleLopConfig | null;
}

export interface EmployeeLopSummary {
  month: string;
  absentDays: number;
  unpaidLeaveDays: number;
  lopDays: number;
  perDayRate: number | null;
  lopAmount: number | null;
  displayText: string;
  breakdownText: string;
}

function roundMoney2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeLopDate(raw?: string | number[] | null): string {
  if (Array.isArray(raw) && raw.length >= 3) {
    const [y, m, d] = raw;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const str = typeof raw === 'string' ? raw.trim() : '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(str);
  return match ? match[1] : str;
}

function enumerateMonthIsoDates(fromIso: string, toIso: string): string[] {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso) || fromIso > toIso) return [];
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const cur = new Date(Date.UTC(fy, fm - 1, fd));
  const end = Date.UTC(ty, tm - 1, td);
  const out: string[] = [];
  while (cur.getTime() <= end) {
    const y = cur.getUTCFullYear();
    const m = String(cur.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cur.getUTCDate()).padStart(2, '0');
    out.push(`${y}-${m}-${d}`);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

export function resolveEmployeePerDayRate(
  compensation: EmployeeCompensationProfileDto | null | undefined,
  payRules?: PayRuleLopConfig | null,
): number | null {
  const baseSalary = Number(compensation?.baseSalary ?? 0);
  if (!compensation || !Number.isFinite(baseSalary) || baseSalary <= 0) return null;

  const model = (compensation.salaryType ?? 'monthly').trim().toLowerCase();
  const monthDiv = Math.max(1, Number(payRules?.monthDays || compensation.workingDaysDivisor || 26));
  const weekDiv = Math.max(1, Number(compensation.weekWorkingDaysDivisor || payRules?.weekDays || 6));
  const hoursPerDay = Math.max(1, Number(payRules?.hoursPerDay || 8));

  if (model === 'monthly') return baseSalary / monthDiv;
  if (model === 'weekly') return baseSalary / weekDiv;
  if (model === 'daily') return baseSalary;
  if (model === 'hourly') return baseSalary * hoursPerDay;
  return null;
}

export function formatEmployeeLopDisplay(summary: {
  lopDays: number;
  lopAmount: number | null;
}): string {
  const dayLabel = `${summary.lopDays} ${summary.lopDays === 1 ? 'day' : 'days'}`;
  if (summary.lopAmount !== null) {
    return `${dayLabel} / ${formatInrMoney(summary.lopAmount)}`;
  }
  if (summary.lopDays === 0) {
    return `${dayLabel} / ${formatInrMoney(0)}`;
  }
  return `${dayLabel} / Rate N/A`;
}

export function computeEmployeeMonthlyLop(input: EmployeeLopInput): EmployeeLopSummary {
  const month = /^\d{4}-\d{2}$/.test(input.month) ? input.month : '';
  const empKey = input.employeeId.trim().toLowerCase();
  if (!empKey || !month) {
    return {
      month,
      absentDays: 0,
      unpaidLeaveDays: 0,
      lopDays: 0,
      perDayRate: null,
      lopAmount: 0,
      displayText: 'Select an employee',
      breakdownText: 'Select an employee to view LOP reference',
    };
  }

  const [yearNum, monthNum] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(lastDay).padStart(2, '0')}`;

  const leavePaidById = new Map<string, boolean>();
  for (const lt of input.leaveTypes) {
    leavePaidById.set(
      lt.id.trim().toLowerCase(),
      lt.isPaid ?? !lt.name.toLowerCase().includes('unpaid'),
    );
  }

  const paidLeaveDates = new Set<string>();
  const unpaidLeaveDates = new Set<string>();
  for (const lv of input.leaves) {
    if (lv.employeeId.trim().toLowerCase() !== empKey) continue;
    const statusNorm = (lv.status ?? 'Approved').trim().toLowerCase();
    if (statusNorm !== 'approved') continue;
    const fromIso = normalizeLopDate(lv.fromDate);
    const toIso = normalizeLopDate(lv.toDate || lv.fromDate);
    if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) continue;
    const start = fromIso < monthStart ? monthStart : fromIso;
    const end = toIso > monthEnd ? monthEnd : toIso;
    const isPaid = leavePaidById.get(lv.leaveTypeId.trim().toLowerCase()) ?? false;
    for (const d of enumerateMonthIsoDates(start, end)) {
      if (isPaid) paidLeaveDates.add(d);
      else unpaidLeaveDates.add(d);
    }
  }

  const dayStatusByDate = new Map<string, string>();
  if (input.matrix?.employeeStatuses) {
    for (const [rawEmpId, statusMap] of Object.entries(input.matrix.employeeStatuses)) {
      if (rawEmpId.trim().toLowerCase() !== empKey || !statusMap) continue;
      for (const [rawDate, status] of Object.entries(statusMap)) {
        const d = normalizeLopDate(rawDate);
        if (d.startsWith(`${month}-`) && status) {
          dayStatusByDate.set(d, status);
        }
      }
    }
  }
  for (const rec of input.records) {
    if (rec.employeeId.trim().toLowerCase() !== empKey) continue;
    const d = normalizeLopDate(rec.workDate);
    if (d.startsWith(`${month}-`) && rec.status) {
      dayStatusByDate.set(d, rec.status);
    }
  }

  let unpaidLeaveDays = 0;
  for (const d of unpaidLeaveDates) {
    if (!paidLeaveDates.has(d)) {
      unpaidLeaveDays += 1;
    }
  }

  let absentDays = 0;
  for (const [d, rawStatus] of dayStatusByDate.entries()) {
    if (paidLeaveDates.has(d) || unpaidLeaveDates.has(d)) continue;
    const norm = rawStatus.trim().toLowerCase();
    if (norm === 'absent' || norm === 'a') {
      absentDays += 1;
    } else if (norm === 'unpaid leave' || norm === 'unpaid_leave' || norm === 'lop') {
      unpaidLeaveDays += 1;
    }
  }

  const lopDays = roundMoney2(absentDays + unpaidLeaveDays);
  const perDayRaw = resolveEmployeePerDayRate(input.compensation, input.payRules);
  const perDayRate = perDayRaw !== null ? roundMoney2(perDayRaw) : null;
  const lopAmount = perDayRaw !== null ? roundMoney2(lopDays * perDayRaw) : null;
  const displayText = formatEmployeeLopDisplay({ lopDays, lopAmount });
  const rateNote = perDayRate !== null ? ` · Rate ${formatInrMoney(perDayRate)}/day` : ' · Salary rate not set';
  const breakdownText = `${month}: Absent ${absentDays}, Unpaid Leave ${unpaidLeaveDays}${rateNote}`;

  return {
    month,
    absentDays,
    unpaidLeaveDays,
    lopDays,
    perDayRate,
    lopAmount,
    displayText,
    breakdownText,
  };
}
