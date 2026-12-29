import type { CSSProperties, ReactNode } from 'react';

export type Id = string;
export type DecisionStatus = 'Pending' | 'Approved' | 'Rejected';
export type AttendanceKind = 'Present' | 'Late' | 'Absent' | 'Leave' | 'Half-day' | 'Week Off' | 'Holiday' | 'Worked on Holiday';
export type HalfDayPart = 'First-half' | 'Second-half';
export type RegularizationType = 'Missed Check-in' | 'Missed Check-out' | 'Incorrect Attendance';
export type HolidayCategory = 'Public' | 'Festival';
export type NotificationChannel = 'Email' | 'WhatsApp';
export type NotificationRecipient = 'Owner' | 'Admin' | 'Branch Manager' | 'Employee';
export type ActivityCategory = 'Attendance Change' | 'Manual Entry' | 'Correction' | 'Leave' | 'Overtime' | 'System';
export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface Branch {
  id: Id;
  name: string;
}

export interface Shift {
  id: Id;
  name: string;
  start: string;
  end: string;
  breakMin: number;
  breakStart: string;
  breakEnd: string;
  branchId?: Id;
}

export interface Employee {
  id: Id;
  code: string;
  name: string;
  dept: string;
  branchId: Id;
  shiftId: Id;
  rate: number;
  joinDate?: string;
  weeklyOff?: number[];
}

export interface AttendanceRecord {
  id: Id;
  empId: Id;
  date: string;
  in: string;
  out: string;
  breakMin: number;
  breakStart?: string;
  breakEnd?: string;
  source: 'Device' | 'Manual' | 'Biometric' | 'Mobile';
  statusOverride?: 'Present' | 'Late' | 'Absent' | 'Half-day';
  halfDayPart?: HalfDayPart;
  remarks?: string;
  reviewed?: boolean;
  supervisorApproved?: boolean;
  verified?: boolean;
}

export interface LeaveType {
  id: Id;
  name: string;
  days: number;
  isPaid: boolean;
  carryForward: number;
}

export interface LeaveRecord {
  id: Id;
  empId: Id;
  typeId: Id;
  from: string;
  to: string;
  reason: string;
  status: DecisionStatus;
  decisionReason?: string;
  decidedAt?: string;
}

export interface Holiday {
  id: Id;
  date: string;
  name: string;
  category: HolidayCategory;
}

export interface CompOff {
  id: Id;
  empId: Id;
  workedDate: string;
  reason: string;
  status: 'Available' | 'Used';
  usedDate?: string;
}

export interface Regularization {
  id: Id;
  empId: Id;
  type: RegularizationType;
  date: string;
  in: string;
  out: string;
  statusOverride?: 'Present' | 'Half-day';
  reason: string;
  status: DecisionStatus;
  decisionReason?: string;
  decidedAt?: string;
}

export interface OvertimeRequest {
  id: Id;
  empId: Id;
  date: string;
  minutes: number;
  reason: string;
  status: DecisionStatus;
  decisionReason?: string;
  decidedAt?: string;
}

export interface ShiftChange {
  id: Id;
  empId: Id;
  fromShiftId: Id;
  toShiftId: Id;
  effectiveDate: string;
  at: string;
}

export interface BranchTransfer {
  id: Id;
  empId: Id;
  fromBranchId: Id;
  toBranchId: Id;
  effectiveDate: string;
  reason: string;
  at: string;
}

export interface MonthLock {
  locked: boolean;
  reason: string;
  updatedAt: string;
  updatedBy: string;
}

export interface DayClosure {
  closed: boolean;
  closedAt: string;
  closedBy: string;
  branchId: string; // '' = all branches (legacy); closure is scoped to branch+date
  date: string;
  reason?: string;
}

export interface NotificationTemplate {
  id: Id;
  event: string;
  channel: NotificationChannel;
  recipient: NotificationRecipient;
  subject: string;
  body: string;
}

export interface NotificationLog {
  id: Id;
  at: string;
  event: string;
  channel: NotificationChannel;
  recipient: NotificationRecipient;
  target: string;
  message: string;
  status: 'Sent';
}

export interface ActivityLog {
  id: Id;
  at: string;
  actor: string;
  category: ActivityCategory;
  text: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
}

export interface AttendanceSettings {
  workHours: number;
  graceMin: number;
  fullDayHours: number;
  halfDayHours: number;
  otRate: number;
  minOtMin: number;
  weeklyOff: number[];
  defaultExport: ExportFormat;
  printHeader: string;
}

export interface AttendanceDb {
  employees: Employee[];
  branches: Branch[];
  shifts: Shift[];
  shiftChanges: ShiftChange[];
  branchTransfers: BranchTransfer[];
  leaveTypes: LeaveType[];
  leaves: LeaveRecord[];
  holidays: Holiday[];
  compOffs: CompOff[];
  records: AttendanceRecord[];
  regs: Regularization[];
  otRequests: OvertimeRequest[];
  otStatus: Record<Id, DecisionStatus>;
  otReasons: Record<Id, string>;
  monthLocks: Record<string, MonthLock>;
  dayClosures: Record<string, DayClosure>;
  payroll: Record<string, string>;
  templates: NotificationTemplate[];
  notificationLogs: NotificationLog[];
  settings: AttendanceSettings;
  logs: ActivityLog[];
}

export interface AuditMeta {
  category?: ActivityCategory;
  actor?: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
}

export type ActFn = (text: string, fn: (d: AttendanceDb) => AttendanceDb, meta?: AuditMeta) => void;

export interface ViewProps {
  db: AttendanceDb;
  act: ActFn;
  onNotify?: (msg: string) => void;
  reload?: (monthOrMonths?: string | string[]) => Promise<void>;
  mergeRecords?: (records: AttendanceRecord[]) => void;
}

export type TabKey =
  | 'dashboard'
  | 'notifications'
  | 'register'
  | 'daily'
  | 'tracking'
  | 'regularize'
  | 'overtime'
  | 'shifts'
  | 'leave'
  | 'holidays'
  | 'branches'
  | 'reports'
  | 'payroll'
  | 'activity'
  | 'settings';

export type IconName =
  | 'calendarCheck'
  | 'chevronsLeft'
  | 'chevronsRight'
  | 'dashboard'
  | 'notifications'
  | 'register'
  | 'daily'
  | 'tracking'
  | 'regularize'
  | 'overtime'
  | 'shifts'
  | 'leave'
  | 'holidays'
  | 'branches'
  | 'reports'
  | 'payroll'
  | 'activity'
  | 'settings'
  | 'check'
  | 'close'
  | 'plane'
  | 'listAlert'
  | 'chevLeft'
  | 'chevRight'
  | 'chevronDown'
  | 'chevronRight'
  | 'printer'
  | 'download'
  | 'upload'
  | 'send'
  | 'lock'
  | 'unlock'
  | 'edit'
  | 'pencil'
  | 'eye'
  | 'search'
  | 'reset';

export interface ComputedRecord {
  worked: number;
  late: number;
  early: number;
  ot: number;
  missingIn: boolean;
  missingOut: boolean;
  isHalfDay: boolean;
}

export interface DayStatusResult {
  label: AttendanceKind;
  rec?: AttendanceRecord;
  leave?: LeaveRecord;
  holiday?: Holiday;
}

export interface AlertItem {
  tone: 'bad' | 'warn' | 'info';
  kind: string;
  text: string;
}

export interface TblProps {
  head: string[];
  rows: ReactNode[][];
  rowClasses?: readonly string[];
  empty?: string;
  defaultPageSize?: number;
  visibleIndices?: readonly number[];
  className?: string;
  renderHead?: (label: string, colIdx: number) => ReactNode;
  colClassName?: (colIdx: number, label: string) => string | undefined;
  tableStyle?: CSSProperties & Record<`--${string}`, string>;
  renderExpandedRow?: (rowIndex: number) => ReactNode;
  resizable?: boolean;
  resizeKey?: string;
}
