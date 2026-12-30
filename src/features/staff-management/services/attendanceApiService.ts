import { apiClient, apiRequestBlob } from '../../../services/api/apiClient.ts';
import { apiArray, apiObject } from '../../../services/api/apiResponse.ts';
import type {
  ActivityCategory,
  ActivityLog,
  AttendanceDb,
  AttendanceRecord,
  AttendanceSettings,
  BranchTransfer,
  CompOff,
  DayClosure,
  DecisionStatus,
  ExportFormat,
  HalfDayPart,
  Holiday,
  HolidayCategory,
  LeaveRecord,
  LeaveType,
  MonthLock,
  OvertimeRequest,
  Regularization,
  RegularizationType,
  Shift,
  ShiftChange,
} from '../attendance/attendance.types.ts';

export interface AttendanceRecordDto {
  id: string;
  employeeId: string;
  workDate: string;
  status?: string;
  halfDayPart?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  breakMin?: number | null;
  source?: string | null;
  remarks?: string | null;
  otStatus?: string | null;
  otDecisionReason?: string | null;
}

export interface AttendanceRecordUpsertRequest {
  status?: string;
  halfDayPart?: string;
  checkIn?: string;
  checkOut?: string;
  breakMin?: number;
  otMinutes?: number;
  otReason?: string;
  remarks?: string;
}

export interface BulkAttendanceRequest {
  date: string;
  employeeIds: string[];
  status: string;
  halfDayPart?: HalfDayPart;
  checkIn?: string;
  checkOut?: string;
  breakMin?: number;
  remarks?: string;
}

export interface AttendanceSettingDto {
  workHours?: number;
  graceMin?: number;
  fullDayHours?: number;
  halfDayHours?: number;
  otMultiplier?: number;
  minOtMin?: number;
  weeklyOff?: string;
  defaultExport?: string;
  printHeader?: string;
}

export interface MonthLockDto {
  month: string;
  locked: boolean;
  reason?: string;
}

export interface DayClosureDto {
  date: string;
  branchId?: string | null;
  closed: boolean;
  reason?: string | null;
}

export interface DayClosureRequest {
  branchId?: string;
  closed: boolean;
  reason?: string;
}

export interface HolidayDto {
  id: string;
  date: string;
  name: string;
  category?: string;
}

export interface HolidayRequest {
  date: string;
  name: string;
  category?: string;
}

export interface LeaveTypeDto {
  id: string;
  name: string;
  annualDays: number;
  isPaid: boolean;
  carryForwardDays?: number;
}

export interface LeaveTypeRequest {
  name: string;
  annualDays: number;
  isPaid: boolean;
  carryForwardDays?: number;
}

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate?: string;
  status?: string;
  reason?: string;
  decisionReason?: string;
}

export interface LeaveCreateRequest {
  employeeId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate?: string;
  status?: string;
  reason?: string;
}

export interface OvertimeRequestDto {
  id: string;
  employeeId: string;
  workDate: string;
  minutes: number;
  status?: string;
  reason?: string;
  decisionReason?: string;
}

export interface OvertimeCreateRequest {
  employeeId: string;
  workDate: string;
  minutes: number;
  reason?: string;
}

export interface RegularizationDto {
  id: string;
  employeeId: string;
  reqType?: string;
  workDate: string;
  requestedIn?: string;
  requestedOut?: string;
  statusOverride?: string;
  status?: string;
  reason?: string;
  decisionReason?: string;
}

export interface RegularizationCreateRequest {
  employeeId: string;
  reqType?: string;
  workDate: string;
  requestedIn?: string;
  requestedOut?: string;
  statusOverride?: string;
  reason?: string;
}

export interface CompOffDto {
  id: string;
  employeeId: string;
  workedDate: string;
  reason?: string;
  status?: string;
  usedDate?: string;
}

export interface CompOffRequest {
  employeeId: string;
  workedDate: string;
  reason?: string;
}

export interface CompOffUseRequest {
  usedDate: string;
}

export interface ShiftChangeDto {
  id: string;
  employeeId: string;
  fromShiftId?: string | null;
  toShiftId?: string | null;
  effectiveDate: string;
}

export interface ShiftChangeRequest {
  employeeId: string;
  toShiftId?: string;
  effectiveDate: string;
}

export interface BranchTransferDto {
  id: string;
  employeeId: string;
  fromBranchId?: string | null;
  toBranchId?: string | null;
  effectiveDate: string;
  reason?: string;
}

export interface BranchTransferRequest {
  employeeId: string;
  toBranchId: string;
  effectiveDate: string;
  reason?: string;
}

export interface DashboardSummaryDto {
  date: string;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  onLeaveCount: number;
  pendingApprovals: number;
  upcomingHolidays: string[];
}

export interface GroupSummaryDto {
  groupKey: string;
  groupName: string;
  present: number;
  absent: number;
  late: number;
  total: number;
}

export interface MonthMatrixDto {
  month: string;
  dates: string[];
  employeeStatuses: Record<string, Record<string, string>>;
}

export interface AttendanceActivityDto {
  id: string;
  actor?: string;
  actorName?: string | null;
  category?: string;
  summary?: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  createdAt?: string | null;
  timestamp?: string | null;
  created_at?: string | null;
  at?: string | null;
}

export interface DecisionRequest {
  status: string;
  reason?: string;
}

export interface WeeklyOffRequest {
  days: string[];
}

export interface PayrollSyncRequest {
  month?: string;
  payPeriodId?: string;
}

export interface PayrollSyncSummaryDto {
  month: string;
  employeesSynced: number;
  totalPresentDays: number;
  totalAbsentDays: number;
  totalOvertimeMinutes: number;
}

export interface ReportSendRequest {
  date?: string;
  branchId?: string;
}

export interface PunchSyncItem {
  employeeId: string;
  workDate?: string;
  checkIn?: string;
  checkOut?: string;
  source?: string;
}

export interface SharedShiftDto {
  id: string;
  name: string;
  code?: string;
  startTime?: string;
  endTime?: string;
  breakMinutes?: number;
  workingHours?: number;
  graceMinutes?: number;
  isActive?: boolean;
}

const hhmm = (v?: string | null): string => (typeof v === 'string' && v.length >= 5 ? v.slice(0, 5) : '');

const normalizeDecision = (status?: string | null): DecisionStatus => {
  const s = (status ?? '').trim().toLowerCase();
  if (s === 'approved') return 'Approved';
  if (s === 'rejected') return 'Rejected';
  return 'Pending';
};

const UUID_IN_TEXT_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export const normalizeIsoDate = (raw?: string | number[] | null): string => {
  if (Array.isArray(raw) && raw.length >= 3) {
    const [y, m, d] = raw;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const s = typeof raw === 'string' ? raw.trim() : '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return match ? match[1] : s;
};

export function resolveEmployeeNamesInText(
  text: string | null | undefined,
  empNameByUuid: ReadonlyMap<string, string>,
): string {
  if (!text) return '';
  return text.replace(UUID_IN_TEXT_RE, match => empNameByUuid.get(match.toLowerCase()) ?? match);
}

const normalizeStatusOverride = (status?: string | null): AttendanceRecord['statusOverride'] => {
  const s = (status ?? '').trim().toLowerCase();
  if (s === 'absent') return 'Absent';
  if (s === 'half-day' || s === 'half_day' || s === 'halfday') return 'Half-day';
  if (s === 'late') return 'Late';
  if (s === 'present' || s === 'worked on holiday') return 'Present';
  return undefined;
};

const normalizeHalfDayPart = (part?: string | null): HalfDayPart | undefined => {
  const s = (part ?? '').trim().toLowerCase();
  if (s === 'second-half' || s === 'second_half') return 'Second-half';
  if (s === 'first-half' || s === 'first_half') return 'First-half';
  return undefined;
};

const normalizeSource = (src?: string | null): AttendanceRecord['source'] => {
  const s = (src ?? '').trim().toLowerCase();
  if (s === 'biometric') return 'Biometric';
  if (s === 'mobile') return 'Mobile';
  return 'Manual';
};

const normalizeRegType = (reqType?: string | null): RegularizationType => {
  const s = (reqType ?? '').trim().toLowerCase();
  if (s.includes('in')) return 'Missed Check-in';
  if (s.includes('incorrect') || s.includes('status')) return 'Incorrect Attendance';
  return 'Missed Check-out';
};

const normalizeHolidayCategory = (cat?: string | null): HolidayCategory => {
  const s = (cat ?? '').trim().toLowerCase();
  if (s === 'regional') return 'Regional';
  if (s === 'optional') return 'Optional';
  return 'Public';
};

export const normalizeActivityCategory = (cat?: string | null): ActivityCategory => {
  const s = (cat ?? '').trim().toLowerCase();
  if (s.includes('leave')) return 'Leave';
  if (s.includes('overtime') || s.includes('row_ot')) return 'Overtime';
  if (s.includes('correction') || s.includes('regular')) return 'Correction';
  if (s.includes('manual')) return 'Manual Entry';
  if (s.includes('change') || s.includes('attendance') || s.includes('bulk')) return 'Attendance Change';
  return 'System';
};

const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatActivityTimestamp(raw?: string | null): string {
  if (!raw || !raw.trim()) return '-';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.trim();
  const parts = IST_DATE_TIME_FORMATTER.formatToParts(parsed);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find(p => p.type === type)?.value ?? '';
  const y = pick('year');
  const m = pick('month');
  const d = pick('day');
  const hh = pick('hour') === '24' ? '00' : pick('hour');
  const mm = pick('minute');
  if (!y || !m || !d || !hh || !mm) return '-';
  return `${d}-${m}-${y} ${hh}:${mm} IST`;
}

const DAY_INDEX_MAP: Record<string, number> = {
  '0': 0, sun: 0, sunday: 0,
  '1': 1, mon: 1, monday: 1,
  '2': 2, tue: 2, tuesday: 2,
  '3': 3, wed: 3, wednesday: 3,
  '4': 4, thu: 4, thursday: 4,
  '5': 5, fri: 5, friday: 5,
  '6': 6, sat: 6, saturday: 6,
};

export function parseWeeklyOffSetting(raw?: string): number[] {
  if (!raw || !raw.trim()) return [0];
  const parsed = raw
    .split(/[,;|/\s]+/)
    .map(t => DAY_INDEX_MAP[t.trim().toLowerCase()])
    .filter((n): n is number => Number.isInteger(n));
  return parsed.length > 0 ? Array.from(new Set(parsed)).sort((a, b) => a - b) : [0];
}

export function formatWeeklyOffSetting(days: number[]): string {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return Array.from(new Set(days))
    .filter(d => d >= 0 && d <= 6)
    .sort((a, b) => a - b)
    .map(d => labels[d])
    .join(',') || 'Sun';
}

export function mapShiftDtoToAttendanceShift(dto: SharedShiftDto): Shift {
  const start = hhmm(dto.startTime) || '09:00';
  const end = hhmm(dto.endTime) || '18:00';
  const [sh, sm] = start.split(':').map(Number);
  const startMins = (Number.isFinite(sh) ? sh : 9) * 60 + (Number.isFinite(sm) ? sm : 0);
  const breakMins = Number(dto.breakMinutes ?? 60);
  const breakStartMins = startMins + 240;
  const breakEndMins = breakStartMins + breakMins;
  const fmt = (m: number): string => {
    const safe = ((m % 1440) + 1440) % 1440;
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  };
  return {
    id: dto.id,
    name: dto.name,
    start,
    end,
    breakMin: breakMins,
    breakEnd: fmt(breakEndMins),
  };
}

export function mapRecordDtoToRecord(dto: AttendanceRecordDto): AttendanceRecord {
  return {
    id: dto.id,
    empId: dto.employeeId,
    date: normalizeIsoDate(dto.workDate),
    in: hhmm(dto.checkIn),
    out: hhmm(dto.checkOut),
    breakMin: Number(dto.breakMin ?? 0),
    source: normalizeSource(dto.source),
    statusOverride: normalizeStatusOverride(dto.status),
    halfDayPart: normalizeHalfDayPart(dto.halfDayPart),
    remarks: dto.remarks ?? undefined,
  };
}

export function mapSettingDtoToSettings(dto: AttendanceSettingDto): AttendanceSettings {
  const fmt = (dto.defaultExport ?? 'csv').toLowerCase();
  const defaultExport: ExportFormat = fmt === 'xlsx' || fmt === 'pdf' ? fmt : 'csv';
  return {
    workHours: Number(dto.workHours ?? 8),
    graceMin: Number(dto.graceMin ?? 10),
    fullDayHours: Number(dto.fullDayHours ?? 8),
    halfDayHours: Number(dto.halfDayHours ?? 4),
    otRate: Number(dto.otMultiplier ?? 1.5),
    minOtMin: Number(dto.minOtMin ?? 15),
    weeklyOff: parseWeeklyOffSetting(dto.weeklyOff),
    defaultExport,
    printHeader: dto.printHeader || 'Washdoor Attendance Register',
  };
}

export async function getAttendanceDashboard(date?: string): Promise<DashboardSummaryDto> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiObject<DashboardSummaryDto>(await apiClient.get(`/attendance/dashboard${query}`));
}

export async function listAttendanceRecords(params?: {
  date?: string;
  fromDate?: string;
  toDate?: string;
  month?: string;
  branchId?: string;
  search?: string;
}): Promise<AttendanceRecordDto[]> {
  const sp = new URLSearchParams();
  if (params?.date) sp.set('date', params.date);
  if (params?.fromDate) sp.set('fromDate', params.fromDate);
  if (params?.toDate) sp.set('toDate', params.toDate);
  if (params?.month) sp.set('month', params.month);
  if (params?.branchId) sp.set('branchId', params.branchId);
  if (params?.search) sp.set('search', params.search);
  const qs = sp.toString();
  return apiArray<AttendanceRecordDto>(await apiClient.get(`/attendance/records${qs ? `?${qs}` : ''}`));
}

export async function upsertAttendanceRecord(
  employeeId: string,
  date: string,
  body: AttendanceRecordUpsertRequest,
): Promise<AttendanceRecordDto> {
  return apiObject<AttendanceRecordDto>(
    await apiClient.put(`/attendance/records/${encodeURIComponent(employeeId)}/${encodeURIComponent(date)}`, body),
  );
}

export async function decideRecordOvertime(recordId: string, body: DecisionRequest): Promise<AttendanceRecordDto> {
  return apiObject<AttendanceRecordDto>(
    await apiClient.patch(`/attendance/records/${encodeURIComponent(recordId)}/overtime-decision`, body),
  );
}

export async function bulkMarkAttendance(body: BulkAttendanceRequest): Promise<number> {
  const res = await apiClient.put('/attendance/records/bulk', body);
  return Number(res ?? 0);
}

export async function getAttendanceMatrix(params?: { month?: string; branchId?: string; search?: string }): Promise<MonthMatrixDto> {
  const sp = new URLSearchParams();
  if (params?.month) sp.set('month', params.month);
  if (params?.branchId) sp.set('branchId', params.branchId);
  if (params?.search) sp.set('search', params.search);
  const qs = sp.toString();
  return apiObject<MonthMatrixDto>(await apiClient.get(`/attendance/records/matrix${qs ? `?${qs}` : ''}`));
}

export async function getAttendanceSettings(): Promise<AttendanceSettingDto> {
  return apiObject<AttendanceSettingDto>(await apiClient.get('/attendance/settings'));
}

export async function updateAttendanceSettings(body: AttendanceSettingDto): Promise<AttendanceSettingDto> {
  return apiObject<AttendanceSettingDto>(await apiClient.put('/attendance/settings', body));
}

export async function listOvertimeRequests(status?: string): Promise<OvertimeRequestDto[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiArray<OvertimeRequestDto>(await apiClient.get(`/attendance/overtime${qs}`));
}

export async function createOvertimeRequest(body: OvertimeCreateRequest): Promise<OvertimeRequestDto> {
  return apiObject<OvertimeRequestDto>(await apiClient.post('/attendance/overtime', body));
}

export async function decideOvertimeRequest(id: string, body: DecisionRequest): Promise<OvertimeRequestDto> {
  return apiObject<OvertimeRequestDto>(await apiClient.patch(`/attendance/overtime/${encodeURIComponent(id)}/decision`, body));
}

export async function listRegularizations(status?: string): Promise<RegularizationDto[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiArray<RegularizationDto>(await apiClient.get(`/attendance/regularizations${qs}`));
}

export async function createRegularization(body: RegularizationCreateRequest): Promise<RegularizationDto> {
  return apiObject<RegularizationDto>(await apiClient.post('/attendance/regularizations', body));
}

export async function decideRegularization(id: string, body: DecisionRequest): Promise<RegularizationDto> {
  return apiObject<RegularizationDto>(await apiClient.patch(`/attendance/regularizations/${encodeURIComponent(id)}/decision`, body));
}

export async function listLeaveTypes(): Promise<LeaveTypeDto[]> {
  return apiArray<LeaveTypeDto>(await apiClient.get('/attendance/leave-types'));
}

export async function createLeaveType(body: LeaveTypeRequest): Promise<LeaveTypeDto> {
  return apiObject<LeaveTypeDto>(await apiClient.post('/attendance/leave-types', body));
}

export async function updateLeaveType(id: string, body: LeaveTypeRequest): Promise<LeaveTypeDto> {
  return apiObject<LeaveTypeDto>(await apiClient.put(`/attendance/leave-types/${encodeURIComponent(id)}`, body));
}

export async function listLeaves(params?: { status?: string; employeeId?: string }): Promise<LeaveRequestDto[]> {
  const sp = new URLSearchParams();
  if (params?.status) sp.set('status', params.status);
  if (params?.employeeId) sp.set('employeeId', params.employeeId);
  const qs = sp.toString();
  return apiArray<LeaveRequestDto>(await apiClient.get(`/attendance/leaves${qs ? `?${qs}` : ''}`));
}

export async function createLeave(body: LeaveCreateRequest): Promise<LeaveRequestDto> {
  return apiObject<LeaveRequestDto>(await apiClient.post('/attendance/leaves', body));
}

export async function decideLeave(id: string, body: DecisionRequest): Promise<LeaveRequestDto> {
  return apiObject<LeaveRequestDto>(await apiClient.patch(`/attendance/leaves/${encodeURIComponent(id)}/decision`, body));
}

export async function listHolidays(): Promise<HolidayDto[]> {
  return apiArray<HolidayDto>(await apiClient.get('/attendance/holidays'));
}

export async function createHoliday(body: HolidayRequest): Promise<HolidayDto> {
  return apiObject<HolidayDto>(await apiClient.post('/attendance/holidays', body));
}

export async function updateHoliday(id: string, body: HolidayRequest): Promise<HolidayDto> {
  return apiObject<HolidayDto>(await apiClient.put(`/attendance/holidays/${encodeURIComponent(id)}`, body));
}

export async function deleteHoliday(id: string): Promise<void> {
  await apiClient.delete(`/attendance/holidays/${encodeURIComponent(id)}`);
}

export async function listWorkedHolidays(month?: string): Promise<AttendanceRecordDto[]> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiArray<AttendanceRecordDto>(await apiClient.get(`/attendance/holidays/worked${qs}`));
}

export async function listCompOffs(): Promise<CompOffDto[]> {
  return apiArray<CompOffDto>(await apiClient.get('/attendance/comp-offs'));
}

export async function createCompOff(body: CompOffRequest): Promise<CompOffDto> {
  return apiObject<CompOffDto>(await apiClient.post('/attendance/comp-offs', body));
}

export async function markCompOffUsed(id: string, body: CompOffUseRequest): Promise<CompOffDto> {
  return apiObject<CompOffDto>(await apiClient.patch(`/attendance/comp-offs/${encodeURIComponent(id)}/use`, body));
}

export async function deleteCompOff(id: string): Promise<void> {
  await apiClient.delete(`/attendance/comp-offs/${encodeURIComponent(id)}`);
}

export async function listShiftChanges(employeeId?: string): Promise<ShiftChangeDto[]> {
  const qs = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
  return apiArray<ShiftChangeDto>(await apiClient.get(`/attendance/shift-changes${qs}`));
}

export async function createShiftChange(body: ShiftChangeRequest): Promise<ShiftChangeDto> {
  return apiObject<ShiftChangeDto>(await apiClient.post('/attendance/shift-changes', body));
}

export async function listBranchTransfers(employeeId?: string): Promise<BranchTransferDto[]> {
  const qs = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
  return apiArray<BranchTransferDto>(await apiClient.get(`/attendance/branch-transfers${qs}`));
}

export async function createBranchTransfer(body: BranchTransferRequest): Promise<BranchTransferDto> {
  return apiObject<BranchTransferDto>(await apiClient.post('/attendance/branch-transfers', body));
}

export async function updateEmployeeWeeklyOff(employeeId: string, body: WeeklyOffRequest): Promise<string[]> {
  return apiArray<string>(await apiClient.put(`/attendance/employees/${encodeURIComponent(employeeId)}/weekly-off`, body));
}

export async function listMonthLocks(month?: string): Promise<MonthLockDto[]> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiArray<MonthLockDto>(await apiClient.get(`/attendance/month-locks${qs}`));
}

export async function saveMonthLock(body: MonthLockDto): Promise<MonthLockDto> {
  return apiObject<MonthLockDto>(await apiClient.post('/attendance/month-locks', body));
}

export async function updateMonthLock(month: string, body: MonthLockDto): Promise<MonthLockDto> {
  return apiObject<MonthLockDto>(await apiClient.put(`/attendance/month-locks/${encodeURIComponent(month)}`, body));
}

export async function listDayClosures(date?: string): Promise<DayClosureDto[]> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiArray<DayClosureDto>(await apiClient.get(`/attendance/day-closures${qs}`));
}

export async function updateDayClosure(date: string, body: DayClosureRequest): Promise<DayClosureDto> {
  return apiObject<DayClosureDto>(await apiClient.put(`/attendance/day-closures/${encodeURIComponent(date)}`, body));
}

export async function getBranchAttendanceSummary(date?: string): Promise<GroupSummaryDto[]> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiArray<GroupSummaryDto>(await apiClient.get(`/attendance/summary/branches${qs}`));
}

export async function getDepartmentAttendanceSummary(date?: string): Promise<GroupSummaryDto[]> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiArray<GroupSummaryDto>(await apiClient.get(`/attendance/summary/departments${qs}`));
}

export async function listAttendanceActivity(params?: { search?: string; page?: number }): Promise<AttendanceActivityDto[]> {
  const sp = new URLSearchParams();
  if (params?.search) sp.set('search', params.search);
  if (params?.page !== undefined) sp.set('page', String(params.page));
  const qs = sp.toString();
  return apiArray<AttendanceActivityDto>(await apiClient.get(`/attendance/activity${qs ? `?${qs}` : ''}`));
}

export async function exportAttendanceCsv(month?: string): Promise<Blob> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequestBlob(`/attendance/reports/export${qs}`);
}

export async function sendAttendanceReport(body: ReportSendRequest): Promise<string> {
  const res = await apiClient.post('/attendance/reports/send', body);
  return typeof res === 'string' ? res : JSON.stringify(res);
}

export async function listPunches(date?: string): Promise<AttendanceRecordDto[]> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiArray<AttendanceRecordDto>(await apiClient.get(`/attendance/punches${qs}`));
}

export async function syncPunches(items: PunchSyncItem[]): Promise<number> {
  const res = await apiClient.post('/attendance/punches/sync', items);
  return Number(res ?? 0);
}

export async function syncAttendanceToPayroll(body: PayrollSyncRequest): Promise<PayrollSyncSummaryDto> {
  return apiObject<PayrollSyncSummaryDto>(await apiClient.post('/attendance/payroll-sync', body));
}

export async function listSharedShifts(activeOnly = false): Promise<SharedShiftDto[]> {
  return apiArray<SharedShiftDto>(await apiClient.get(`/payroll/shifts?activeOnly=${activeOnly ? 'true' : 'false'}`));
}

export interface HydratedAttendanceResult {
  db: AttendanceDb;
}

export interface FetchAttendanceOptions {
  months?: string[];
}

function currentMonthIst(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find(p => p.type === 'year')?.value ?? String(new Date().getFullYear());
  const m = parts.find(p => p.type === 'month')?.value ?? String(new Date().getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Loads full Attendance module state from deployed Spring Boot APIs and authoritative
 * Staff Management master data (`/employees`, `/store-settings`, `/departments`, `/staff-designations`).
 * Hydrates both `/attendance/records` and monthly `/attendance/records/matrix` + missing marked dates
 * so previous-date cells and hover tooltips work consistently across revisions.
 */
export async function fetchAttendanceDbFromApi(options?: FetchAttendanceOptions): Promise<HydratedAttendanceResult> {
  const { loadAuthoritativeMasterData } = await import('./hrMasterDataService');

  const targetMonths = Array.from(
    new Set([
      currentMonthIst(),
      ...(options?.months ?? []).map(m => m.trim().slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)),
    ]),
  );

  const [
    shiftDtos,
    settingDto,
    baseRecordDtos,
    matrixDtos,
    leaveTypeDtos,
    leaveDtos,
    holidayDtos,
    overtimeDtos,
    regDtos,
    compOffDtos,
    shiftChangeDtos,
    transferDtos,
    monthLockDtos,
    dayClosureDtos,
    activityDtos,
  ] = await Promise.all([
    listSharedShifts(false),
    getAttendanceSettings(),
    listAttendanceRecords(),
    Promise.all(targetMonths.map(month => getAttendanceMatrix({ month }).catch(() => null))),
    listLeaveTypes(),
    listLeaves(),
    listHolidays(),
    listOvertimeRequests(),
    listRegularizations(),
    listCompOffs(),
    listShiftChanges(),
    listBranchTransfers(),
    listMonthLocks(),
    listDayClosures(),
    listAttendanceActivity({ page: 0 }),
  ]);

  const recordByEmpDate = new Map<string, AttendanceRecordDto>();
  baseRecordDtos.forEach(r => {
    const key = `${r.employeeId.trim().toLowerCase()}::${normalizeIsoDate(r.workDate)}`;
    recordByEmpDate.set(key, r);
  });

  const missingDates = new Set<string>();
  const matrixFallbackEntries: Array<{ employeeId: string; workDate: string; status: string }> = [];
  matrixDtos.forEach(matrix => {
    if (!matrix?.employeeStatuses) return;
    Object.entries(matrix.employeeStatuses).forEach(([empId, dayMap]) => {
      if (!dayMap) return;
      Object.entries(dayMap).forEach(([rawDate, st]) => {
        const workDate = normalizeIsoDate(rawDate);
        if (!workDate || !st) return;
        const key = `${empId.trim().toLowerCase()}::${workDate}`;
        if (!recordByEmpDate.has(key)) {
          missingDates.add(workDate);
          matrixFallbackEntries.push({ employeeId: empId, workDate, status: st });
        }
      });
    });
  });

  if (missingDates.size > 0) {
    const missingByDate = await Promise.all(
      Array.from(missingDates).map(d => listAttendanceRecords({ date: d }).catch(() => [])),
    );
    missingByDate.flat().forEach(r => {
      const key = `${r.employeeId.trim().toLowerCase()}::${normalizeIsoDate(r.workDate)}`;
      recordByEmpDate.set(key, r);
    });
  }

  const recordDtos = Array.from(recordByEmpDate.values());

  const shifts: Shift[] = shiftDtos.map(mapShiftDtoToAttendanceShift);
  const defaultShiftId = shifts[0]?.id ?? '';
  const master = await loadAuthoritativeMasterData(defaultShiftId);

  const canonicalEmpIdByLower = new Map<string, string>();
  const empNameByUuid = new Map<string, string>();
  master.attendanceEmployees.forEach(emp => {
    const lower = emp.id.trim().toLowerCase();
    canonicalEmpIdByLower.set(lower, emp.id);
    if (emp.name) empNameByUuid.set(lower, emp.name);
  });

  const records: AttendanceRecord[] = recordDtos.map(r => {
    const mapped = mapRecordDtoToRecord(r);
    const canonicalEmpId = canonicalEmpIdByLower.get(mapped.empId.trim().toLowerCase());
    return canonicalEmpId ? { ...mapped, empId: canonicalEmpId } : mapped;
  });

  matrixFallbackEntries.forEach(({ employeeId, workDate, status }) => {
    const key = `${employeeId.trim().toLowerCase()}::${workDate}`;
    if (recordByEmpDate.has(key)) return;
    const canonicalEmpId = canonicalEmpIdByLower.get(employeeId.trim().toLowerCase()) ?? employeeId;
    records.push({
      id: `matrix-${canonicalEmpId}-${workDate}`,
      empId: canonicalEmpId,
      date: workDate,
      in: '',
      out: '',
      breakMin: 0,
      source: 'Manual',
      statusOverride: normalizeStatusOverride(status),
    });
  });
  const otStatus: Record<string, DecisionStatus> = {};
  const otReasons: Record<string, string> = {};
  recordDtos.forEach(r => {
    if (r.otStatus) otStatus[r.id] = normalizeDecision(r.otStatus);
    if (r.otDecisionReason) otReasons[r.id] = r.otDecisionReason;
  });

  const leaveTypes: LeaveType[] = leaveTypeDtos.map(lt => ({
    id: lt.id,
    name: lt.name,
    days: Number(lt.annualDays ?? 0),
    isPaid: Boolean(lt.isPaid),
    carryForward: Number(lt.carryForwardDays ?? 0),
  }));

  const leaves: LeaveRecord[] = leaveDtos.map(lv => ({
    id: lv.id,
    empId: lv.employeeId,
    typeId: lv.leaveTypeId,
    from: lv.fromDate,
    to: lv.toDate || lv.fromDate,
    reason: lv.reason ?? '',
    status: normalizeDecision(lv.status),
    decisionReason: lv.decisionReason ?? undefined,
  }));

  const holidays: Holiday[] = holidayDtos.map(h => ({
    id: h.id,
    date: h.date,
    name: h.name,
    category: normalizeHolidayCategory(h.category),
  }));

  const otRequests: OvertimeRequest[] = overtimeDtos.map(o => ({
    id: o.id,
    empId: o.employeeId,
    date: o.workDate,
    minutes: Number(o.minutes ?? 0),
    reason: o.reason ?? '',
    status: normalizeDecision(o.status),
    decisionReason: o.decisionReason ?? undefined,
  }));

  const regs: Regularization[] = regDtos.map(rg => ({
    id: rg.id,
    empId: rg.employeeId,
    type: normalizeRegType(rg.reqType),
    date: rg.workDate,
    in: hhmm(rg.requestedIn),
    out: hhmm(rg.requestedOut),
    reason: rg.reason ?? '',
    status: normalizeDecision(rg.status),
    decisionReason: rg.decisionReason ?? undefined,
  }));

  const compOffs: CompOff[] = compOffDtos.map(c => ({
    id: c.id,
    empId: c.employeeId,
    workedDate: c.workedDate,
    reason: c.reason ?? '',
    status: (c.status ?? '').toLowerCase() === 'used' ? 'Used' : 'Available',
    usedDate: c.usedDate ?? undefined,
  }));

  const shiftChanges: ShiftChange[] = shiftChangeDtos.map(sc => ({
    id: sc.id,
    empId: sc.employeeId,
    fromShiftId: sc.fromShiftId ?? '',
    toShiftId: sc.toShiftId ?? '',
    effectiveDate: sc.effectiveDate,
    at: sc.effectiveDate,
  }));

  const branchTransfers: BranchTransfer[] = transferDtos.map(bt => ({
    id: bt.id,
    empId: bt.employeeId,
    fromBranchId: bt.fromBranchId ?? '',
    toBranchId: bt.toBranchId ?? '',
    effectiveDate: bt.effectiveDate,
    reason: bt.reason ?? '',
    at: bt.effectiveDate,
  }));

  const monthLocks: Record<string, MonthLock> = {};
  monthLockDtos.forEach(ml => {
    monthLocks[ml.month] = {
      locked: Boolean(ml.locked),
      reason: ml.reason ?? '',
      updatedAt: ml.month,
      updatedBy: 'Admin',
    };
  });

  const dayClosures: Record<string, DayClosure> = {};
  dayClosureDtos.forEach(dc => {
    const branchKey = dc.branchId || 'all';
    dayClosures[`${dc.date}__${branchKey}`] = {
      closed: Boolean(dc.closed),
      closedAt: dc.date,
      closedBy: 'Admin',
      branchId: dc.branchId ?? '',
      date: dc.date,
      reason: dc.reason ?? undefined,
    };
  });

  const rawWithOrder = activityDtos.map((a, idx) => {
    const rawTs = a.createdAt ?? a.timestamp ?? a.created_at ?? a.at ?? null;
    const ms = rawTs ? Date.parse(rawTs) : Number.NaN;
    const actorRaw = (a.actorName ?? a.actor ?? '').trim();
    const resolvedActor = actorRaw
      ? resolveEmployeeNamesInText(actorRaw, empNameByUuid)
      : '-';
    return {
      idx,
      ms,
      item: {
        id: a.id,
        at: formatActivityTimestamp(rawTs),
        actor: resolvedActor,
        category: normalizeActivityCategory(a.category),
        text: resolveEmployeeNamesInText(a.summary ?? '', empNameByUuid),
        oldValue: a.oldValue ? resolveEmployeeNamesInText(a.oldValue, empNameByUuid) : undefined,
        newValue: a.newValue ? resolveEmployeeNamesInText(a.newValue, empNameByUuid) : undefined,
        reason: a.reason ?? undefined,
      } satisfies ActivityLog,
    };
  });

  rawWithOrder.sort((x, y) => {
    const xValid = Number.isFinite(x.ms);
    const yValid = Number.isFinite(y.ms);
    if (xValid && yValid && x.ms !== y.ms) return y.ms - x.ms;
    if (xValid !== yValid) return xValid ? -1 : 1;
    return x.idx - y.idx;
  });

  const logs: ActivityLog[] = rawWithOrder.map(x => x.item);

  const db: AttendanceDb = {
    branches: master.attendanceBranches,
    shifts,
    employees: master.attendanceEmployees,
    records,
    leaveTypes,
    leaves,
    holidays,
    compOffs,
    regs,
    otRequests,
    shiftChanges,
    branchTransfers,
    otStatus,
    otReasons,
    monthLocks,
    dayClosures,
    templates: [],
    notificationLogs: [],
    settings: mapSettingDtoToSettings(settingDto),
    logs,
  };

  return { db };
}
