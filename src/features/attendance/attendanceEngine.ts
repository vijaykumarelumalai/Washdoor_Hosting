import { useCallback, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type {
  ActivityCategory,
  ActivityLog,
  AlertItem,
  AttendanceDb,
  AttendanceRecord,
  AttendanceSettings,
  AuditMeta,
  ComputedRecord,
  DayStatusResult,
  DecisionStatus,
  Employee,
  ExportFormat,
  Id,
  LeaveType,
  NotificationTemplate,
  OvertimeRequest,
  Shift,
} from './attendance.types';

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const STORAGE_KEY = 'washdoor_attendance_v1';

export function loadAttendanceDbFromStorage(): AttendanceDb | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeDb(JSON.parse(raw) as Partial<AttendanceDb>);
  } catch {
    return null;
  }
}

export function saveAttendanceDbToStorage(db: AttendanceDb): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* ignore quota errors */
  }
}

export function shiftLabelOf(shift: Pick<Shift, 'name' | 'start' | 'end'>): string {
  return `${shift.name} (${shift.start}-${shift.end})`;
}

export function shiftIsReferenced(db: AttendanceDb, shiftId: string): boolean {
  return db.employees.some(e => e.shiftId === shiftId)
    || db.shiftChanges.some(sc => sc.fromShiftId === shiftId || sc.toShiftId === shiftId);
}

export const uid = (): string => Math.random().toString(36).slice(2, 9);
export const pad = (n: number): string => String(n).padStart(2, '0');
export const iso = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = (): string => iso(new Date());

export const mins = (t: string): number => {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

/** Shift span in minutes; supports overnight shifts where end <= start. */
export const shiftSpanMinutes = (start: string, end: string): number => {
  const s = mins(start);
  const e = mins(end);
  if (!start || !end) return 0;
  return e > s ? e - s : (24 * 60 - s) + e;
};

export const fmt = (m: number): string => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const hm = (m: number): string => `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
export const fmtDur = (m: number): string => (m >= 60 ? hm(m) : `${m} min`);
export const dateOf = (d: string): Date => new Date(`${d}T00:00:00`);

export const addDays = (d: string, n: number): string => {
  const x = dateOf(d);
  x.setDate(x.getDate() + n);
  return iso(x);
};

export const dow = (d: string): number => dateOf(d).getDay();

export const dayCount = (a: string, b: string): number =>
  Math.max(1, Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 86400000) + 1);

export const range = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from, i = 0; d <= to && i < 400; d = addDays(d, 1), i++) out.push(d);
  return out;
};

export const monthRange = (d: string): [string, string] => {
  const x = dateOf(d);
  return [iso(new Date(x.getFullYear(), x.getMonth(), 1)), iso(new Date(x.getFullYear(), x.getMonth() + 1, 0))];
};

export const money = (n: number): string => `Rs ${Math.round(n).toLocaleString('en-IN')}`;

export function defaultTemplates(): NotificationTemplate[] {
  return [
    {
      id: 'tpl-checkin',
      event: 'Check-in Reminder',
      channel: 'WhatsApp',
      recipient: 'Employee',
      subject: 'Check-in Reminder',
      body: 'Hi {employee}, please check in for your {shift} shift at {branch}.',
    },
    {
      id: 'tpl-checkout',
      event: 'Check-out Reminder',
      channel: 'WhatsApp',
      recipient: 'Employee',
      subject: 'Check-out Reminder',
      body: 'Hi {employee}, remember to check out before leaving {branch}.',
    },
    {
      id: 'tpl-late',
      event: 'Late Arrival Notification',
      channel: 'Email',
      recipient: 'Owner',
      subject: 'Daily Late Arrival Alert - {date}',
      body: 'Attendance alert for {date}: {lateCount} late arrival(s), {absentCount} absent, {onLeaveCount} on leave.',
    },
    {
      id: 'tpl-absent',
      event: 'Absence Notification',
      channel: 'WhatsApp',
      recipient: 'Branch Manager',
      subject: 'Absence Alert',
      body: 'Alert ({date}): {employee} is marked Absent at {branch}.',
    },
    {
      id: 'tpl-leave',
      event: 'Leave Approval Notification',
      channel: 'Email',
      recipient: 'Employee',
      subject: 'Leave Request Update',
      body: 'Hi {employee}, your leave request has been {decision}.',
    },
    {
      id: 'tpl-ot',
      event: 'Overtime Approval Notification',
      channel: 'Email',
      recipient: 'Employee',
      subject: 'Overtime Request Update',
      body: 'Hi {employee}, your overtime entry has been {decision}.',
    },
    {
      id: 'tpl-missing',
      event: 'Missing Attendance Reminder',
      channel: 'WhatsApp',
      recipient: 'Admin',
      subject: 'Missing Punch Alert',
      body: 'Pending punches on {date}: {missingCount} record(s) require check-in/check-out regularization.',
    },
  ];
}

export function defaultSettings(): AttendanceSettings {
  return {
    workHours: 8,
    graceMin: 10,
    fullDayHours: 7,
    halfDayHours: 4,
    otRate: 1.5,
    minOtMin: 15,
    weeklyOff: [0],
    defaultExport: 'csv',
    printHeader: 'Washdoor Attendance Register',
  };
}

export function seed(): AttendanceDb {
  const branches = [
    { id: 'b1', name: 'Main Branch' },
    { id: 'b2', name: 'City Centre' },
  ];
  const shifts: Shift[] = [
    { id: 's1', name: 'Morning', start: '09:00', end: '18:00', breakMin: 60, breakStart: '13:00', breakEnd: '14:00', branchId: 'b1' },
    { id: 's2', name: 'General', start: '10:00', end: '19:00', breakMin: 60, breakStart: '13:30', breakEnd: '14:30', branchId: 'b1' },
    { id: 's3', name: 'Evening', start: '14:00', end: '22:00', breakMin: 45, breakStart: '18:00', breakEnd: '18:45', branchId: 'b2' },
  ];
  const raw: [string, string, string, string, number][] = [
    ['Arun Kumar', 'Washing', 'b1', 's1', 700],
    ['Priya Devi', 'Ironing', 'b1', 's1', 650],
    ['Karthik R', 'Delivery', 'b1', 's2', 600],
    ['Meena S', 'Counter', 'b2', 's2', 680],
    ['Suresh B', 'Washing', 'b2', 's1', 700],
    ['Lakshmi N', 'Dry Clean', 'b2', 's3', 750],
    ['Vijay M', 'Delivery', 'b1', 's3', 600],
    ['Divya K', 'Counter', 'b1', 's2', 680],
  ];
  const employees: Employee[] = raw.map((r, i) => ({
    id: `e${i + 1}`,
    code: `EMP00${i + 1}`,
    name: r[0],
    dept: r[1],
    branchId: r[2],
    shiftId: r[3],
    rate: r[4],
  }));
  const today = todayStr();
  const records: AttendanceRecord[] = [];
  employees.forEach((e, idx) => {
    const sh = shifts.find(s => s.id === e.shiftId) as Shift;
    for (let i = 0; i < 7; i++) {
      const date = addDays(today, -i);
      if (dow(date) === 0 || (idx + i) % 7 === 3) continue;
      const inT = mins(sh.start) + ((idx * 7 + i * 5) % 28);
      const isHalfSample = i === 0 && idx === 3;
      const outT = isHalfSample
        ? inT + 270
        : mins(sh.end) + ((idx + i) % 4) * 20 - (i % 5 === 2 ? 45 : 0);
      records.push({
        id: uid(),
        empId: e.id,
        date,
        in: fmt(inT),
        out: i === 0 && idx % 4 === 1 ? '' : fmt(outT),
        breakMin: isHalfSample ? 0 : sh.breakMin,
        breakStart: sh.breakStart,
        breakEnd: sh.breakEnd,
        source: idx % 2 ? 'Device' : 'Manual',
        statusOverride: isHalfSample ? 'Half-day' : undefined,
        halfDayPart: isHalfSample ? 'First-half' : undefined,
        remarks: isHalfSample ? 'First-half shift approved' : '',
        reviewed: i > 0,
        supervisorApproved: i > 1,
        verified: i > 1,
      });
    }
  });
  const leaveTypes: LeaveType[] = [
    { id: 'l1', name: 'Casual Leave', days: 12, isPaid: true, carryForward: 4 },
    { id: 'l2', name: 'Sick Leave', days: 8, isPaid: true, carryForward: 2 },
    { id: 'l3', name: 'Paid Leave', days: 15, isPaid: true, carryForward: 6 },
    { id: 'l4', name: 'Unpaid Leave', days: 30, isPaid: false, carryForward: 0 },
  ];
  return {
    employees,
    branches,
    shifts,
    shiftChanges: [],
    branchTransfers: [],
    leaveTypes,
    leaves: [
      { id: uid(), empId: 'e5', typeId: 'l1', from: today, to: today, reason: 'Family function', status: 'Approved', decidedAt: today },
      { id: uid(), empId: 'e2', typeId: 'l2', from: addDays(today, 3), to: addDays(today, 4), reason: 'Fever', status: 'Pending' },
    ],
    holidays: [
      { id: uid(), date: addDays(today, 5), name: 'Pongal', category: 'Festival' },
      { id: uid(), date: addDays(today, 12), name: 'Public holiday', category: 'Public' },
    ],
    compOffs: [
      { id: uid(), empId: 'e1', workedDate: addDays(today, -7), reason: 'Sunday urgent stock wash', status: 'Available' },
    ],
    records,
    regs: [
      { id: uid(), empId: 'e3', type: 'Missed Check-out', date: addDays(today, -1), in: '10:05', out: '19:00', reason: 'Forgot to punch out', status: 'Pending' },
    ],
    otRequests: [
      { id: uid(), empId: 'e6', date: addDays(today, -1), minutes: 90, reason: 'Urgent dry clean batch', status: 'Pending' },
    ],
    otStatus: {},
    otReasons: {},
    monthLocks: {},
    dayClosures: {},
    payroll: {},
    templates: defaultTemplates(),
    notificationLogs: [],
    settings: defaultSettings(),
    logs: [
      { id: uid(), at: new Date().toLocaleString(), actor: 'System', category: 'System', text: 'Attendance module started with sample data' },
    ],
  };
}

function normalizeDb(raw: Partial<AttendanceDb>): AttendanceDb {
  const base = seed();
  const settings: AttendanceSettings = { ...defaultSettings(), ...(raw.settings ?? {}) };
  const leaveTypes: LeaveType[] = (raw.leaveTypes?.length ? raw.leaveTypes : base.leaveTypes).map(lt => ({
    ...lt,
    isPaid: lt.isPaid ?? !lt.name.toLowerCase().includes('unpaid'),
    carryForward: lt.carryForward ?? 0,
  }));
  const shifts: Shift[] = (raw.shifts?.length ? raw.shifts : base.shifts).map(s => ({
    ...s,
    breakStart: s.breakStart ?? '13:00',
    breakEnd: s.breakEnd ?? '14:00',
  }));
  const employees: Employee[] = (raw.employees?.length ? raw.employees : base.employees).map((e, i) => ({
    ...e,
    code: e.code ?? `EMP00${i + 1}`,
  }));
  const holidays = (raw.holidays ?? base.holidays).map(h => ({
    ...h,
    category: h.category ?? 'Public',
  }));
  const logs: ActivityLog[] = (raw.logs ?? base.logs).map(l => ({
    ...l,
    actor: l.actor ?? 'Admin',
    category: l.category ?? 'System',
  }));
  return {
    ...base,
    ...raw,
    employees,
    shifts,
    leaveTypes,
    holidays,
    settings,
    logs,
    shiftChanges: raw.shiftChanges ?? [],
    branchTransfers: raw.branchTransfers ?? [],
    compOffs: raw.compOffs ?? base.compOffs,
    otRequests: raw.otRequests ?? base.otRequests,
    otReasons: raw.otReasons ?? {},
    monthLocks: raw.monthLocks ?? {},
    dayClosures: (raw as Partial<AttendanceDb>).dayClosures ?? {},
    templates: raw.templates?.length ? raw.templates : base.templates,
    notificationLogs: raw.notificationLogs ?? [],
    regs: (raw.regs ?? base.regs).map(r => ({ ...r, type: r.type ?? 'Missed Check-out' })),
  };
}

export function createEmptyAttendanceDb(): AttendanceDb {
  return {
    branches: [],
    shifts: [],
    employees: [],
    records: [],
    leaveTypes: [],
    leaves: [],
    holidays: [],
    compOffs: [],
    regs: [],
    otRequests: [],
    shiftChanges: [],
    branchTransfers: [],
    otStatus: {},
    otReasons: {},
    monthLocks: {},
    dayClosures: {},
    payroll: {},
    templates: [],
    notificationLogs: [],
    settings: {
      workHours: 8,
      graceMin: 10,
      fullDayHours: 8,
      halfDayHours: 4,
      otRate: 1.5,
      minOtMin: 15,
      weeklyOff: [0],
      defaultExport: 'csv',
      printHeader: 'Washdoor Attendance Register',
    },
    logs: [],
  };
}

export function extractAttendanceError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const apiErr = err as { userMessage?: string; message?: string };
    if (apiErr.userMessage) return apiErr.userMessage;
    if (apiErr.message) return apiErr.message;
  }
  return fallback;
}

const inFlightAttendanceActions = new Set<string>();

export async function persistAttendanceAction(
  run: () => Promise<void>,
  reload: (() => Promise<void>) | undefined,
  onNotify: ((msg: string) => void) | undefined,
  successMsg: string,
  fallbackErr: string,
  actionKey?: string,
): Promise<boolean> {
  if (actionKey && inFlightAttendanceActions.has(actionKey)) {
    return false;
  }
  if (actionKey) inFlightAttendanceActions.add(actionKey);
  try {
    await run();
    await reload?.();
    onNotify?.(successMsg);
    return true;
  } catch (err) {
    onNotify?.(extractAttendanceError(err, fallbackErr));
    return false;
  } finally {
    if (actionKey) inFlightAttendanceActions.delete(actionKey);
  }
}

const ATTENDANCE_CACHE_TTL_MS = 15_000;
let cachedAttDb: AttendanceDb | null = null;
let cachedAttKey = '';
let cachedAttAt = 0;
let inflightAttPromise: Promise<AttendanceDb> | null = null;
let inflightAttKey = '';

export function useAttendanceDb(): {
  db: AttendanceDb;
  act: (text: string, fn: (d: AttendanceDb) => AttendanceDb, meta?: AuditMeta) => void;
  toast: string;
  notify: (msg: string) => void;
  loading: boolean;
  error: string;
  reload: (monthOrMonths?: string | string[], force?: boolean) => Promise<void>;
  mergeRecords: (records: AttendanceRecord[]) => void;
} {
  const [toast, setToast] = useState('');
  const [db, setDb] = useState<AttendanceDb>(() => cachedAttDb ?? createEmptyAttendanceDb());
  const [loading, setLoading] = useState<boolean>(() => !cachedAttDb);
  const [error, setError] = useState<string>('');
  const activeMonthsRef = useRef<Set<string>>(
    new Set([todayStr().slice(0, 7), addDays(todayStr(), -6).slice(0, 7)]),
  );
  const reloadSeqRef = useRef<number>(0);

  const reload = useCallback(async (monthOrMonths?: string | string[], force = false): Promise<void> => {
    const incoming = Array.isArray(monthOrMonths)
      ? monthOrMonths
      : monthOrMonths
        ? [monthOrMonths]
        : [];
    incoming
      .map(m => m.trim().slice(0, 7))
      .filter(m => /^\d{4}-\d{2}$/.test(m))
      .forEach(m => activeMonthsRef.current.add(m));

    const monthsList = Array.from(activeMonthsRef.current).sort();
    const monthsKey = monthsList.join(',');

    if (!force && cachedAttDb && cachedAttKey === monthsKey && Date.now() - cachedAttAt < ATTENDANCE_CACHE_TTL_MS) {
      setDb(cachedAttDb);
      setLoading(false);
      setError('');
      return;
    }

    const seq = ++reloadSeqRef.current;
    if (!cachedAttDb || force) setLoading(true);
    setError('');
    try {
      if (!inflightAttPromise || inflightAttKey !== monthsKey || force) {
        inflightAttKey = monthsKey;
        inflightAttPromise = import('../../services/attendanceApiService.ts')
          .then(({ fetchAttendanceDbFromApi }) => fetchAttendanceDbFromApi({ months: monthsList }))
          .then(res => {
            cachedAttDb = res.db;
            cachedAttKey = monthsKey;
            cachedAttAt = Date.now();
            return res.db;
          })
          .finally(() => {
            if (inflightAttKey === monthsKey) {
              inflightAttPromise = null;
            }
          });
      }
      const nextDb = await inflightAttPromise;
      if (seq === reloadSeqRef.current) {
        setDb(nextDb);
      }
    } catch (err) {
      if (seq === reloadSeqRef.current) {
        setError(extractAttendanceError(err, 'Failed to load Attendance data from backend.'));
      }
    } finally {
      if (seq === reloadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Refetch when an employee is deleted elsewhere in the app
  useEffect(() => {
    const onStaffChanged = (): void => {
      cachedAttDb = null;
      cachedAttAt = 0;
      void reload(undefined, true);
    };
    window.addEventListener('washdoor:staff-changed', onStaffChanged);
    return () => window.removeEventListener('washdoor:staff-changed', onStaffChanged);
  }, [reload]);

  const mergeRecords = useCallback((incoming: AttendanceRecord[]): void => {
    if (!incoming.length) return;
    setDb(prev => {
      const nextMap = new Map<string, AttendanceRecord>();
      prev.records.forEach(r => {
        nextMap.set(`${r.empId.toLowerCase()}::${r.date}`, r);
      });
      incoming.forEach(r => {
        nextMap.set(`${r.empId.toLowerCase()}::${r.date}`, r);
      });
      return { ...prev, records: Array.from(nextMap.values()) };
    });
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const act = (text: string, fn: (d: AttendanceDb) => AttendanceDb, meta?: AuditMeta): void => {
    setToast(text);
    setDb(d => {
      const next = fn(d);
      const entry: ActivityLog = {
        id: uid(),
        at: new Date().toLocaleString(),
        actor: meta?.actor ?? 'Admin',
        category: meta?.category ?? 'System',
        text,
        oldValue: meta?.oldValue,
        newValue: meta?.newValue,
        reason: meta?.reason,
      };
      return { ...next, logs: [entry, ...next.logs].slice(0, 400) };
    });
  };

  return { db, act, toast, notify: setToast, loading, error, reload, mergeRecords };
}

const DEFAULT_SHIFT: Shift = {
  id: 'default',
  name: 'General Shift',
  start: '09:00',
  end: '18:00',
  breakMin: 60,
  breakStart: '13:00',
  breakEnd: '14:00',
};

export const shiftOf = (db: AttendanceDb, e?: Employee): Shift =>
  (e ? db.shifts.find(s => s.id === e.shiftId) : undefined) ?? db.shifts[0] ?? DEFAULT_SHIFT;

export const empOf = (db: AttendanceDb, id: Id): Employee | undefined =>
  db.employees.find(e => e.id === id);

export const nameOf = (db: AttendanceDb, id: Id): string =>
  empOf(db, id)?.name ?? '-';

export const branchName = (db: AttendanceDb, id: Id): string =>
  db.branches.find(b => b.id === id)?.name ?? '-';

export const isMonthLocked = (db: AttendanceDb, dateOrMonth: string): boolean =>
  Boolean(db.monthLocks[dateOrMonth.slice(0, 7)]?.locked);

export function dayClosureKey(date: string, branchId: string): string {
  return `${date}__${branchId || 'all'}`;
}

export function isDayClosed(db: AttendanceDb, date: string, branchId: string): boolean {
  const key = dayClosureKey(date, branchId);
  const direct = db.dayClosures?.[key];
  if (direct?.closed) return true;
  // Legacy/global closure (all branches)
  const all = db.dayClosures?.[dayClosureKey(date, '')];
  return Boolean(all?.closed);
}

export function getDayClosure(db: AttendanceDb, date: string, branchId: string): { closed: boolean; closedAt: string; closedBy: string } {
  const key = dayClosureKey(date, branchId);
  const direct = db.dayClosures?.[key];
  if (direct?.closed) return { closed: true, closedAt: direct.closedAt, closedBy: direct.closedBy };
  const all = db.dayClosures?.[dayClosureKey(date, '')];
  if (all?.closed) return { closed: true, closedAt: all.closedAt, closedBy: all.closedBy };
  return { closed: false, closedAt: '', closedBy: '' };
}

export type PerfStatus = 'below' | 'complete' | 'overtime' | 'none';

export interface PerfInfo {
  status: PerfStatus;
  label: string;
  requiredMin: number;
  workedMin: number;
  extraMin: number;
  shortMin: number;
}

/** Computes performance vs required shift duration (independent of attendance status). */
export function performanceFor(workedMin: number, requiredMin: number, hasPunch: boolean): PerfInfo {
  if (!hasPunch) return { status: 'none', label: '-', requiredMin, workedMin: 0, extraMin: 0, shortMin: 0 };
  const extraMin = Math.max(0, workedMin - requiredMin);
  const shortMin = Math.max(0, requiredMin - workedMin);
  if (extraMin > 0) return { status: 'overtime', label: `+${fmtDur(extraMin)} Overtime`, requiredMin, workedMin, extraMin, shortMin: 0 };
  if (shortMin > 0) return { status: 'below', label: `${fmtDur(shortMin)} remaining`, requiredMin, workedMin, extraMin: 0, shortMin };
  return { status: 'complete', label: 'Completed', requiredMin, workedMin, extraMin: 0, shortMin: 0 };
}

/** Required shift minutes for an employee (break-adjusted, supports overnight). */
export function requiredShiftMinutes(db: AttendanceDb, e: Employee): number {
  const sh = db.shifts.find(s => s.id === e.shiftId) ?? db.shifts[0];
  if (!sh) return Math.round((db.settings.workHours || 8) * 60);
  const span = Math.max(0, shiftSpanMinutes(sh.start, sh.end) - (sh.breakMin || 0));
  return span > 0 ? span : Math.round((db.settings.workHours || 8) * 60);
}

export function calc(r: AttendanceRecord, sh: Shift, s: AttendanceSettings): ComputedRecord {
  if (r.statusOverride === 'Absent') {
    return { worked: 0, late: 0, early: 0, ot: 0, missingIn: false, missingOut: false, isHalfDay: false };
  }
  const start = mins(sh.start);
  const end = mins(sh.end);
  const overnight = end <= start;
  const inMin = mins(r.in);
  const outMin = r.out ? mins(r.out) : 0;
  const outAdj = r.out && overnight && outMin <= inMin ? outMin + 24 * 60 : outMin;
  const endAdj = overnight ? end + 24 * 60 : end;
  const span = Math.max(0, shiftSpanMinutes(sh.start, sh.end));
  const midOffset = mins(sh.breakEnd) > start
    ? Math.min(span, mins(sh.breakEnd) - start)
    : Math.floor(span / 2);
  const shiftMid = start + midOffset;
  const isSecondHalf = r.statusOverride === 'Half-day' && (r.halfDayPart === 'Second-half' || (!r.halfDayPart && inMin >= shiftMid));
  const isFirstHalf = r.statusOverride === 'Half-day' && !isSecondHalf;
  const hasBoth = Boolean(r.in && r.out);
  const worked = hasBoth ? Math.max(0, outAdj - inMin - r.breakMin) : 0;
  const expectedStart = isSecondHalf ? shiftMid : start;
  const late = r.in ? Math.max(0, inMin - expectedStart - s.graceMin) : 0;
  const early = r.out && !isFirstHalf ? Math.max(0, endAdj - outAdj) : 0;
  const rawOt = r.out ? Math.max(0, outAdj - endAdj) : 0;
  const ot = rawOt >= s.minOtMin ? rawOt : 0;
  const isHalfDay =
    r.statusOverride === 'Half-day' ||
    (hasBoth && worked > 0 && worked >= s.halfDayHours * 60 && worked < s.fullDayHours * 60);

  return {
    worked,
    late,
    early,
    ot,
    missingIn: Boolean(r.out && !r.in),
    missingOut: Boolean(r.in && !r.out),
    isHalfDay,
  };
}

export function dayStatus(db: AttendanceDb, e: Employee, date: string): DayStatusResult {
  const rec = db.records.find(r => r.empId === e.id && r.date === date);
  const leave = db.leaves.find(
    l => l.empId === e.id && l.status === 'Approved' && date >= l.from && date <= l.to
  );
  if (leave) return { label: 'Leave', rec, leave };

  const holiday = db.holidays.find(h => h.date === date);
  if (holiday) {
    if (rec && rec.statusOverride !== 'Absent') {
      return { label: 'Worked on Holiday', rec, holiday };
    }
    return { label: 'Holiday', rec, holiday };
  }

  const offDays = e.weeklyOff ?? db.settings.weeklyOff;
  if (offDays.includes(dow(date)) && !rec) return { label: 'Week Off' };

  if (rec) {
    if (rec.statusOverride === 'Absent') return { label: 'Absent', rec };
    const c = calc(rec, shiftOf(db, e), db.settings);
    if (rec.statusOverride === 'Half-day') return { label: 'Half-day', rec };
    if (rec.statusOverride === 'Late') return { label: 'Late', rec };
    // Explicit Present override means the user marked Present/Late; keep that intent
    // even if late-arrival minutes reduce computed hours into the half-day range.
    if (rec.statusOverride === 'Present') return { label: c.late > 0 ? 'Late' : 'Present', rec };
    // No explicit override: auto-detect half-day from computed hours.
    if (c.isHalfDay) return { label: 'Half-day', rec };
    return { label: c.late > 0 ? 'Late' : 'Present', rec };
  }

  return { label: 'Absent' };
}

export type RegisterRowStatus = 'Present' | 'Late' | 'Absent' | 'Half-day' | 'Unmarked';

/**
 * Resolves the actual marked attendance status for the Daily Attendance Register row.
 * Unmarked rows (`!s.rec`) are returned as `'Unmarked'` rather than `'Absent'`.
 * Explicit statusOverride is honored first so quick-mark selection and row tint stay in sync.
 */
export function resolveRegisterRowStatus(s: DayStatusResult): RegisterRowStatus {
  if (!s.rec) return 'Unmarked';
  if (s.rec.statusOverride === 'Absent' || s.label === 'Absent') return 'Absent';
  if (s.rec.statusOverride === 'Half-day' || s.label === 'Half-day') return 'Half-day';
  if (s.rec.statusOverride === 'Late' || s.label === 'Late') return 'Late';
  if (s.label === 'Present' || s.label === 'Worked on Holiday') return 'Present';
  // Fallback for any other recorded-but-unclassified state: treat as Present-marked.
  return 'Present';
}

const REGISTER_STATUS_SORT_ORDER: Record<RegisterRowStatus, number> = {
  Unmarked: 0,
  Present: 1,
  'Half-day': 2,
  Late: 3,
  Absent: 4,
};

/**
 * Auto-sorts Daily Attendance Register rows: Attendance Not Marked first,
 * then Present, Half-day, Late, Absent, sorted alphabetically by name within each status.
 */
export function sortRegisterEntries<T extends { e: Employee; s: DayStatusResult }>(
  entries: readonly T[],
): T[] {
  return [...entries].sort((a, b) => {
    const rankA = REGISTER_STATUS_SORT_ORDER[resolveRegisterRowStatus(a.s)] ?? 99;
    const rankB = REGISTER_STATUS_SORT_ORDER[resolveRegisterRowStatus(b.s)] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    const byName = a.e.name.localeCompare(b.e.name, undefined, { sensitivity: 'base' });
    if (byName !== 0) return byName;
    return (a.e.code || '').localeCompare(b.e.code || '', undefined, { sensitivity: 'base' });
  });
}

export type MatrixStatusCode = 'Present' | 'Absent' | 'Half-day' | 'No Entry';

export interface MatrixCellStatus {
  symbol: 'X' | 'A' | '/' | '—';
  status: MatrixStatusCode;
  tone: 'present' | 'absent' | 'half' | 'empty';
  detail: DayStatusResult;
}

export interface MatrixDateHeaderParts {
  day: string;
  weekday: string;
}

export interface HoverCardRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface HoverCardPosition {
  top: number;
  left: number;
}

/** Computes viewport-clamped fixed coordinates for a matrix cell hover card (flips above if needed). */
export function computeHoverCardPosition(
  anchor: HoverCardRect,
  viewport: { width: number; height: number },
  cardSize: { width: number; height: number } = { width: 296, height: 276 },
  margin = 12,
  gap = 8
): HoverCardPosition {
  const effectiveW = Math.min(cardSize.width, Math.max(200, viewport.width - margin * 2));
  const preferredLeft = anchor.left + anchor.width / 2 - effectiveW / 2;
  const maxLeft = Math.max(margin, viewport.width - effectiveW - margin);
  const left = Math.max(margin, Math.min(preferredLeft, maxLeft));

  let top = anchor.bottom + gap;
  if (top + cardSize.height > viewport.height - margin && anchor.top - gap - cardSize.height >= margin) {
    top = anchor.top - cardSize.height - gap;
  } else {
    const maxTop = Math.max(margin, viewport.height - cardSize.height - margin);
    top = Math.max(margin, Math.min(top, maxTop));
  }
  return { top: Math.round(top), left: Math.round(left) };
}

/** Formats ISO YYYY-MM-DD as DD-MM-YYYY for display in calendar matrix headers and modals. */
export function formatDateDDMMYYYY(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}-${m}-${y}`;
}

/**
 * Validates that an attendance mark date is neither an advance/future date (after `today`)
 * nor before the employee's `joinDate`. Returns a validation error message or `null`.
 */
export function validateAttendanceMarkDate(
  emp: Pick<Employee, 'name' | 'joinDate'> | undefined,
  date: string,
  today: string = todayStr()
): string | null {
  const cleanDate = date.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return 'Select a valid attendance date.';
  }
  if (cleanDate > today) {
    return `Cannot mark attendance for advance/future date (${formatDateDDMMYYYY(cleanDate)}). Allowed only on or before ${formatDateDDMMYYYY(today)}.`;
  }
  const rawJoin = emp?.joinDate?.trim().slice(0, 10) ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawJoin) && cleanDate < rawJoin) {
    return `Cannot mark attendance before joining date (${formatDateDDMMYYYY(rawJoin)}).`;
  }
  return null;
}

/** Splits an ISO YYYY-MM-DD date into compact two-line matrix header parts (DD and short weekday). */
export function formatMatrixDateHeader(isoDate: string): MatrixDateHeaderParts {
  const [, , dayPart] = isoDate.split('-');
  return {
    day: dayPart ?? isoDate,
    weekday: DAYS[dow(isoDate)] ?? '',
  };
}

/** Resolves a matrix cell status symbol (X, A, /, —) and color tone for an employee on a date. */
export function getMatrixCellStatus(
  db: AttendanceDb,
  e: Employee,
  date: string,
  _today: string = todayStr()
): MatrixCellStatus {
  const detail = dayStatus(db, e, date);
  if (detail.rec) {
    if (detail.label === 'Absent') {
      return { symbol: 'A', status: 'Absent', tone: 'absent', detail };
    }
    if (detail.label === 'Half-day') {
      return { symbol: '/', status: 'Half-day', tone: 'half', detail };
    }
    return { symbol: 'X', status: 'Present', tone: 'present', detail };
  }
  // Never auto-convert an unmarked employee to Absent. Absence is shown only when
  // an explicit Absent record exists (handled above). Unmarked past/future dates remain No Entry.
  return { symbol: '—', status: 'No Entry', tone: 'empty', detail };
}

/** Resolves visible column indices, keeping empty utility and excluded (e.g. dynamic date) columns visible. */
export function computeVisibleIndices(
  head: readonly string[],
  visibleLabels: readonly string[],
  excludedLabels: readonly string[] = []
): number[] {
  const visibleSet = new Set(visibleLabels);
  const excludedSet = new Set(excludedLabels);
  return head
    .map((label, idx) => ({ label, idx }))
    .filter(({ label }) => label.trim() === '' || excludedSet.has(label) || visibleSet.has(label))
    .map(({ idx }) => idx);
}

export interface EmployeePeriodSummary {
  present: number;
  halfDays: number;
  late: number;
  absent: number;
  paidLeave: number;
  unpaidLeave: number;
  leave: number;
  holidayWorked: number;
  worked: number;
  ot: number;
  otApproved: number;
}

export function summary(db: AttendanceDb, e: Employee, from: string, to: string): EmployeePeriodSummary {
  const t = todayStr();
  const limit = to < t ? to : t;
  const s: EmployeePeriodSummary = {
    present: 0,
    halfDays: 0,
    late: 0,
    absent: 0,
    paidLeave: 0,
    unpaidLeave: 0,
    leave: 0,
    holidayWorked: 0,
    worked: 0,
    ot: 0,
    otApproved: 0,
  };
  for (const d of range(from, limit)) {
    const st = dayStatus(db, e, d);
    if (st.label === 'Present' || st.label === 'Late' || st.label === 'Worked on Holiday') s.present++;
    if (st.label === 'Worked on Holiday') s.holidayWorked++;
    if (st.label === 'Half-day') s.halfDays++;
    if (st.label === 'Late') s.late++;
    if (st.label === 'Absent') s.absent++;
    if (st.label === 'Leave') {
      s.leave++;
      const lt = db.leaveTypes.find(x => x.id === st.leave?.typeId);
      if (lt?.isPaid === false) s.unpaidLeave++;
      else s.paidLeave++;
    }
    const hasManualReq = db.otRequests.some(req => req.empId === e.id && req.date === d);
    if (st.rec) {
      const c = calc(st.rec, shiftOf(db, e), db.settings);
      s.worked += c.worked;
      if (!hasManualReq) {
        s.ot += c.ot;
        if (db.otStatus[st.rec.id] === 'Approved') s.otApproved += c.ot;
      }
    }
  }
  const approvedManualOt = dedupeOtRequests(db.otRequests)
    .filter(r => r.empId === e.id && r.status === 'Approved' && r.date >= from && r.date <= limit && r.minutes >= db.settings.minOtMin)
    .reduce((a, r) => a + r.minutes, 0);
  s.ot += approvedManualOt;
  s.otApproved += approvedManualOt;
  return s;
}

/** Formats minutes as HH:mm (e.g. 90 -> 01:30). */
export function formatMinutesToHHMM(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

/** Parses and validates an OT Hours string in HH:mm format against minimum-duration rules. */
export function parseOtHours(
  input: string,
  minOtMin = 0
): { valid: boolean; minutes: number; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, minutes: 0, error: 'Enter OT Hours in HH:mm format (e.g. 00:00).' };
  }
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(trimmed);
  if (!match) {
    return { valid: false, minutes: 0, error: 'OT Hours must use HH:mm format (minutes 00–59).' };
  }
  const hours = Number(match[1]);
  const minsPart = Number(match[2]);
  const total = hours * 60 + minsPart;
  if (total > 24 * 60) {
    return { valid: false, minutes: 0, error: 'OT Hours cannot exceed 24:00 in a single day.' };
  }
  if (total > 0 && minOtMin > 0 && total < minOtMin) {
    return {
      valid: false,
      minutes: total,
      error: `Minimum overtime duration is ${minOtMin} minutes (${formatMinutesToHHMM(minOtMin)}).`,
    };
  }
  return { valid: true, minutes: total };
}

/** Deduplicates overtime requests by employee and attendance date, keeping the latest entry. */
export function dedupeOtRequests(list: readonly OvertimeRequest[]): OvertimeRequest[] {
  const seen = new Set<string>();
  const out: OvertimeRequest[] = [];
  for (const item of list) {
    const key = `${item.empId}__${item.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/** Creates or updates a single overtime request for the given employee and attendance date. */
export function upsertOvertimeRequest(
  d: AttendanceDb,
  req: { empId: Id; date: string; minutes: number; reason: string; status?: DecisionStatus }
): AttendanceDb {
  const cleanReason = req.reason.trim();
  if (req.minutes <= 0 || !cleanReason) return d;
  const existing = d.otRequests.find(x => x.empId === req.empId && x.date === req.date);
  const unchanged = Boolean(existing && existing.minutes === req.minutes && existing.reason === cleanReason);
  const remaining = d.otRequests.filter(x => !(x.empId === req.empId && x.date === req.date));
  const resolvedStatus: DecisionStatus = req.status ?? (existing && unchanged ? existing.status : 'Pending');
  const nextDecisionReason =
    resolvedStatus === 'Pending'
      ? undefined
      : req.status && (!existing || req.status !== existing.status)
        ? (resolvedStatus === 'Approved' ? 'Approved' : 'Rejected from register')
        : (existing?.decisionReason ?? (resolvedStatus === 'Approved' ? 'Approved' : 'Rejected from register'));
  const nextDecidedAt =
    resolvedStatus === 'Pending'
      ? undefined
      : (existing?.status === resolvedStatus && existing?.decidedAt
        ? existing.decidedAt
        : new Date().toLocaleString());
  const nextItem: OvertimeRequest = existing
    ? {
      ...existing,
      minutes: req.minutes,
      reason: cleanReason,
      status: resolvedStatus,
      decisionReason: nextDecisionReason,
      decidedAt: nextDecidedAt,
    }
    : {
      id: uid(),
      empId: req.empId,
      date: req.date,
      minutes: req.minutes,
      reason: cleanReason,
      status: resolvedStatus,
      decisionReason: nextDecisionReason,
      decidedAt: nextDecidedAt,
    };
  return {
    ...d,
    otRequests: [nextItem, ...remaining],
  };
}

/** Removes any overtime request for the given employee and attendance date. */
export function removeOvertimeRequest(d: AttendanceDb, empId: Id, date: string): AttendanceDb {
  const filtered = d.otRequests.filter(x => !(x.empId === empId && x.date === date));
  if (filtered.length === d.otRequests.length) return d;
  return { ...d, otRequests: filtered };
}

export interface EmployeeDateOvertimeInfo {
  kind: 'req' | 'rec';
  id: string;
  minutes: number;
  billableMinutes: number;
  amount: number;
  status: DecisionStatus;
  details: string;
  requestReason: string;
  decisionNote: string;
}

/** Resolves synchronized overtime details, billable amount, and approval status for an employee date. */
export function resolveEmployeeDateOvertime(
  db: AttendanceDb,
  emp: Employee,
  date: string
): EmployeeDateOvertimeInfo | null {
  const manual = dedupeOtRequests(db.otRequests).find(r => r.empId === emp.id && r.date === date);
  const hourlyBase = db.settings.workHours > 0 ? emp.rate / db.settings.workHours : 0;
  if (manual) {
    const billableMinutes = manual.minutes >= db.settings.minOtMin ? manual.minutes : 0;
    const amount = (billableMinutes / 60) * hourlyBase * db.settings.otRate;
    return {
      kind: 'req',
      id: manual.id,
      minutes: manual.minutes,
      billableMinutes,
      amount,
      status: manual.status,
      details: `Request: ${manual.reason}`,
      requestReason: manual.reason,
      decisionNote: manual.decisionReason ?? '',
    };
  }
  const rec = db.records.find(r => r.empId === emp.id && r.date === date);
  if (!rec) return null;
  const sh = shiftOf(db, emp);
  const c = calc(rec, sh, db.settings);
  if (c.ot <= 0) return null;
  const amount = (c.ot / 60) * hourlyBase * db.settings.otRate;
  return {
    kind: 'rec',
    id: rec.id,
    minutes: c.ot,
    billableMinutes: c.ot,
    amount,
    status: db.otStatus[rec.id] ?? 'Pending',
    details: `Shift ended ${sh.end} (left ${rec.out})`,
    requestReason: '',
    decisionNote: db.otReasons[rec.id] ?? '',
  };
}

export const upsertRec = (d: AttendanceDb, r: Omit<AttendanceRecord, 'id'>): AttendanceDb => {
  const ex = d.records.find(x => x.empId === r.empId && x.date === r.date);
  return {
    ...d,
    records: ex
      ? d.records.map(x => (x === ex ? { ...x, ...r } : x))
      : [...d.records, { id: uid(), ...r }],
  };
};

export const setStatus = <T extends { id: Id; status: DecisionStatus; decisionReason?: string; decidedAt?: string }>(
  list: T[],
  id: Id,
  status: DecisionStatus,
  decisionReason?: string
): T[] =>
  list.map(x => (x.id === id ? { ...x, status, decisionReason, decidedAt: new Date().toLocaleString() } : x));

export function getNotes(db: AttendanceDb): AlertItem[] {
  const out: AlertItem[] = [];
  const today = todayStr();
  const nowM = mins(new Date().toTimeString().slice(0, 5));
  db.employees.forEach(e => {
    const st = dayStatus(db, e, today);
    if (st.label === 'Absent') out.push({ tone: 'bad', kind: 'Absence', text: `${e.name} is absent today` });
    if (st.label === 'Late' && st.rec) {
      out.push({ tone: 'warn', kind: 'Late arrival', text: `${e.name} arrived ${fmtDur(calc(st.rec, shiftOf(db, e), db.settings).late)} late today` });
    }
    if (st.label === 'Leave') {
      const ltName = db.leaveTypes.find(x => x.id === st.leave?.typeId)?.name ?? 'Leave';
      out.push({ tone: 'info', kind: 'Leave', text: `${e.name} is on leave today (${ltName})` });
    }
  });
  db.records.forEach(r => {
    const e = empOf(db, r.empId);
    if (!e) return;
    if (!r.in && r.out) out.push({ tone: 'warn', kind: 'Missing punch', text: `${e.name} has no check-in on ${r.date}` });
    if (r.in && !r.out && (r.date < today || (r.date === today && nowM > mins(shiftOf(db, e).end)))) {
      out.push({ tone: 'warn', kind: 'Missing punch', text: `${e.name} has no check-out on ${r.date}` });
    }
  });
  const pl = db.leaves.filter(l => l.status === 'Pending').length;
  const pr = db.regs.filter(r => r.status === 'Pending').length;
  const po =
    db.records.filter(r => !db.otStatus[r.id] && calc(r, shiftOf(db, empOf(db, r.empId) ?? (db.employees[0] as Employee)), db.settings).ot > 0).length +
    db.otRequests.filter(r => r.status === 'Pending').length;
  if (pl) out.push({ tone: 'info', kind: 'Leave', text: `${pl} leave request(s) waiting for approval` });
  if (pr) out.push({ tone: 'info', kind: 'Missing punch', text: `${pr} regularization request(s) waiting for approval` });
  if (po) out.push({ tone: 'info', kind: 'Approval', text: `${po} overtime item(s) waiting for approval` });
  return out;
}

function sanitizePdfText(value: unknown): string {
  return String(value ?? '')
    .replace(/[—–]/g, '-')
    .replace(/₹/g, 'Rs. ');
}

export function exportTabularData(
  format: ExportFormat,
  filenameBase: string,
  title: string,
  head: string[],
  rows: (string | number)[][]
): void {
  if (format === 'csv') {
    const csv = [head, ...rows]
      .map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenameBase}.csv`;
    a.style.display = 'none';
    document.body?.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  if (format === 'xlsx') {
    const safeRows = rows.map(r => r.map(c => c ?? ''));
    const ws = XLSX.utils.aoa_to_sheet([head, ...safeRows]);
    ws['!cols'] = head.map((h, idx) => {
      const maxLen = Math.max(
        String(h ?? '').length,
        ...safeRows.map(r => String(r[idx] ?? '').length)
      );
      return { wch: Math.min(44, Math.max(10, maxLen + 3)) };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
    XLSX.writeFile(wb, `${filenameBase}.xlsx`);
    return;
  }

  const doc = new jsPDF({ orientation: head.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const marginX = 36;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const tableW = pageW - marginX * 2;
  const colWeights = head.map((h, idx) => {
    const maxLen = Math.max(
      sanitizePdfText(h).length,
      ...rows.map(r => sanitizePdfText(r[idx]).length)
    );
    return Math.min(34, Math.max(8, maxLen + 2));
  });
  const totalWeight = colWeights.reduce((sum, w) => sum + w, 0) || 1;
  const colWidths = colWeights.map(w => (w / totalWeight) * tableW);

  const drawReportHeader = (): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(title), marginX, 38);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated: ${sanitizePdfText(new Date().toLocaleString())}  |  Records: ${rows.length}`,
      marginX,
      54
    );
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.75);
    doc.line(marginX, 62, pageW - marginX, 62);
    return 74;
  };

  const drawTableRow = (cols: (string | number)[], yPos: number, isHead: boolean, rowIdx: number): number => {
    doc.setFont('helvetica', isHead ? 'bold' : 'normal');
    doc.setFontSize(isHead ? 8.5 : 8);
    const lineHeight = 10.5;
    const cellLines = cols.map((c, idx) => {
      const cellW = Math.max(24, (colWidths[idx] ?? 40) - 8);
      return doc.splitTextToSize(sanitizePdfText(c), cellW) as string[];
    });
    const maxLines = Math.max(1, ...cellLines.map(lines => lines.length));
    const rowH = maxLines * lineHeight + 10;

    if (isHead) {
      doc.setFillColor(238, 244, 255);
      doc.rect(marginX, yPos, tableW, rowH, 'F');
    } else if (rowIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, yPos, tableW, rowH, 'F');
    }

    doc.setDrawColor(isHead ? 148 : 226, isHead ? 163 : 232, isHead ? 184 : 240);
    doc.setLineWidth(0.5);
    doc.rect(marginX, yPos, tableW, rowH, 'S');

    let x = marginX;
    doc.setTextColor(isHead ? 15 : 30, isHead ? 23 : 41, isHead ? 42 : 59);
    cellLines.forEach((lines, idx) => {
      const w = colWidths[idx] ?? 40;
      lines.forEach((line, lIdx) => {
        doc.text(line, x + 4, yPos + 12 + lIdx * lineHeight);
      });
      if (idx > 0) {
        doc.line(x, yPos, x, yPos + rowH);
      }
      x += w;
    });

    return yPos + rowH;
  };

  let y = drawReportHeader();
  y = drawTableRow(head, y, true, 0);

  rows.forEach((r, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const estLines = Math.max(
      1,
      ...r.map((c, colIdx) => (doc.splitTextToSize(sanitizePdfText(c), Math.max(24, (colWidths[colIdx] ?? 40) - 8)) as string[]).length)
    );
    const estH = estLines * 10.5 + 10;
    if (y + estH > pageH - 42) {
      doc.addPage();
      y = drawReportHeader();
      y = drawTableRow(head, y, true, 0);
    }
    y = drawTableRow(r, y, false, idx);
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 18, { align: 'right' });
  }

  doc.save(`${filenameBase}.pdf`);
}

export function printSheet(): void {
  window.print();
}

export function buildSummaryVariables(db: AttendanceDb): Record<string, string> {
  const today = todayStr();
  const st = db.employees.map(e => dayStatus(db, e, today));
  const lateCount = st.filter(x => x.label === 'Late').length;
  const absentCount = st.filter(x => x.label === 'Absent').length;
  const onLeaveCount = st.filter(x => x.label === 'Leave').length;
  const missingCount = db.records.filter(r => r.date <= today && (!r.in || !r.out)).length;
  return {
    date: today,
    branch: db.branches[0]?.name ?? 'Main Branch',
    employee: db.employees[0]?.name ?? 'Staff',
    shift: db.shifts[0]?.name ?? 'Morning',
    lateCount: String(lateCount),
    absentCount: String(absentCount),
    onLeaveCount: String(onLeaveCount),
    missingCount: String(missingCount),
    decision: 'Approved',
  };
}

export function renderTemplateText(tpl: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), v),
    tpl
  );
}

export function filterLogsByCategory(logs: ActivityLog[], cat: '' | ActivityCategory, q: string): ActivityLog[] {
  const needle = q.trim().toLowerCase();
  return logs.filter(l => {
    if (cat && l.category !== cat) return false;
    if (!needle) return true;
    return (
      l.text.toLowerCase().includes(needle) ||
      l.actor.toLowerCase().includes(needle) ||
      (l.reason ?? '').toLowerCase().includes(needle) ||
      (l.oldValue ?? '').toLowerCase().includes(needle) ||
      (l.newValue ?? '').toLowerCase().includes(needle)
    );
  });
}
