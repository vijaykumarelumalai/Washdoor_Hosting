import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication';
import type {
  AttendanceDb,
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
  parseOtHours,
  shiftOf,
  todayStr,
  uid,
  upsertOvertimeRequest,
  upsertRec,
} from './attendanceEngine';
import { Badge, Card, EmpSelect, Fld, Icon, Tbl } from './attendanceUi';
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
}

const STATUS_OPTIONS: readonly string[] = [
  'Present',
  'Late',
  'Absent',
  'Half-day',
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

function otDefaultsFor(db: AttendanceDb, empId: string, date: string): Pick<MarkForm, 'otHours' | 'otReason'> {
  const existingOt = empId ? db.otRequests.find(r => r.empId === empId && r.date === date) : undefined;
  return {
    otHours: existingOt ? formatMinutesToHHMM(existingOt.minutes) : '00:00',
    otReason: existingOt?.reason ?? '',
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

function activeKindOf(label: string): QuickKind | '' {
  if (label === 'Present' || label === 'Late' || label === 'Absent' || label === 'Half-day' || label === 'Leave') {
    return label;
  }
  if (label === 'Worked on Holiday') return 'Present';
  return '';
}

function quickCode(label: string): string {
  if (label === 'Present' || label === 'Worked on Holiday') return 'P';
  if (label === 'Late') return 'L';
  if (label === 'Absent') return 'A';
  if (label === 'Half-day') return 'HD';
  if (label === 'Leave') return 'LV';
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
  const [markForm, setMarkForm] = useState<MarkForm>(() => blankMark(db, todayStr()));
  const [viewEmpId, setViewEmpId] = useState('');

  const locked = isMonthLocked(db, applied.date);
  const monthKey = applied.date.slice(0, 7);
  const depts = [...new Set(db.employees.map(e => e.dept))].sort((a, b) => a.localeCompare(b));

  const needle = search.trim().toLowerCase();
  const rows = db.employees
    .filter(e => !applied.branch || e.branchId === applied.branch)
    .filter(e => !applied.dept || e.dept === applied.dept)
    .filter(e => !needle || e.name.toLowerCase().includes(needle) || (e.code || '').toLowerCase().includes(needle))
    .map(e => ({ e, s: dayStatus(db, e, applied.date) }))
    .filter(({ s }) => !applied.status || s.label === applied.status);

  const registerHead = [
    'Employee Name & Unique ID',
    'Quick Attendance Marking',
    'Department',
    'Shift',
    'Check-in Time',
    'Check-out Time',
    'Working Hours',
    'Action',
  ];
  const registerCols = useTableColumns('daily-attendance-register', registerHead, {
    required: ['Employee Name & Unique ID'],
  });

  useEffect(() => {
    if (!markOpen && !viewEmpId) return undefined;
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        setMarkOpen(false);
        setViewEmpId('');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [markOpen, viewEmpId]);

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
      d => ({
        ...d,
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
          ...d.leaves,
        ],
      }),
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
    setMarkForm(blankMark(db, applied.date, baseId));
    setMarkOpen(true);
  };

  const changeMarkEmployee = (empId: string): void => {
    const emp = empOf(db, empId);
    setMarkForm(prev => ({
      ...prev,
      empId,
      ...markTimes(db, emp, prev.status),
      ...otDefaultsFor(db, empId, prev.date),
    }));
  };

  const changeMarkDate = (date: string): void => {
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
        ...(isNoWork ? { otHours: '00:00', otReason: '' } : {}),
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
    act(
      `Marked ${markForm.status}: ${emp.name} (${markForm.date})${otLabel}`,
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
          remarks: markForm.remarks.trim() || `Marked ${markForm.status} from Daily Attendance Register`,
        });
        return otValidation.minutes > 0
          ? upsertOvertimeRequest(withRec, {
              empId: emp.id,
              date: markForm.date,
              minutes: otValidation.minutes,
              reason: markForm.otReason,
            })
          : withRec;
      },
      {
        category: otValidation.minutes > 0 ? 'Overtime' : 'Manual Entry',
        actor: 'Admin',
        newValue: `${markForm.status}${otLabel}`,
        reason: otValidation.minutes > 0 ? markForm.otReason.trim() : undefined,
      }
    );
    setMarkOpen(false);
  };

  const exportRegister = (): void => {
    if (!rows.length) {
      onNotify?.('There is nothing to export for the selected filters.');
      return;
    }
    const plainRows: (string | number)[][] = rows.map(({ e, s }) => {
      const sh = shiftOf(db, e);
      const c = s.rec ? calc(s.rec, sh, db.settings) : null;
      return [
        `${e.name} (${e.code?.trim() || '-'})`,
        quickCode(s.label),
        e.dept,
        sh.name,
        s.rec?.in || '-',
        s.rec?.out || '-',
        c && s.rec?.out ? hm(c.worked) : '-',
        'View',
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
  const viewLeaveType = viewStatus?.leave
    ? db.leaveTypes.find(t => t.id === viewStatus.leave?.typeId)?.name ?? 'Leave'
    : '';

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
          rows={rows.map(({ e, s }) => {
            const sh = shiftOf(db, e);
            const c = s.rec ? calc(s.rec, sh, db.settings) : null;
            const active = activeKindOf(s.label);
            const disabled = !canEditAttendance || locked;
            return [
              <span key={`${e.id}-emp`} className="att-emp-cell">
                <strong>{e.name}</strong>
                <span>{e.code?.trim() || '-'}</span>
              </span>,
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
              e.dept,
              sh.name,
              s.rec?.in || '-',
              s.rec?.out || '-',
              c && s.rec?.out ? hm(c.worked) : '-',
              <button key={`${e.id}-view`} type="button" className="mini" onClick={() => setViewEmpId(e.id)} aria-label={`View attendance details for ${e.name}`}>
                View
              </button>,
            ];
          })}
        />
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
          <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="att-mark-title">
            <div className="att-modal-head">
              <h3 id="att-mark-title">Mark Attendance</h3>
              <button type="button" className="att-modal-close" onClick={() => setMarkOpen(false)} aria-label="Close mark attendance dialog">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="att-form">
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
                <Fld label="Attendance Method">
                  <select value={markForm.method} onChange={e => setMarkForm({ ...markForm, method: e.target.value as MarkMethod })}>
                    <option value="Manual">Manual</option>
                    <option value="Device">Device</option>
                  </select>
                </Fld>
                <Fld label="Remarks">
                  <input
                    value={markForm.remarks}
                    onChange={e => setMarkForm({ ...markForm, remarks: e.target.value })}
                    placeholder="Optional note"
                  />
                </Fld>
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
              </div>
              {markOtError && <p className="att-ot-error" role="alert">{markOtError}</p>}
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
          className="att-modal-overlay"
          role="presentation"
          onClick={ev => {
            if (ev.target === ev.currentTarget) setViewEmpId('');
          }}
        >
          <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="att-view-title">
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
