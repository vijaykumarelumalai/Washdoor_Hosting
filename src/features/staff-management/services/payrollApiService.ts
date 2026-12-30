import { apiClient, apiRequestBlob } from '../../../services/api/apiClient.ts';
import { apiArray, apiObject } from '../../../services/api/apiResponse.ts';
import type { EmployeeDto } from '../types/employee.types.ts';

export interface ShiftRequest {
  name: string;
  code?: string;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  workingHours?: number;
  graceMinutes?: number;
  isActive?: boolean;
}

export interface ShiftResponse {
  id: string;
  name: string;
  code?: string;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  workingHours?: number;
  graceMinutes?: number;
  isActive?: boolean;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PayRuleRequest {
  monthDays: number;
  weekDays: number;
  hoursPerDay: number;
  otMultiplier: number;
  pfPercent: number;
  esiPercent: number;
}

export interface PayRuleResponse extends PayRuleRequest {
  id: string;
}

export interface PayPeriodRequest {
  startDate: string;
  endDate: string;
}

export interface PayPeriodResponse {
  id: string;
  startDate: string;
  endDate: string;
  status: string;
  finalizedAt?: string | null;
  finalizedBy?: string | null;
  version?: number;
}

export interface ReopenPeriodRequest {
  reason: string;
}

export interface WorkRecordRequest {
  presentDays: number;
  absentDays: number;
  paidDays: number;
  hours: number;
  units: number;
  overrideReason?: string;
}

export interface AttendanceImportItem {
  employeeId: string;
  presentDays: number;
  absentDays: number;
  paidDays: number;
  hours: number;
  units: number;
}

export interface WorkRecordResponse {
  id: string;
  payPeriodId: string;
  employeeId: string;
  presentDays: number;
  absentDays: number;
  paidDays: number;
  hours: number;
  units: number;
  srcPresentDays: number;
  srcAbsentDays: number;
  srcPaidDays: number;
  srcHours: number;
  srcUnits: number;
  overrideReason?: string | null;
}

export interface PayAdjustmentRequest {
  otHours?: number;
  bonus?: number;
  allowance?: number | null;
  advance?: number;
  otherDeduction?: number;
}

export interface PayOverrideRequest {
  baseOverride?: number | null;
  statutoryOverride?: number | null;
  netOverride?: number | null;
}

export interface PayAdjustmentResponse {
  id: string;
  payPeriodId: string;
  employeeId: string;
  otHours: number;
  bonus: number;
  allowance: number | null;
  advance: number;
  otherDeduction: number;
  baseOverride: number | null;
  statutoryOverride: number | null;
  netOverride: number | null;
}

export interface PayslipResponse {
  id: string;
  payPeriodId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  branchName: string;
  departmentName: string;
  model: string;
  rate: number;
  presentDays: number;
  absentDays: number;
  paidDays: number;
  hours: number;
  units: number;
  otHours: number;
  basePay: number;
  otPay: number;
  allowance: number;
  bonus: number;
  grossPay: number;
  pfDeduction: number;
  esiDeduction: number;
  statutoryTotal: number;
  advance: number;
  otherDeduction: number;
  totalDeduction: number;
  netPay: number;
  status: string;
}

export interface SalaryPaymentRequest {
  amount: number;
  paymentDate: string;
  paymentMode: string;
  reference?: string;
  notes?: string;
}

export interface SalaryPaymentResponse {
  id: string;
  payslipId: string;
  payPeriodId: string;
  employeeId: string;
  amount: number;
  paymentDate: string;
  paymentMode: string;
  reference?: string | null;
  notes?: string | null;
  createdAt?: string;
  createdBy?: string;
}

export interface EmployeePaymentSummaryResponse {
  payslipId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  netPay: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: string;
}

export interface PayrollDashboardResponse {
  payPeriodId: string;
  periodStatus: string;
  employeeCount: number;
  grossPay: number;
  deductions: number;
  netPayable: number;
  paid: number;
  outstanding: number;
}

export interface BreakdownGroupTotal {
  key: string;
  employeeCount: number;
  grossPay: number;
  deductions: number;
  netPay: number;
}

export interface PayrollBreakdownResponse {
  payPeriodId: string;
  byBranch: BreakdownGroupTotal[];
  byModel: BreakdownGroupTotal[];
}

export interface PayrollSummaryResponse {
  payPeriodId: string;
  status: string;
  employeeCount: number;
  totalBasePay: number;
  totalOtPay: number;
  totalAllowance: number;
  totalBonus: number;
  totalGrossPay: number;
  totalStatutory: number;
  totalDeduction: number;
  totalNetPay: number;
  netPayByModel: Record<string, number>;
  countByStatus: Record<string, number>;
}

export interface MonthlyRegisterRow {
  payPeriodId: string;
  periodStartDate: string;
  periodEndDate: string;
  periodStatus: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  branchName: string;
  departmentName: string;
  model: string;
  paidDays: number;
  hours: number;
  units: number;
  otHours: number;
  basePay: number;
  otPay: number;
  allowance: number;
  bonus: number;
  grossPay: number;
  pfDeduction: number;
  esiDeduction: number;
  advance: number;
  otherDeduction: number;
  totalDeduction: number;
  netPay: number;
  paidAmount: number;
  outstandingAmount: number;
}

export interface PayrollActivityLogResponse {
  id: string;
  kind: string;
  text: string;
  payPeriodId?: string | null;
  employeeId?: string | null;
  createdAt?: string;
  createdBy?: string;
}

export interface ActivityCreateRequest {
  kind: string;
  text: string;
  periodId?: string;
  employeeId?: string;
}

export interface PayRuleDefaults {
  monthDays: number;
  weekWorkingDaysDivisor: number;
  otMultiplier: number;
  pfPercent: number;
  esiPercent: number;
}

let cachedPayRuleDefaults: Promise<PayRuleDefaults> | null = null;

export async function getPayRules(): Promise<PayRuleResponse> {
  return apiObject<PayRuleResponse>(await apiClient.get('/payroll/pay-rules'));
}

export function getPayRuleDefaults(): Promise<PayRuleDefaults> {
  if (!cachedPayRuleDefaults) {
    cachedPayRuleDefaults = getPayRules()
      .then(r => ({
        monthDays: r.monthDays,
        weekWorkingDaysDivisor: r.weekDays,
        otMultiplier: r.otMultiplier,
        pfPercent: r.pfPercent,
        esiPercent: r.esiPercent,
      }))
      .catch(err => {
        cachedPayRuleDefaults = null;
        throw err;
      });
  }
  return cachedPayRuleDefaults;
}

export async function updatePayRules(body: PayRuleRequest): Promise<PayRuleResponse> {
  const result = await apiObject<PayRuleResponse>(await apiClient.put('/payroll/pay-rules', body));
  cachedPayRuleDefaults = null;
  return result;
}

export async function listShifts(activeOnly = false): Promise<ShiftResponse[]> {
  return apiArray<ShiftResponse>(await apiClient.get(`/payroll/shifts?activeOnly=${activeOnly ? 'true' : 'false'}`));
}

export async function createShift(body: ShiftRequest): Promise<ShiftResponse> {
  return apiObject<ShiftResponse>(await apiClient.post('/payroll/shifts', body));
}

export async function updateShift(id: string, body: ShiftRequest): Promise<ShiftResponse> {
  return apiObject<ShiftResponse>(await apiClient.put(`/payroll/shifts/${encodeURIComponent(id)}`, body));
}

export async function deleteShift(id: string): Promise<void> {
  await apiClient.delete(`/payroll/shifts/${encodeURIComponent(id)}`);
}

export async function listPeriods(): Promise<PayPeriodResponse[]> {
  return apiArray<PayPeriodResponse>(await apiClient.get('/payroll/periods'));
}

export async function getPeriod(id: string): Promise<PayPeriodResponse> {
  return apiObject<PayPeriodResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(id)}`));
}

export async function createPeriod(body: PayPeriodRequest): Promise<PayPeriodResponse> {
  return apiObject<PayPeriodResponse>(await apiClient.post('/payroll/periods', body));
}

export async function deletePeriod(id: string): Promise<void> {
  await apiClient.delete(`/payroll/periods/${encodeURIComponent(id)}`);
}

export async function finalizePeriod(id: string): Promise<PayPeriodResponse> {
  return apiObject<PayPeriodResponse>(await apiClient.post(`/payroll/periods/${encodeURIComponent(id)}/finalize`, {}));
}

export async function reopenPeriod(id: string, reason: string): Promise<PayPeriodResponse> {
  const body: ReopenPeriodRequest = { reason };
  return apiObject<PayPeriodResponse>(await apiClient.post(`/payroll/periods/${encodeURIComponent(id)}/reopen`, body));
}

export async function getMissingWorkEmployees(id: string): Promise<EmployeeDto[]> {
  return apiArray<EmployeeDto>(await apiClient.get(`/payroll/periods/${encodeURIComponent(id)}/missing-work`));
}

export async function listWorkRecords(periodId: string): Promise<WorkRecordResponse[]> {
  return apiArray<WorkRecordResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/work-records`));
}

export async function upsertWorkRecord(
  periodId: string,
  employeeId: string,
  body: WorkRecordRequest,
): Promise<WorkRecordResponse> {
  return apiObject<WorkRecordResponse>(
    await apiClient.put(`/payroll/periods/${encodeURIComponent(periodId)}/work-records/${encodeURIComponent(employeeId)}`, body),
  );
}

export async function resetWorkRecord(periodId: string, employeeId: string): Promise<WorkRecordResponse> {
  return apiObject<WorkRecordResponse>(
    await apiClient.post(`/payroll/periods/${encodeURIComponent(periodId)}/work-records/${encodeURIComponent(employeeId)}/reset`, {}),
  );
}

export async function importAttendanceWorkRecords(
  periodId: string,
  items?: AttendanceImportItem[],
): Promise<WorkRecordResponse[]> {
  return apiArray<WorkRecordResponse>(
    await apiClient.post(
      `/payroll/periods/${encodeURIComponent(periodId)}/work-records/import-attendance`,
      items ?? [],
    ),
  );
}

export async function listAdjustments(periodId: string): Promise<PayAdjustmentResponse[]> {
  return apiArray<PayAdjustmentResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/adjustments`));
}

export async function upsertAdjustment(
  periodId: string,
  employeeId: string,
  body: PayAdjustmentRequest,
): Promise<PayAdjustmentResponse> {
  return apiObject<PayAdjustmentResponse>(
    await apiClient.put(`/payroll/periods/${encodeURIComponent(periodId)}/adjustments/${encodeURIComponent(employeeId)}`, body),
  );
}

export async function upsertAdjustmentOverrides(
  periodId: string,
  employeeId: string,
  body: PayOverrideRequest,
): Promise<PayAdjustmentResponse> {
  return apiObject<PayAdjustmentResponse>(
    await apiClient.put(
      `/payroll/periods/${encodeURIComponent(periodId)}/adjustments/${encodeURIComponent(employeeId)}/overrides`,
      body,
    ),
  );
}

export async function deleteAdjustmentOverrides(periodId: string, employeeId: string): Promise<PayAdjustmentResponse> {
  return apiObject<PayAdjustmentResponse>(
    await apiClient.delete(`/payroll/periods/${encodeURIComponent(periodId)}/adjustments/${encodeURIComponent(employeeId)}/overrides`),
  );
}

export async function calculatePeriod(periodId: string): Promise<PayslipResponse[]> {
  return apiArray<PayslipResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/calculate`));
}

export async function listPayslips(periodId: string): Promise<PayslipResponse[]> {
  return apiArray<PayslipResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/payslips`));
}

export async function getPayslip(periodId: string, employeeId: string): Promise<PayslipResponse> {
  return apiObject<PayslipResponse>(
    await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/payslips/${encodeURIComponent(employeeId)}`),
  );
}

export async function downloadPayslipPdfById(payslipId: string): Promise<Blob> {
  return apiRequestBlob(`/payroll/payslips/${encodeURIComponent(payslipId)}/pdf`);
}

export async function downloadPayslipPdfByEmployee(periodId: string, employeeId: string): Promise<Blob> {
  return apiRequestBlob(`/payroll/periods/${encodeURIComponent(periodId)}/payslips/${encodeURIComponent(employeeId)}/pdf`);
}

export async function getPeriodSummary(periodId: string): Promise<PayrollSummaryResponse> {
  return apiObject<PayrollSummaryResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/summary`));
}

export async function getPayrollDashboard(periodId: string): Promise<PayrollDashboardResponse> {
  return apiObject<PayrollDashboardResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/dashboard`));
}

export async function getPayrollBreakdown(periodId: string): Promise<PayrollBreakdownResponse> {
  return apiObject<PayrollBreakdownResponse>(await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/dashboard/breakdown`));
}

export async function getPaymentSummary(periodId: string): Promise<EmployeePaymentSummaryResponse[]> {
  return apiArray<EmployeePaymentSummaryResponse>(
    await apiClient.get(`/payroll/periods/${encodeURIComponent(periodId)}/payment-summary`),
  );
}

export async function listPayslipPayments(payslipId: string): Promise<SalaryPaymentResponse[]> {
  return apiArray<SalaryPaymentResponse>(
    await apiClient.get(`/payroll/payslips/${encodeURIComponent(payslipId)}/payments`),
  );
}

export async function createSalaryPayment(payslipId: string, body: SalaryPaymentRequest): Promise<SalaryPaymentResponse> {
  return apiObject<SalaryPaymentResponse>(
    await apiClient.post(`/payroll/payslips/${encodeURIComponent(payslipId)}/payments`, body),
  );
}

export async function deleteSalaryPayment(paymentId: string): Promise<void> {
  await apiClient.delete(`/payroll/payments/${encodeURIComponent(paymentId)}`);
}

export async function getMonthlyRegister(month?: string): Promise<MonthlyRegisterRow[]> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiArray<MonthlyRegisterRow>(await apiClient.get(`/payroll/reports/register${qs}`));
}

export async function exportMonthlyRegister(month?: string, format = 'csv'): Promise<Blob> {
  const sp = new URLSearchParams();
  if (month) sp.set('month', month);
  if (format) sp.set('format', format);
  const qs = sp.toString();
  return apiRequestBlob(`/payroll/reports/register/export${qs ? `?${qs}` : ''}`);
}

export async function listPayrollActivity(params?: {
  kind?: string;
  periodId?: string;
  employeeId?: string;
  search?: string;
}): Promise<PayrollActivityLogResponse[]> {
  const sp = new URLSearchParams();
  if (params?.kind) sp.set('kind', params.kind);
  if (params?.periodId) sp.set('periodId', params.periodId);
  if (params?.employeeId) sp.set('employeeId', params.employeeId);
  if (params?.search) sp.set('search', params.search);
  const qs = sp.toString();
  return apiArray<PayrollActivityLogResponse>(await apiClient.get(`/payroll/activity${qs ? `?${qs}` : ''}`));
}

export async function createPayrollActivity(body: ActivityCreateRequest): Promise<PayrollActivityLogResponse> {
  return apiObject<PayrollActivityLogResponse>(await apiClient.post('/payroll/activity', body));
}

export async function listPayrollActivityLogs(payPeriodId?: string): Promise<PayrollActivityLogResponse[]> {
  const qs = payPeriodId ? `?payPeriodId=${encodeURIComponent(payPeriodId)}` : '';
  return apiArray<PayrollActivityLogResponse>(await apiClient.get(`/payroll/activity-logs${qs}`));
}
