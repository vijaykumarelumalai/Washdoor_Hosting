import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication';
import type {
  AttendanceDb,
  DayStatusResult,
  DecisionStatus,
  Employee,
  HalfDayPart,
  LeaveRecord,
  ViewProps,
} from './attendance.types';
import {
  addDays,
  branchName,
  calc,
  dayStatus,
  empOf,
  exportTabularData,
  fmt,
  formatMinutesToHHMM,
  hm,
  isMonthLocked,
  mins,
  money,
  parseOtHours,
  removeOvertimeRequest,
  resolveEmployeeDateOvertime,
  resolveRegisterRowStatus,
  setStatus,
  shiftOf,
  todayStr,
  uid,
  upsertOvertimeRequest,
  upsertRec,
  type EmployeeDateOvertimeInfo,
  type RegisterRowStatus,
} from './attendanceEngine';
import { Approve, Badge, Card, EmpSelect, Fld, Icon, Tbl } from './attendanceUi';
import { useTableColumns } from './attendanceColumns';

type QuickKind = 'Present' | 'Late' | 'Absent' | 'Half-day' | 'Leave';
type MarkMethod = 'Manual' | 'Device';

interface RegisterFilters {
  branch: string;
  dept: string;
  date: string;
  status: string;
}

interface MarkForm {
  empId: string;
  date: string;
  status: QuickKind;
  in: string;
  out: string;
  breakMin: number;
  method: MarkMethod;
  remarks: string;
  otHours: string;
  otReason: string;
  otStatus: DecisionStatus;
}

const STATUS_OPTIONS: readonly string[] = [
  'Present',
  'Late',
  'Absent',
  'Half-day',
  'Unmarked',
  'Leave',
  'Week Off',
  'Holiday',
  'Worked on Holiday',
];

const initialFilters = (): RegisterFilters => ({
  branch: '',
  dept: '',
  date: todayStr(),
  status: '',
});

function markTimes(db: AttendanceDb, emp: Employee | undefined, status: QuickKind): Pick<MarkForm, 'in' | 'out' | 'breakMin'> {
  const sh = emp ? shiftOf(db, emp) : undefined;
  const start = sh?.start ?? '09:00';
  const end = sh?.end ?? '18:00';
  const breakMin = sh?.breakMin ?? 0;
  if (status === 'Absent') return { in: '', out: '', breakMin: 0 };
  if (status === 'Leave') return { in: start, out: end, breakMin };
  if (status === 'Half-day') return { in: start, out: fmt(mins(start) + db.settings.halfDayHours * 60), breakMin: 0 };
  if (status === 'Late') return { in: fmt(mins(start) + db.settings.graceMin + 15), out: end, breakMin };
  return { in: start, out: end, breakMin };
}

function otDefaultsFor(db: AttendanceDb, empId: string, date: string): Pick<MarkForm, 'otHours' | 'otReason' | 'otStatus'> {
  const emp = empId ? empOf(db, empId) : undefined;
  const existingOt = emp && date ? resolveEmployeeDateOvertime(db, emp, date) : null;
  if (existingOt?.kind === 'req') {
    return {
      otHours: formatMinutesToHHMM(existingOt.minutes),
      otReason: existingOt.requestReason,
      otStatus: existingOt.status,
    };
  }
  if (existingOt?.kind === 'rec') {
    return {
      otHours: '00:00',
      otReason: '',
      otStatus: existingOt.status,
    };
  }
  return {
    otHours: '00:00',
    otReason: '',
    otStatus: 'Pending',
  };
}

function blankMark(db: AttendanceDb, date: string, empId?: string): MarkForm {
  const emp = (empId ? empOf(db, empId) : undefined) ?? db.employees[0];
  const resolvedId = emp?.id ?? '';
  return {
    empId: resolvedId,
    date,
    status: 'Present',
    ...markTimes(db, emp, 'Present'),
    method: 'Manual',
    remarks: '',
    ...otDefaultsFor(db, resolvedId, date),
  };
}

function populateMarkForm(db: AttendanceDb, date: string, empId?: string): MarkForm {
  const emp = (empId ? empOf(db, empId) : undefined) ?? db.employees[0];
  if (!emp) return blankMark(db, date, empId);
  const st = dayStatus(db, emp, date);
  const rowStatus = resolveRegisterRowStatus(st);
  const resolvedStatus: QuickKind =
    rowStatus === 'Unmarked'
      ? (st.label === 'Leave' ? 'Leave' : 'Present')
      : rowStatus;
  const fallbackTimes = markTimes(db, emp, resolvedStatus);
  return {
    empId: emp.id,
    date,
    status: resolvedStatus,
    in: st.rec ? st.rec.in : fallbackTimes.in,
    out: st.rec ? st.rec.out : fallbackTimes.out,
    breakMin: st.rec ? st.rec.breakMin : fallbackTimes.breakMin,
    method: st.rec?.source ?? 'Manual',
    remarks: st.rec?.remarks ?? st.leave?.reason ?? '',
    ...otDefaultsFor(db, emp.id, date),
  };
}

function activeKindOf(s: DayStatusResult): QuickKind | '' {
  const rowStatus = resolveRegisterRowStatus(s);
  return rowStatus === 'Unmarked' ? '' : rowStatus;
}

function rowClassForStatus(status: RegisterRowStatus): string {
  if (status === 'Present') return 'att-row-present';
  if (status === 'Late') return 'att-row-late';
  if (status === 'Absent') return 'att-row-absent';
  if (status === 'Half-day') return 'att-row-halfday';
  return 'att-row-unmarked';
}

function quickCode(s: DayStatusResult): string {
  const status = resolveRegisterRowStatus(s);
  if (status === 'Present') return 'P';
  if (status === 'Late') return 'L';
  if (status === 'Absent') return 'A';
  if (status === 'Half-day') return 'HD';
  if (s.label === 'Leave') return 'LV';
  return '-';
}

function excludeLeaveDate(leaves: LeaveRecord[], empId: string, date: string): LeaveRecord[] {
  const next: LeaveRecord[] = [];
  for (const leave of leaves) {
    const overlaps = leave.empId === empId && leave.status === 'Approved' && date >= leave.from && date <= leave.to;
    if (!overlaps) {
      next.push(leave);
      continue;
    }
    if (leave.from === leave.to) continue;
    if (leave.from === date) {
      next.push({ ...leave, from: addDays(date, 1) });
      continue;
    }
    if (leave.to === date) {
      next.push({ ...leave, to: addDays(date, -1) });
      continue;
    }
    next.push({ ...leave, to: addDays(date, -1) });
    next.push({ ...leave, id: uid(), from: addDays(date, 1) });
  }
  return next;
}

export function DailyRegister({ db, act, onNotify }: ViewProps): ReactNode {
  const { user } = useAuth();
  const roles = (user?.roles ?? []).map(r => r.toLowerCase());
  const canEditAttendance = roles.length === 0 || roles.some(role => ['admin', 'owner', 'manager', 'supervisor'].includes(role));

  const [draft, setDraft] = useState<RegisterFilters>(initialFilters);
  const [applied, setApplied] = useState<RegisterFilters>(initialFilters);
  const [search, setSearch] = useState('');
  const [markOpen, setMarkOpen] = useState(false);
  const [markMode, setMarkMode] = useState<'create' | 'edit'>('create');
  const [markForm, setMarkForm] = useState<MarkForm>(() => blankMark(db, todayStr()));
  const [viewEmpId, setViewEmpId] = useState('');
  const [rejectTarget, setRejectTarget] = useState<{ empId: string; empName: string; ot: EmployeeDateOvertimeInfo } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const locked = isMonthLocked(db, applied.date);
  const monthKey = applied.date.slice(0, 7);
  const depts = [...new Set(db.employees.map(e => e.dept))].sort((a, b) => a.localeCompare(b));

  const needle = search.trim().toLowerCase();
  const rows = db.employees
    .filter(e => !applied.branch || e.branchId === applied.branch)
    .filter(e => !applied.dept || e.dept === applied.dept)
    .filter(e => !needle || e.name.toLowerCase().includes(needle) || (e.code || '').toLowerCase().includes(needle))
    .map(e => ({ e, s: dayStatus(db, e, applied.date) }))
    .filter(({ s }) => {
      if (!applied.status) return true;
      if (applied.status === 'Unmarked') return resolveRegisterRowStatus(s) === 'Unmarked';
      if (applied.status === 'Absent') return resolveRegisterRowStatus(s) === 'Absent';
      return s.label === applied.status;
    });

  const registerHead = [
    'Employee',
    'Branch',
    'Quick Attendance Marking',
    'Shift',
    'Check-in Time',
    'Check-out Time',
    'Working Hours',
    'Overtime Details',
    'Overtime Hours',
    'Overtime Amount',
    'Overtime Status',
    'Action',
  ];
  const registerCols = useTableColumns('daily-attendance-register', registerHead, {
    required: ['Employee'],
  });

  useEffect(() => {
    if (!markOpen && !viewEmpId && !rejectTarget) return undefined;
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        setMarkOpen(false);
        setViewEmpId('');
        setRejectTarget(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [markOpen, viewEmpId, rejectTarget]);

  useEffect(() => {
    if (!viewEmpId) return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const mainEl = document.querySelector<HTMLElement>('.main');
    const prevMainOverflow = mainEl?.style.overflowY ?? '';
    document.body.style.overflow = 'hidden';
    if (mainEl) mainEl.style.overflowY = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      if (mainEl) mainEl.style.overflowY = prevMainOverflow;
    };
  }, [viewEmpId]);

  const applyFilters = (): void => {
    if (!draft.date) {
      onNotify?.('Select an attendance date.');
      return;
    }
    setApplied(draft);
  };

  const resetFilters = (): void => {
    const next = initialFilters();
    setDraft(next);
    setApplied(next);
    setSearch('');
  };

  const applyLeave = (emp: Employee, date: string, remarks: string): void => {
    const already = db.leaves.some(l => l.empId === emp.id && l.status === 'Approved' && date >= l.from && date <= l.to);
    if (already) {
      onNotify?.(`${emp.name} already has an approved leave on ${date}.`);
      return;
    }
    const typeId = db.leaveTypes[0]?.id;
    if (!typeId) {
      onNotify?.('No leave type is configured. Add one in Leave Management first.');
      return;
    }
    act(
      `Leave marked: ${emp.name} (${date})`,
      d => {
        const cleaned = removeOvertimeRequest(d, emp.id, date);
        return {
          ...cleaned,
          leaves: [
            {
              id: uid(),
              empId: emp.id,
              typeId,
              from: date,
              to: date,
              reason: remarks.trim() || 'Marked from Daily Attendance Register',
              status: 'Approved',
              decidedAt: new Date().toLocaleString(),
            },
            ...cleaned.leaves,
          ],
        };
      },
      { category: 'Leave', actor: 'Admin', newValue: 'Approved' }
    );
  };

  const quickMark = (emp: Employee, date: string, kind: QuickKind): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to mark attendance.');
      return;
    }
    if (isMonthLocked(db, date)) {
      onNotify?.(`Month ${date.slice(0, 7)} is locked. Unlock it in Employee Attendance first.`);
      return;
    }
    if (kind === 'Leave') {
      applyLeave(emp, date, 'Quick marked LV from Daily Attendance Register');
      return;
    }

    const sh = shiftOf(db, emp);
    let inT = sh.start;
    let outT = sh.end;
    let breakMin = sh.breakMin;
    let statusOverride: 'Present' | 'Absent' | 'Half-day' = 'Present';
    let halfDayPart: HalfDayPart | undefined;

    if (kind === 'Late') {
      inT = fmt(mins(sh.start) + db.settings.graceMin + 15);
    } else if (kind === 'Absent') {
      inT = '';
      outT = '';
      breakMin = 0;
      statusOverride = 'Absent';
    } else if (kind === 'Half-day') {
      outT = fmt(mins(sh.start) + db.settings.halfDayHours * 60);
      breakMin = 0;
      statusOverride = 'Half-day';
      halfDayPart = 'First-half';
    }

    act(
      `Quick marked ${kind}: ${emp.name} (${date})`,
      d => {
        const leaves = excludeLeaveDate(d.leaves, emp.id, date);
        return upsertRec({ ...d, leaves }, {
          empId: emp.id,
          date,
          in: inT,
          out: outT,
          breakMin,
          source: 'Manual',
          statusOverride,
          halfDayPart,
          remarks: `Quick marked ${kind} from Daily Attendance Register`,
        });
      },
      { category: 'Manual Entry', actor: 'Admin', newValue: kind }
    );
  };

  const openMark = (empId?: string): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to mark attendance.');
      return;
    }
    if (!db.employees.length) {
      onNotify?.('No employees are available to mark.');
      return;
    }
    const baseId = empId ?? rows[0]?.e.id ?? db.employees[0]?.id;
    setMarkMode('create');
    setMarkForm(blankMark(db, applied.date, baseId));
    setMarkOpen(true);
  };

  const openEdit = (empId: string): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to edit attendance.');
      return;
    }
    if (isMonthLocked(db, applied.date)) {
      onNotify?.(`Month ${applied.date.slice(0, 7)} is locked. Unlock it in Employee Attendance first.`);
      return;
    }
    setMarkMode('edit');
    setMarkForm(populateMarkForm(db, applied.date, empId));
    setMarkOpen(true);
  };

  const changeMarkEmployee = (empId: string): void => {
    if (markMode === 'edit') {
      setMarkForm(prev => populateMarkForm(db, prev.date, empId));
      return;
    }
    const emp = empOf(db, empId);
    setMarkForm(prev => ({
      ...prev,
      empId,
      ...markTimes(db, emp, prev.status),
      ...otDefaultsFor(db, empId, prev.date),
    }));
  };

  const changeMarkDate = (date: string): void => {
    if (markMode === 'edit') {
      setMarkForm(prev => populateMarkForm(db, date, prev.empId));
      return;
    }
    setMarkForm(prev => ({
      ...prev,
      date,
      ...otDefaultsFor(db, prev.empId, date),
    }));
  };

  const changeMarkStatus = (status: QuickKind): void => {
    setMarkForm(prev => {
      const emp = empOf(db, prev.empId);
      const isNoWork = status === 'Absent' || status === 'Leave';
      return {
        ...prev,
        status,
        ...markTimes(db, emp, status),
        ...(isNoWork ? { otHours: '00:00', otReason: '', otStatus: 'Pending' as DecisionStatus } : {}),
      };
    });
  };

  const isOtDisabled = markForm.status === 'Absent' || markForm.status === 'Leave';
  const otValidation = isOtDisabled
    ? { valid: true, minutes: 0 }
    : parseOtHours(markForm.otHours, db.settings.minOtMin);
  const otRequiresReason = otValidation.valid && otValidation.minutes > 0;
  const otReasonMissing = otRequiresReason && !markForm.otReason.trim();
  const markOtError = !otValidation.valid
    ? (otValidation.error ?? 'Invalid OT Hours.')
    : otReasonMissing
      ? 'OT Reason is required when overtime is entered.'
      : '';

  const saveMark = (): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to mark attendance.');
      return;
    }
    const emp = empOf(db, markForm.empId);
    if (!emp) {
      onNotify?.('Select an employee.');
      return;
    }
    if (!markForm.date) {
      onNotify?.('Select an attendance date.');
      return;
    }
    if (isMonthLocked(db, markForm.date)) {
      onNotify?.(`Month ${markForm.date.slice(0, 7)} is locked. Unlock it in Employee Attendance first.`);
      return;
    }
    if (markForm.status === 'Leave') {
      applyLeave(emp, markForm.date, markForm.remarks);
      setMarkOpen(false);
      return;
    }
    if (!otValidation.valid) {
      onNotify?.(otValidation.error ?? 'Invalid OT Hours.');
      return;
    }
    if (otReasonMissing) {
      onNotify?.('OT Reason is required when overtime is entered.');
      return;
    }

    const sh = shiftOf(db, emp);
    let inT = markForm.status === 'Absent' ? '' : markForm.in;
    const outT = markForm.status === 'Absent' ? '' : markForm.out;
    const breakMin = markForm.status === 'Absent' ? 0 : Math.max(0, Number.isFinite(markForm.breakMin) ? markForm.breakMin : 0);
    const statusOverride: 'Present' | 'Absent' | 'Half-day' =
      markForm.status === 'Absent' ? 'Absent' : markForm.status === 'Half-day' ? 'Half-day' : 'Present';
    const halfDayPart: HalfDayPart | undefined = markForm.status === 'Half-day' ? 'First-half' : undefined;

    if (markForm.status === 'Late' && (!inT || mins(inT) <= mins(sh.start) + db.settings.graceMin)) {
      inT = fmt(mins(sh.start) + db.settings.graceMin + 15);
    }

    const otLabel = otValidation.minutes > 0 ? ` • OT ${formatMinutesToHHMM(otValidation.minutes)}` : '';
    const verb = markMode === 'edit' ? 'Updated' : 'Marked';
    act(
      `${verb} ${markForm.status}: ${emp.name} (${markForm.date})${otLabel}`,
      d => {
        const leaves = excludeLeaveDate(d.leaves, emp.id, markForm.date);
        const withRec = upsertRec({ ...d, leaves }, {
          empId: emp.id,
          date: markForm.date,
          in: inT,
          out: outT,
          breakMin,
          source: markForm.method,
          statusOverride,
          halfDayPart,
          remarks: markForm.remarks.trim() || `${verb} ${markForm.status} from Daily Attendance Register`,
        });
        if (otValidation.minutes > 0) {
          return upsertOvertimeRequest(withRec, {
            empId: emp.id,
            date: markForm.date,
            minutes: otValidation.minutes,
            reason: markForm.otReason,
            status: markForm.otStatus,
          });
        }
        const cleaned = removeOvertimeRequest(withRec, emp.id, markForm.date);
        const savedRec = cleaned.records.find(r => r.empId === emp.id && r.date === markForm.date);
        if (!savedRec || markForm.status === 'Absent') return cleaned;
        const savedCalc = calc(savedRec, sh, cleaned.settings);
        if (savedCalc.ot <= 0) return cleaned;
        const nextOtStatus = { ...cleaned.otStatus, [savedRec.id]: markForm.otStatus };
        const nextOtReasons = { ...cleaned.otReasons };
        if (markForm.otStatus === 'Pending') delete nextOtReasons[savedRec.id];
        else nextOtReasons[savedRec.id] = markForm.otStatus === 'Approved' ? 'Approved' : 'Rejected from register';
        return { ...cleaned, otStatus: nextOtStatus, otReasons: nextOtReasons };
      },
      {
        category: otValidation.minutes > 0 ? 'Overtime' : (markMode === 'edit' ? 'Correction' : 'Manual Entry'),
        actor: 'Admin',
        newValue: `${markForm.status}${otLabel}`,
        reason: otValidation.minutes > 0 ? markForm.otReason.trim() : undefined,
      }
    );
    setMarkOpen(false);
  };

  const approveOvertime = (empName: string, ot: EmployeeDateOvertimeInfo): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to approve overtime.');
      return;
    }
    if (isMonthLocked(db, applied.date)) {
      onNotify?.(`Month ${applied.date.slice(0, 7)} is locked. Unlock it in Employee Attendance first.`);
      return;
    }
    if (ot.kind === 'rec') {
      act(
        `Overtime approved: ${empName}`,
        d => ({
          ...d,
          otStatus: { ...d.otStatus, [ot.id]: 'Approved' },
          otReasons: { ...d.otReasons, [ot.id]: 'Approved' },
        }),
        { category: 'Overtime', actor: 'Admin', oldValue: 'Pending', newValue: 'Approved' }
      );
    } else {
      act(
        `Overtime request approved: ${empName}`,
        d => ({ ...d, otRequests: setStatus(d.otRequests, ot.id, 'Approved', 'Approved') }),
        { category: 'Overtime', actor: 'Admin', oldValue: 'Pending', newValue: 'Approved' }
      );
    }
  };

  const startRejectOvertime = (empId: string, empName: string, ot: EmployeeDateOvertimeInfo): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to reject overtime.');
      return;
    }
    if (isMonthLocked(db, applied.date)) {
      onNotify?.(`Month ${applied.date.slice(0, 7)} is locked. Unlock it in Employee Attendance first.`);
      return;
    }
    setRejectTarget({ empId, empName, ot });
    setRejectReason('');
  };

  const confirmRejectOvertime = (): void => {
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (!reason) return;
    if (rejectTarget.ot.kind === 'rec') {
      act(
        `Overtime rejected: ${rejectTarget.empName}`,
        d => ({
          ...d,
          otStatus: { ...d.otStatus, [rejectTarget.ot.id]: 'Rejected' },
          otReasons: { ...d.otReasons, [rejectTarget.ot.id]: reason },
        }),
        { category: 'Overtime', actor: 'Admin', oldValue: 'Pending', newValue: 'Rejected', reason }
      );
    } else {
      act(
        `Overtime request rejected: ${rejectTarget.empName}`,
        d => ({ ...d, otRequests: setStatus(d.otRequests, rejectTarget.ot.id, 'Rejected', reason) }),
        { category: 'Overtime', actor: 'Admin', oldValue: 'Pending', newValue: 'Rejected', reason }
      );
    }
    setRejectTarget(null);
    setRejectReason('');
  };

  const exportRegister = (): void => {
    if (!rows.length) {
      onNotify?.('There is nothing to export for the selected filters.');
      return;
    }
    const plainRows: (string | number)[][] = rows.map(({ e, s }) => {
      const sh = shiftOf(db, e);
      const c = s.rec ? calc(s.rec, sh, db.settings) : null;
      const ot = resolveEmployeeDateOvertime(db, e, applied.date);
      return [
        `${e.name} (${e.dept})`,
        branchName(db, e.branchId),
        quickCode(s),
        sh.name,
        s.rec?.in || '-',
        s.rec?.out || '-',
        c && s.rec?.out ? hm(c.worked) : '-',
        ot ? ot.details : '-',
        ot ? hm(ot.minutes) : '-',
        ot ? money(ot.amount) : '-',
        ot ? ot.status : '-',
        'Edit / View',
      ];
    });
    exportTabularData(
      db.settings.defaultExport,
      `daily-attendance-register-${applied.date}`,
      `Daily Attendance Register (${applied.date})`,
      registerCols.visibleHead,
      registerCols.filterRows(plainRows)
    );
  };

  const sendReport = (): void => {
    if (!canEditAttendance) {
      onNotify?.('You are not authorized to send attendance reports.');
      return;
    }
    if (!rows.length) {
      onNotify?.('There is no attendance data to report.');
      return;
    }
    const count = (label: string): number => rows.filter(x => x.s.label === label).length;
    const presentLike = count('Present') + count('Worked on Holiday');
    const scope = [
      applied.branch ? branchName(db, applied.branch) : 'All branches',
      applied.dept || 'All departments',
      applied.status || 'All statuses',
    ].join(', ');
    const message =
      `Daily Attendance Register (${applied.date}) [${scope}]: ` +
      `${rows.length} employee(s) - ${presentLike} present, ${count('Late')} late, ` +
      `${count('Absent')} absent, ${count('Half-day')} half-day, ${count('Leave')} on leave.`;
    act(
      'Daily Attendance Register report sent to Admin',
      d => ({
        ...d,
        notificationLogs: [
          {
            id: uid(),
            at: new Date().toLocaleString(),
            event: 'Daily Attendance Register Report',
            channel: 'Email',
            recipient: 'Admin',
            target: 'Admin (Email)',
            message,
            status: 'Sent',
          },
          ...d.notificationLogs,
        ],
      }),
      { category: 'System', actor: 'Admin', newValue: 'Admin via Email' }
    );
  };

  const viewEmp = viewEmpId ? empOf(db, viewEmpId) : undefined;
  const viewStatus = viewEmp ? dayStatus(db, viewEmp, applied.date) : null;
  const viewShift = viewEmp ? shiftOf(db, viewEmp) : null;
  const viewCalc = viewStatus?.rec && viewShift ? calc(viewStatus.rec, viewShift, db.settings) : null;
  const viewOt = viewEmp ? resolveEmployeeDateOvertime(db, viewEmp, applied.date) : null;
  const viewLeaveType = viewStatus?.leave
    ? db.leaveTypes.find(t => t.id === viewStatus.leave?.typeId)?.name ?? 'Leave'
    : '';
  const modalEmp = markForm.empId ? empOf(db, markForm.empId) : undefined;
  const modalExistingOt = modalEmp && markForm.date ? resolveEmployeeDateOvertime(db, modalEmp, markForm.date) : null;
  const modalHourlyBase = modalEmp && db.settings.workHours > 0 ? modalEmp.rate / db.settings.workHours : 0;
  const modalEffectiveIn = (() => {
    if (!modalEmp || isOtDisabled) return '';
    if (markForm.status === 'Late') {
      const sh = shiftOf(db, modalEmp);
      if (!markForm.in || mins(markForm.in) <= mins(sh.start) + db.settings.graceMin) {
        return fmt(mins(sh.start) + db.settings.graceMin + 15);
      }
    }
    return markForm.in;
  })();
  const modalAutoShiftOtMin = (() => {
    if (!modalEmp || isOtDisabled || !modalEffectiveIn || !markForm.out) return 0;
    const previewBreak = Math.max(0, Number.isFinite(markForm.breakMin) ? markForm.breakMin : 0);
    const previewCalc = calc(
      {
        id: 'preview',
        empId: modalEmp.id,
        date: markForm.date,
        in: modalEffectiveIn,
        out: markForm.out,
        breakMin: previewBreak,
        source: markForm.method,
        statusOverride: markForm.status === 'Half-day' ? 'Half-day' : 'Present',
      },
      shiftOf(db, modalEmp),
      db.settings
    );
    return previewCalc.ot;
  })();
  const modalBillableOtMin = otValidation.valid && otValidation.minutes > 0
    ? (otValidation.minutes >= db.settings.minOtMin ? otValidation.minutes : 0)
    : modalAutoShiftOtMin;
  const modalCalculatedOtAmount = isOtDisabled
    ? 0
    : (modalBillableOtMin / 60) * modalHourlyBase * db.settings.otRate;
  const modalHasOvertimeEntry = !isOtDisabled && (otValidation.minutes > 0 || modalAutoShiftOtMin > 0);

  return (
    <>
      {locked && (
        <div className="att-banner warn">
          <div className="att-banner-msg">
            <Icon name="lock" size={16} />
            <span>Attendance for <strong>{monthKey}</strong> is locked. Unlock it from Employee Attendance to mark or edit.</span>
          </div>
        </div>
      )}

      {rejectTarget && !viewEmpId && (
        <Card title={`Reject overtime: ${rejectTarget.empName} (${applied.date})`}>
          <div className="att-form">
            <Fld label="Rejection reason *">
              <input
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Unapproved extra stay"
              />
            </Fld>
            <button type="button" className="primary" disabled={!rejectReason.trim()} onClick={confirmRejectOvertime}>
              Confirm Rejection
            </button>
            <button type="button" className="mini" onClick={() => setRejectTarget(null)}>Cancel</button>
          </div>
        </Card>
      )}

      <Card
        title="Daily Attendance Register"
        icon={<Icon name="register" size={16} />}
        right={
          <div className="att-inline">
            {registerCols.control}
            <button type="button" className="mini" onClick={exportRegister} disabled={!rows.length}>
              <Icon name="download" size={13} /> Export
            </button>
            <button
              type="button"
              className="mini"
              onClick={sendReport}
              disabled={!rows.length || !canEditAttendance}
              title={canEditAttendance ? 'Send this register summary to Admin' : 'Not authorized to send reports'}
            >
              <Icon name="send" size={13} /> Send Report
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => openMark()}
              disabled={!canEditAttendance || locked || !db.employees.length}
              title={canEditAttendance ? 'Mark attendance' : 'Not authorized to mark attendance'}
            >
              <Icon name="calendarCheck" size={14} /> Mark Attendance
            </button>
          </div>
        }
      >
        <div className="att-register-filters">
          <div className="att-form compact">
            <Fld label="Branch">
              <select value={draft.branch} onChange={e => setDraft({ ...draft, branch: e.target.value })} aria-label="Filter register by branch">
                <option value="">All branches</option>
                {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Fld>
            <Fld label="Department">
              <select value={draft.dept} onChange={e => setDraft({ ...draft, dept: e.target.value })} aria-label="Filter register by department">
                <option value="">All departments</option>
                {depts.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </Fld>
            <Fld label="Date">
              <input type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} aria-label="Attendance date" />
            </Fld>
            <Fld label="Status">
              <select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value })} aria-label="Filter register by attendance status">
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map(st => <option key={st} value={st}>{st}</option>)}
              </select>
            </Fld>
            <button type="button" className="primary" onClick={applyFilters}>Apply</button>
            <button type="button" className="mini" onClick={resetFilters}>Reset</button>
            <Fld label="Search employee">
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Employee ID or name"
                aria-label="Search employee by ID or name"
              />
            </Fld>
          </div>
        </div>

        <div className="att-register-table">
        <Tbl
          head={registerHead}
          visibleIndices={registerCols.visibleIndices}
          empty="No employees match the selected filters."
          rowClasses={rows.map(({ s }) => rowClassForStatus(resolveRegisterRowStatus(s)))}
          rows={rows.map(({ e, s }) => {
            const sh = shiftOf(db, e);
            const c = s.rec ? calc(s.rec, sh, db.settings) : null;
            const ot = resolveEmployeeDateOvertime(db, e, applied.date);
            const active = activeKindOf(s);
            const disabled = !canEditAttendance || locked;
            return [
              <span key={`${e.id}-emp`} className="att-emp-cell" data-emp-id={e.code?.trim() || e.id}>
                <strong>{e.name}</strong>
                <span>{e.dept}</span>
              </span>,
              branchName(db, e.branchId),
              <span key={`${e.id}-quick`} className="att-qmarks">
                {([
                  ['P', 'Present', 'p'],
                  ['L', 'Late', 'l'],
                  ['A', 'Absent', 'a'],
                  ['HD', 'Half-day', 'hd'],
                ] as const).map(([code, kind, cls]) => (
                  <button
                    key={kind}
                    type="button"
                    className={`${cls}${active === kind ? ' on' : ''}`}
                    onClick={() => quickMark(e, applied.date, kind)}
                    disabled={disabled}
                    aria-pressed={active === kind}
                    aria-label={`Mark ${e.name} as ${kind} on ${applied.date}`}
                    title={`Mark ${kind}`}
                  >
                    {code}
                  </button>
                ))}
              </span>,
              sh.name,
              s.rec?.in || '-',
              s.rec?.out || '-',
              c && s.rec?.out ? hm(c.worked) : '-',
              <span key={`${e.id}-ot-det`} className="att-ot-details" title={ot?.details}>{ot ? ot.details : '-'}</span>,
              ot ? hm(ot.minutes) : '-',
              ot ? money(ot.amount) : '-',
              ot ? (
                <span key={`${e.id}-ot-st`} className="att-ot-status-cell">
                  <Badge t={ot.status} />
                  {ot.status === 'Pending' && !disabled && (
                    <span className="att-ot-decisions">
                      <button
                        type="button"
                        className="att-ot-icon ok"
                        onClick={() => approveOvertime(e.name, ot)}
                        title={`Approve overtime for ${e.name}`}
                        aria-label={`Approve overtime for ${e.name}`}
                      >
                        <Icon name="check" size={13} />
                      </button>
                      <button
                        type="button"
                        className="att-ot-icon no"
                        onClick={() => startRejectOvertime(e.id, e.name, ot)}
                        title={`Reject overtime for ${e.name}`}
                        aria-label={`Reject overtime for ${e.name}`}
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </span>
                  )}
                </span>
              ) : '-',
              <span key={`${e.id}-actions`} className="att-row-actions">
                <button
                  type="button"
                  className="att-icon-action"
                  onClick={() => openEdit(e.id)}
                  disabled={disabled}
                  title={disabled ? 'Edit disabled (locked or unauthorized)' : `Edit attendance & overtime for ${e.name}`}
                  aria-label={`Edit attendance and overtime for ${e.name}`}
                >
                  <Icon name="pencil" size={15} />
                </button>
                <button
                  type="button"
                  className="att-icon-action"
                  onClick={() => setViewEmpId(e.id)}
                  title={`View attendance & overtime details for ${e.name}`}
                  aria-label={`View attendance and overtime details for ${e.name}`}
                >
                  <Icon name="eye" size={15} />
                </button>
              </span>,
            ];
          })}
        />
        </div>
        <div className="att-reg-legend" aria-label="Attendance row color legend">
          <span className="att-reg-legend-lbl">Legend:</span>
          <span className="att-reg-leg-item"><i className="att-reg-swatch present" aria-hidden="true" /> <strong>P</strong> Present</span>
          <span className="att-reg-leg-item"><i className="att-reg-swatch late" aria-hidden="true" /> <strong>L</strong> Late</span>
          <span className="att-reg-leg-item"><i className="att-reg-swatch absent" aria-hidden="true" /> <strong>A</strong> Absent</span>
          <span className="att-reg-leg-item"><i className="att-reg-swatch halfday" aria-hidden="true" /> <strong>HD</strong> Half-day</span>
          <span className="att-reg-leg-item"><i className="att-reg-swatch unmarked" aria-hidden="true" /> Unmarked</span>
        </div>
      </Card>

      {markOpen && (
        <div
          className="att-modal-overlay"
          role="presentation"
          onClick={ev => {
            if (ev.target === ev.currentTarget) setMarkOpen(false);
          }}
        >
          <div className="att-modal att-mark-modal" role="dialog" aria-modal="true" aria-labelledby="att-mark-title">
            <div className="att-modal-head">
              <h3 id="att-mark-title">{markMode === 'edit' ? 'Edit Attendance' : 'Mark Attendance'}</h3>
              <button type="button" className="att-modal-close" onClick={() => setMarkOpen(false)} aria-label="Close mark attendance dialog">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="att-form att-form-grid-4">
                <Fld label="Employee">
                  <EmpSelect db={db} value={markForm.empId} onChange={changeMarkEmployee} />
                </Fld>
                <Fld label="Attendance Date">
                  <input type="date" value={markForm.date} onChange={e => changeMarkDate(e.target.value)} />
                </Fld>
                <Fld label="Status">
                  <select value={markForm.status} onChange={e => changeMarkStatus(e.target.value as QuickKind)}>
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Absent">Absent</option>
                    <option value="Half-day">Half-day</option>
                    <option value="Leave">Leave</option>
                  </select>
                </Fld>
                <Fld label="Attendance Method">
                  <select value={markForm.method} onChange={e => setMarkForm({ ...markForm, method: e.target.value as MarkMethod })}>
                    <option value="Manual">Manual</option>
                    <option value="Device">Device</option>
                  </select>
                </Fld>
                <Fld label="Check-in">
                  <input
                    type="time"
                    value={markForm.in}
                    onChange={e => setMarkForm({ ...markForm, in: e.target.value })}
                    disabled={markForm.status === 'Absent' || markForm.status === 'Leave'}
                  />
                </Fld>
                <Fld label="Check-out">
                  <input
                    type="time"
                    value={markForm.out}
                    onChange={e => setMarkForm({ ...markForm, out: e.target.value })}
                    disabled={markForm.status === 'Absent' || markForm.status === 'Leave'}
                  />
                </Fld>
                <label className="att-fld att-fld-span-2">
                  <span>Remarks</span>
                  <input
                    value={markForm.remarks}
                    onChange={e => setMarkForm({ ...markForm, remarks: e.target.value })}
                    placeholder="Optional note"
                  />
                </label>
              </div>

              <div className="att-modal-edit">
                <div className="att-view-section-head">
                  <h4>Overtime Details</h4>
                </div>
                <div className="att-form att-form-grid-4">
                  <Fld label="OT Hours (HH:mm)">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={markForm.otHours}
                      onChange={e => setMarkForm({ ...markForm, otHours: e.target.value })}
                      placeholder="00:00"
                      disabled={isOtDisabled}
                      aria-label="OT Hours in HH:mm format"
                    />
                  </Fld>
                  <Fld label={otRequiresReason ? 'OT Reason *' : 'OT Reason'}>
                    <input
                      value={markForm.otReason}
                      onChange={e => setMarkForm({ ...markForm, otReason: e.target.value })}
                      placeholder={otRequiresReason ? 'Required for overtime' : 'Reason if overtime entered'}
                      disabled={isOtDisabled}
                      aria-label="OT Reason"
                    />
                  </Fld>
                  <Fld label="OT Status">
                    <select
                      value={markForm.otStatus}
                      onChange={e => setMarkForm({ ...markForm, otStatus: e.target.value as DecisionStatus })}
                      disabled={isOtDisabled || !modalHasOvertimeEntry}
                      aria-label="OT Status"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Approved">Approved</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </Fld>
                  <Fld label="OT Amount">
                    <input
                      type="text"
                      value={money(modalCalculatedOtAmount)}
                      readOnly
                      aria-readonly="true"
                      className="att-readonly-input"
                      aria-label="Calculated OT Amount"
                    />
                  </Fld>
                </div>
                {modalExistingOt && modalExistingOt.kind === 'rec' && otValidation.minutes === 0 && !isOtDisabled && (
                  <p className="att-note">
                    {`Auto-calculated shift overtime: ${hm(modalExistingOt.minutes)} (${money(modalExistingOt.amount)} • ${modalExistingOt.status}). Enter OT Hours & OT Reason to override.`}
                  </p>
                )}
                {markOtError && <p className="att-ot-error" role="alert">{markOtError}</p>}
              </div>
            </div>
            <div className="att-modal-foot">
              <button type="button" className="mini" onClick={() => setMarkOpen(false)}>Cancel</button>
              <button type="button" className="primary" onClick={saveMark} disabled={!canEditAttendance || Boolean(markOtError)}>
                Save Attendance
              </button>
            </div>
          </div>
        </div>
      )}

      {viewEmp && viewStatus && viewShift && (
        <div
          className="att-modal-overlay att-view-modal-overlay"
          role="presentation"
          onClick={ev => {
            if (ev.target === ev.currentTarget) setViewEmpId('');
          }}
        >
          <div className="att-modal att-view-modal" role="dialog" aria-modal="true" aria-labelledby="att-view-title">
            <div className="att-modal-head">
              <h3 id="att-view-title">Attendance Details</h3>
              <button type="button" className="att-modal-close" onClick={() => setViewEmpId('')} aria-label="Close attendance details dialog">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="att-view-grid">
                <div><span>Employee</span><strong>{viewEmp.name}</strong></div>
                <div><span>Employee ID</span><strong>{viewEmp.code?.trim() || '-'}</strong></div>
                <div><span>Department</span><strong>{viewEmp.dept}</strong></div>
                <div><span>Branch</span><strong>{branchName(db, viewEmp.branchId)}</strong></div>
                <div><span>Shift</span><strong>{viewShift.name}</strong></div>
                <div><span>Attendance Date</span><strong>{applied.date}</strong></div>
                <div><span>Status</span><strong><Badge t={viewStatus.label} /></strong></div>
                <div><span>Attendance Method</span><strong>{viewStatus.rec?.source ?? '-'}</strong></div>
                <div><span>Check-in</span><strong>{viewStatus.rec?.in || '-'}</strong></div>
                <div><span>Check-out</span><strong>{viewStatus.rec?.out || '-'}</strong></div>
                <div><span>Break Duration</span><strong>{viewStatus.rec ? `${viewStatus.rec.breakMin} min` : '-'}</strong></div>
                <div><span>Working Hours</span><strong>{viewStatus.rec?.out && viewCalc ? hm(viewCalc.worked) : '-'}</strong></div>
                <div><span>Late Arrival</span><strong>{viewCalc && viewCalc.late > 0 ? hm(viewCalc.late) : '-'}</strong></div>
                <div><span>Early Departure</span><strong>{viewCalc && viewCalc.early > 0 ? hm(viewCalc.early) : '-'}</strong></div>
                <div><span>Extra Hours</span><strong>{viewCalc && viewCalc.ot > 0 ? hm(viewCalc.ot) : '-'}</strong></div>
                <div><span>Remarks</span><strong>{viewStatus.rec?.remarks || '-'}</strong></div>
                {viewStatus.leave && (
                  <>
                    <div><span>Leave Type</span><strong>{viewLeaveType}</strong></div>
                    <div><span>Leave Reason</span><strong>{viewStatus.leave.reason || '-'}</strong></div>
                  </>
                )}
              </div>

              <div className="att-modal-edit">
                <div className="att-view-section-head">
                  <h4>Overtime Details</h4>
                  {viewOt && viewOt.status === 'Pending' && canEditAttendance && !locked && (
                    <Approve
                      onOk={() => approveOvertime(viewEmp.name, viewOt)}
                      onNo={() => startRejectOvertime(viewEmp.id, viewEmp.name, viewOt)}
                    />
                  )}
                </div>
                <div className="att-view-grid">
                  <div><span>Overtime Duration</span><strong>{viewOt ? hm(viewOt.minutes) : '-'}</strong></div>
                  <div><span>Overtime Rate</span><strong>{`${db.settings.otRate}x (min ${db.settings.minOtMin} min)`}</strong></div>
                  <div><span>Overtime Amount</span><strong>{viewOt ? money(viewOt.amount) : '-'}</strong></div>
                  <div><span>Overtime Status</span><strong>{viewOt ? <Badge t={viewOt.status} /> : '-'}</strong></div>
                  <div><span>Overtime Request / Details</span><strong>{viewOt ? viewOt.details : '-'}</strong></div>
                  <div><span>Overtime Decision Note</span><strong>{viewOt?.decisionNote || '-'}</strong></div>
                </div>
                {rejectTarget && rejectTarget.empId === viewEmp.id && (
                  <div className="att-form att-view-reject">
                    <Fld label="Rejection reason *">
                      <input
                        value={rejectReason}
                        onChange={e => setRejectReason(e.target.value)}
                        placeholder="Unapproved extra stay"
                      />
                    </Fld>
                    <button type="button" className="primary" disabled={!rejectReason.trim()} onClick={confirmRejectOvertime}>
                      Confirm Rejection
                    </button>
                    <button type="button" className="mini" onClick={() => setRejectTarget(null)}>Cancel</button>
                  </div>
                )}
              </div>
            </div>
            <div className="att-modal-foot">
              <button type="button" className="mini" onClick={() => setViewEmpId('')}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
