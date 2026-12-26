import { apiClient, apiRequestBlob, getApiAccessToken, getApiBaseUrl } from './api/apiClient.ts';
import { apiArray, apiObject } from './api/apiResponse.ts';
import type { PagedResponse } from '../types/api.types.ts';

export type ExpenseScopeDto = 'Business' | 'Store';
export type ExpenseRequestStatusDto = 'Draft' | 'Submitted';

export interface ExpenseDto {
  id: string;
  expenseDate: string;
  scope: ExpenseScopeDto | string;
  branchId: string | null;
  categoryId: string;
  subcategoryId: string | null;
  employeeId: string | null;
  paidVia: string;
  paymentAccount: string | null;
  amount: number;
  comments: string;
  status: string;
  locked: boolean;
  payrollPending: boolean;
  payrollSyncStatus: string | null;
  version: number;
}

export interface ExpenseRequest {
  expenseDate: string;
  scope: ExpenseScopeDto;
  branchId: string | null;
  categoryId: string;
  subcategoryId: string | null;
  employeeId: string | null;
  paidVia: string;
  paymentAccount: string | null;
  amount: number;
  comments: string;
  status: ExpenseRequestStatusDto;
  version?: number | null;
}

export interface ExpenseCategoryDto {
  id: string;
  code: string | null;
  name: string;
  active: boolean;
  advance: boolean;
}

export interface ExpenseCategoryRequest {
  code?: string | null;
  name: string;
  active?: boolean;
  advance?: boolean;
}

export interface ExpenseSubcategoryDto {
  id: string;
  categoryId: string;
  code: string | null;
  name: string;
  active: boolean;
  capital: boolean;
  employeeId: string | null;
}

export interface ExpenseSubcategoryRequest {
  categoryId: string;
  code?: string | null;
  name: string;
  active?: boolean;
  capital?: boolean;
  employeeId?: string | null;
}

export interface AdvanceEmployeeDto {
  id: string;
  code: string | null;
  name: string;
  branchId: string | null;
  status: string | null;
}

export interface ExpenseAttachmentDto {
  id: string;
  expenseId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  createdBy: string;
}

export interface ExpensePayrollSyncDto {
  expenseId: string;
  payPeriodId: string | null;
  syncStatus: string;
  linkedAmount: number | null;
  error: string | null;
  syncedAt: string;
}

export interface ClosingSummaryDto {
  date: string;
  branchId: string | null;
  closingId: string | null;
  locked: boolean;
  lockedBy: string | null;
  lockedAt: string | null;
  count: number;
  total: number;
  cashOut: number;
  bankOut: number;
  otherOut: number;
  collection: number;
  netCashMovement: number;
}

export interface DailyClosingDto {
  id: string;
  branchId: string | null;
  closingDate: string;
  locked: boolean;
  lockedBy: string | null;
  lockedAt: string | null;
  unlockedBy: string | null;
  unlockedAt: string | null;
  lockReason: string | null;
  correctionReason: string | null;
}

export interface ClosingRequest {
  branchId?: string | null;
  date: string;
  reason?: string | null;
}

export interface ClosingAuditDto {
  id: string;
  closingId: string;
  action: string;
  details: string;
  reason: string | null;
  createdAt: string;
  createdBy: string;
}

export interface ExpensePeriodDto {
  id: string;
  branchId: string | null;
  periodFrom: string;
  periodTo: string;
  finalized: boolean;
  reopenedAt: string | null;
  reopenedBy: string | null;
  reason: string | null;
}

export interface ExpensePeriodRequest {
  branchId?: string | null;
  periodFrom: string;
  periodTo: string;
}

export interface ReportBreakdownItem {
  id: string | null;
  label: string;
  amount: number;
  count: number;
}

export interface ExpenseDashboardDto {
  date: string;
  branchId: string | null;
  totalExpenses: number;
  operatingExpenses: number;
  cashOut: number;
  bankOut: number;
  otherOut: number;
  byCategory: ReportBreakdownItem[];
  byBranch: ReportBreakdownItem[];
}

export interface ExpenseReportSummaryDto {
  from: string | null;
  to: string | null;
  branchId: string | null;
  totalAmount: number;
  byCategory: ReportBreakdownItem[];
  byPaymentMethod: ReportBreakdownItem[];
  byBranch: ReportBreakdownItem[];
}

export interface ExpenseActivityDto {
  id: string;
  kind: string;
  text: string;
  branchId: string | null;
  logDate: string | null;
  expenseId: string | null;
  reason: string | null;
  createdAt: string;
  createdBy: string;
}

export interface ExpenseListParams {
  from?: string;
  to?: string;
  branchId?: string | null;
  scope?: string;
  categoryId?: string;
  subcategoryId?: string;
  paidVia?: string;
  status?: string;
  q?: string;
}

export interface ExpenseReportParams {
  from?: string;
  to?: string;
  branchId?: string | null;
}

export interface ExpenseActivityParams {
  kind?: string;
  branchId?: string | null;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  size?: number;
}

function toQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function listExpenses(params: ExpenseListParams = {}): Promise<ExpenseDto[]> {
  const qs = toQuery({ ...params });
  return apiArray<ExpenseDto>(await apiClient.get(`/expenses/expenses${qs}`, { cache: 'no-store' }));
}

export async function getExpense(id: string): Promise<ExpenseDto> {
  return apiObject<ExpenseDto>(await apiClient.get(`/expenses/expenses/${encodeURIComponent(id)}`, { cache: 'no-store' }));
}

export async function getPaymentMethods(): Promise<string[]> {
  return apiArray<string>(await apiClient.get('/expenses/expenses/payment-methods', { cache: 'no-store' }));
}

export async function createExpense(body: ExpenseRequest): Promise<ExpenseDto> {
  return apiObject<ExpenseDto>(await apiClient.post('/expenses/expenses', body));
}

export async function updateExpense(id: string, body: ExpenseRequest): Promise<ExpenseDto> {
  return apiObject<ExpenseDto>(await apiClient.put(`/expenses/expenses/${encodeURIComponent(id)}`, body));
}

export async function deleteExpense(id: string, reason?: string): Promise<void> {
  const qs = toQuery({ reason: reason?.trim() });
  await apiClient.delete(`/expenses/expenses/${encodeURIComponent(id)}${qs}`);
}

export async function exportExpensesCsv(params: ExpenseListParams = {}): Promise<Blob> {
  const qs = toQuery({ ...params });
  return apiRequestBlob(`/expenses/expenses/export${qs}`);
}

export async function listAdvanceEmployees(branchId?: string | null): Promise<AdvanceEmployeeDto[]> {
  const qs = toQuery({ branchId });
  return apiArray<AdvanceEmployeeDto>(await apiClient.get(`/expenses/expenses/advance-employees${qs}`, { cache: 'no-store' }));
}

export async function listExpenseAttachments(): Promise<ExpenseAttachmentDto[]> {
  return apiArray<ExpenseAttachmentDto>(await apiClient.get('/expenses/expenses/attachments', { cache: 'no-store' }));
}

export async function getExpenseAttachmentMetadata(expenseId: string): Promise<ExpenseAttachmentDto> {
  return apiObject<ExpenseAttachmentDto>(
    await apiClient.get(`/expenses/expenses/${encodeURIComponent(expenseId)}/attachment/metadata`, { cache: 'no-store' }),
  );
}

export async function uploadExpenseAttachment(
  expenseId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<ExpenseAttachmentDto> {
  const form = new FormData();
  form.append('file', file);
  const path = `/expenses/expenses/${encodeURIComponent(expenseId)}/attachment`;

  if (onProgress && typeof XMLHttpRequest !== 'undefined') {
    onProgress(0);
    const baseUrl = getApiBaseUrl();
    const targetUrl = /^https?:\/\//i.test(path) ? path : `${baseUrl}${path}`;

    const attemptXhr = (): Promise<{ status: number; rawText: string }> =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', targetUrl, true);
        xhr.withCredentials = true;
        const token = getApiAccessToken();
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        xhr.upload.onprogress = ev => {
          if (ev.lengthComputable && ev.total > 0) {
            onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          resolve({ status: xhr.status, rawText: xhr.responseText || '' });
        };
        xhr.onerror = () => {
          reject(new TypeError('Failed to fetch'));
        };
        xhr.send(form);
      });

    const result = await attemptXhr();
    if (result.status === 401) {
      const retryForm = new FormData();
      retryForm.append('file', file);
      const retried = apiObject<ExpenseAttachmentDto>(await apiClient.post(path, retryForm));
      onProgress(100);
      return retried;
    }

    let parsed: unknown = null;
    if (result.rawText) {
      try {
        parsed = JSON.parse(result.rawText);
      } catch {
        parsed = result.rawText;
      }
    }

    if (result.status >= 200 && result.status < 300) {
      onProgress(100);
      return apiObject<ExpenseAttachmentDto>(parsed);
    }

    const problem =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as { detail?: string; message?: string; title?: string })
        : null;
    const message =
      (typeof problem?.detail === 'string' && problem.detail) ||
      (typeof problem?.message === 'string' && problem.message) ||
      (typeof problem?.title === 'string' && problem.title) ||
      `Attachment upload failed (${result.status})`;
    const err = new Error(message) as Error & { status?: number; data?: unknown };
    err.status = result.status;
    err.data = parsed;
    throw err;
  }

  const dto = apiObject<ExpenseAttachmentDto>(await apiClient.post(path, form));
  onProgress?.(100);
  return dto;
}

export async function downloadExpenseAttachment(expenseId: string): Promise<Blob> {
  return apiRequestBlob(`/expenses/expenses/${encodeURIComponent(expenseId)}/attachment`);
}

export async function deleteExpenseAttachment(expenseId: string): Promise<void> {
  await apiClient.delete(`/expenses/expenses/${encodeURIComponent(expenseId)}/attachment`);
}

export async function syncExpenseToPayroll(expenseId: string): Promise<ExpensePayrollSyncDto> {
  return apiObject<ExpensePayrollSyncDto>(
    await apiClient.post(`/expenses/expenses/${encodeURIComponent(expenseId)}/payroll-sync`, {}),
  );
}

export async function syncPeriodExpensesToPayroll(periodId?: string): Promise<ExpensePayrollSyncDto[]> {
  const qs = toQuery({ periodId });
  return apiArray<ExpensePayrollSyncDto>(await apiClient.post(`/expenses/expenses/payroll-sync${qs}`, {}));
}

export async function listCategories(active?: boolean): Promise<ExpenseCategoryDto[]> {
  const qs = toQuery({ active });
  return apiArray<ExpenseCategoryDto>(await apiClient.get(`/expenses/categories${qs}`, { cache: 'no-store' }));
}

export async function createCategory(body: ExpenseCategoryRequest): Promise<ExpenseCategoryDto> {
  return apiObject<ExpenseCategoryDto>(await apiClient.post('/expenses/categories', body));
}

export async function updateCategory(id: string, body: ExpenseCategoryRequest): Promise<ExpenseCategoryDto> {
  return apiObject<ExpenseCategoryDto>(await apiClient.put(`/expenses/categories/${encodeURIComponent(id)}`, body));
}

export async function deleteCategory(id: string): Promise<void> {
  await apiClient.delete(`/expenses/categories/${encodeURIComponent(id)}`);
}

export async function listSubcategories(params: { categoryId?: string; active?: boolean } = {}): Promise<ExpenseSubcategoryDto[]> {
  const qs = toQuery({ ...params });
  return apiArray<ExpenseSubcategoryDto>(await apiClient.get(`/expenses/subcategories${qs}`, { cache: 'no-store' }));
}

export async function createSubcategory(body: ExpenseSubcategoryRequest): Promise<ExpenseSubcategoryDto> {
  return apiObject<ExpenseSubcategoryDto>(await apiClient.post('/expenses/subcategories', body));
}

export async function updateSubcategory(id: string, body: ExpenseSubcategoryRequest): Promise<ExpenseSubcategoryDto> {
  return apiObject<ExpenseSubcategoryDto>(await apiClient.put(`/expenses/subcategories/${encodeURIComponent(id)}`, body));
}

export async function deleteSubcategory(id: string): Promise<void> {
  await apiClient.delete(`/expenses/subcategories/${encodeURIComponent(id)}`);
}

export async function getClosingSummary(params: { branchId?: string | null; date?: string } = {}): Promise<ClosingSummaryDto> {
  const qs = toQuery({ ...params });
  return apiObject<ClosingSummaryDto>(await apiClient.get(`/expenses/closings${qs}`, { cache: 'no-store' }));
}

export async function lockClosing(body: ClosingRequest): Promise<DailyClosingDto> {
  return apiObject<DailyClosingDto>(await apiClient.post('/expenses/closings/lock', body));
}

export async function unlockClosing(body: ClosingRequest): Promise<DailyClosingDto> {
  return apiObject<DailyClosingDto>(await apiClient.post('/expenses/closings/unlock', body));
}

export async function getClosingAudit(closingId: string): Promise<ClosingAuditDto[]> {
  return apiArray<ClosingAuditDto>(await apiClient.get(`/expenses/closings/${encodeURIComponent(closingId)}/audit`, { cache: 'no-store' }));
}

export async function listPeriods(branchId?: string | null): Promise<ExpensePeriodDto[]> {
  const qs = toQuery({ branchId });
  return apiArray<ExpensePeriodDto>(await apiClient.get(`/expenses/periods${qs}`, { cache: 'no-store' }));
}

export async function finalizePeriod(body: ExpensePeriodRequest): Promise<ExpensePeriodDto> {
  return apiObject<ExpensePeriodDto>(await apiClient.post('/expenses/periods/finalize', body));
}

export async function reopenPeriod(periodId: string, reason: string): Promise<ExpensePeriodDto> {
  return apiObject<ExpensePeriodDto>(
    await apiClient.post(`/expenses/periods/${encodeURIComponent(periodId)}/reopen`, { reason }),
  );
}

export async function getExpenseDashboard(params: { date?: string; branchId?: string | null } = {}): Promise<ExpenseDashboardDto> {
  const qs = toQuery({ ...params });
  return apiObject<ExpenseDashboardDto>(await apiClient.get(`/expenses/dashboard${qs}`, { cache: 'no-store' }));
}

export async function getExpenseReportSummary(params: ExpenseReportParams = {}): Promise<ExpenseReportSummaryDto> {
  const qs = toQuery({ ...params });
  return apiObject<ExpenseReportSummaryDto>(await apiClient.get(`/expenses/reports/summary${qs}`, { cache: 'no-store' }));
}

export async function exportExpenseReportCsv(params: ExpenseReportParams = {}): Promise<Blob> {
  const qs = toQuery({ ...params });
  return apiRequestBlob(`/expenses/reports/export${qs}`);
}

export async function listExpenseActivity(params: ExpenseActivityParams = {}): Promise<PagedResponse<ExpenseActivityDto>> {
  const qs = toQuery({ ...params });
  return apiObject<PagedResponse<ExpenseActivityDto>>(await apiClient.get(`/expenses/activity${qs}`, { cache: 'no-store' }));
}
