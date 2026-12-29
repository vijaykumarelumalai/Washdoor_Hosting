import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useAuth } from '@/features/authentication';
import {
  bulkMarkAttendance,
  createLeave,
  createLeaveType,
  createShiftChange,
  decideLeave,
  decideOvertimeRequest,
  decideRegularization,
  getAttendanceDashboard,
  mapRecordDtoToRecord,
  updateMonthLock,
  upsertAttendanceRecord,
  type DashboardSummaryDto,
} from '@/services/attendanceApiService';
import type { Employee, HalfDayPart, ViewProps } from './attendance.types';
import {
  DAYS,
  addDays,
  branchName,
  calc,
  computeHoverCardPosition,
  dayCount,
  dayStatus,
  dow,
  empOf,
  fmtDur,
  formatDateDDMMYYYY,
  formatMatrixDateHeader,
  getMatrixCellStatus,
  hm,
  isMonthLocked,
  monthRange,
  nameOf,
  performanceFor,
  persistAttendanceAction,
  range,
  requiredShiftMinutes,
  resolveEmployeeDateOvertime,
  shiftOf,
  summary,
  todayStr,
  validateAttendanceMarkDate,
  type HoverCardRect,
} from './attendanceEngine';
import {
  Approve,
  Badge,
  Card,
  EmpSelect,
  Fld,
  Icon,
  LockedBanner,
  ProgressRing,
  Stat,
  Tbl,
} from './attendanceUi';
import { useTableColumns } from './attendanceColumns';
import StaffSelect from '../staff-management/StaffSelect';
import StaffDatePicker from '../staff-management/StaffDatePicker';

/* ---------- 1. dashboard ---------- */
export function Dashboard({ db, onNotify, reload }: ViewProps): ReactNode {
  const today = todayStr();
  const [branch, setBranch] = useState('');
  const [dept, setDept] = useState('');
  const [apiSummary, setApiSummary] = useState<DashboardSummaryDto | null>(null);

  useEffect(() => {
    let active = true;
    getAttendanceDashboard(today)
      .then((res) => {
        if (active) setApiSummary(res);
      })
      .catch(() => {
        /* fallback display uses loaded employee/record counts below if dashboard fails */
      });
    return () => {
      active = false;
    };
  }, [today, db.records, db.leaves, db.regs, db.otRequests]);

  const depts = [...new Set(db.employees.map((e) => e.dept))];
  const filteredEmps = db.employees.filter(
    (e) => (!branch || e.branchId === branch) && (!dept || e.dept === dept)
  );
  const st = filteredEmps.map((e) => ({ e, s: dayStatus(db, e, today) }));
  const count = (...l: string[]): number => st.filter((x) => l.includes(x.s.label)).length;

  const hasSyncedRoster = db.employees.length > 0;
  const isUnfiltered = !branch && !dept;
  const presentCount =
    hasSyncedRoster || !(isUnfiltered && apiSummary)
      ? count('Present', 'Late', 'Worked on Holiday')
      : apiSummary.presentCount;
  const halfDayCount = count('Half-day');
  const absentCount =
    hasSyncedRoster || !(isUnfiltered && apiSummary) ? count('Absent') : apiSummary.absentCount;
  const lateCount =
    hasSyncedRoster || !(isUnfiltered && apiSummary) ? count('Late') : apiSummary.lateCount;
  const onLeaveCount =
    hasSyncedRoster || !(isUnfiltered && apiSummary) ? count('Leave') : apiSummary.onLeaveCount;
  const totalHeadcount = filteredEmps.length;
  const pct = totalHeadcount ? ((presentCount + halfDayCount * 0.5) / totalHeadcount) * 100 : 0;

  const checkedIn = st.filter((x) => Boolean(x.s.rec?.in)).length;
  const checkedOut = st.filter((x) => Boolean(x.s.rec?.in && x.s.rec?.out)).length;
  const pendingOut = st.filter((x) => Boolean(x.s.rec?.in && !x.s.rec?.out)).length;

  const weekDays = range(addDays(today, -6), today);
  const trend = weekDays.map((d) => ({
    d,
    present: filteredEmps.filter((e) =>
      ['Present', 'Late', 'Half-day', 'Worked on Holiday'].includes(dayStatus(db, e, d).label)
    ).length,
    late: filteredEmps.filter((e) => dayStatus(db, e, d).label === 'Late').length,
  }));
  const maxPop = Math.max(1, totalHeadcount);
  const maxLate = Math.max(1, ...trend.map((t) => t.late));

  const flagged = st.filter((x) => ['Absent', 'Late', 'Half-day'].includes(x.s.label));
  const onLeave = st
    .filter((x) => x.s.label === 'Leave')
    .map((x) => {
      const leaveType =
        db.leaveTypes.find((t) => t.id === x.s.leave?.typeId)?.name ?? 'Approved Leave';
      return {
        emp: x.e,
        leaveType,
        dates: x.s.leave ? `${x.s.leave.from} to ${x.s.leave.to}` : today,
        reason: x.s.leave?.reason || '-',
      };
    });
  const upcomingHolidays = db.holidays
    .filter((h) => h.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  const pendingLeaves = db.leaves.filter((l) => l.status === 'Pending');
  const pendingRegs = db.regs.filter((r) => r.status === 'Pending');
  const pendingOtReqs = db.otRequests.filter((r) => r.status === 'Pending');
  const pendingCount = pendingLeaves.length + pendingRegs.length + pendingOtReqs.length;

  const unlockMonth = (monthKey: string, reason: string): void => {
    void persistAttendanceAction(
      () =>
        updateMonthLock(monthKey, { month: monthKey, locked: false, reason }).then(() => undefined),
      reload,
      onNotify,
      `Attendance period unlocked: ${monthKey}`,
      'Failed to unlock attendance period.'
    );
  };

  const attentionHead = ['Employee', 'Branch', 'Status', 'Check-in', 'Details'];
  const attentionCols = useTableColumns('dash-attention', attentionHead);
  const onLeaveHead = ['Employee', 'Leave type', 'Dates', 'Reason'];
  const onLeaveCols = useTableColumns('dash-on-leave', onLeaveHead);

  return (
    <>
      {isMonthLocked(db, today) && (
        <LockedBanner
          month={today.slice(0, 7)}
          onUnlock={(reason) => unlockMonth(today.slice(0, 7), reason)}
        />
      )}

      <div className="att-filter-bar">
        <div className="att-inline">
          <Fld label="Branch">
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              aria-label="Filter dashboard by branch"
            >
              <option value="">All branches</option>
              {db.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Fld>
          <Fld label="Department">
            <select
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              aria-label="Filter dashboard by department"
            >
              <option value="">All departments</option>
              {depts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Fld>
        </div>
        <div className="att-today-summary">
          <span>Today&apos;s summary:</span>
          <strong>{checkedIn} checked in</strong>
          <span>•</span>
          <strong>{checkedOut} checked out</strong>
          <span>•</span>
          <strong>{pendingOut} pending out</strong>
        </div>
      </div>

      <div className="att-stats att-stats-7">
        <Stat label="Total Staff" value={totalHeadcount} icon={<Icon name="daily" size={18} />} />
        <Stat
          label="Present Today"
          value={presentCount}
          tone="ok"
          icon={<Icon name="check" size={18} />}
        />
        <Stat
          label="Absent"
          value={absentCount}
          tone="bad"
          icon={<Icon name="close" size={18} />}
        />
        <Stat
          label="Late Arrivals"
          value={lateCount}
          tone="warn"
          icon={<Icon name="overtime" size={18} />}
        />
        <Stat
          label="On Leave"
          value={onLeaveCount}
          tone="info"
          icon={<Icon name="plane" size={18} />}
        />
        <Stat
          label="Half-day"
          value={halfDayCount}
          tone="warn"
          icon={<Icon name="shifts" size={18} />}
        />
        <ProgressRing percent={pct} label="Attendance" />
      </div>

      <div className="att-grid2">
        <Card title="Weekly attendance chart" icon={<Icon name="reports" size={16} />}>
          <div className="att-bars">
            {trend.map((t) => (
              <div key={t.d} className="bar">
                <div className="bar-track">
                  <small>{t.present}</small>
                  <i
                    className={t.present === 0 ? 'zero' : ''}
                    style={{ height: `${(t.present / maxPop) * 100}%` }}
                  />
                </div>
                <em>{DAYS[dow(t.d)]}</em>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Late arrival trend (7 days)" icon={<Icon name="overtime" size={16} />}>
          <div className="att-bars">
            {trend.map((t) => (
              <div key={t.d} className="bar">
                <div className="bar-track">
                  <small>{t.late}</small>
                  <i
                    className={t.late === 0 ? 'zero' : 'warn-bar'}
                    style={{ height: `${(t.late / maxLate) * 100}%` }}
                  />
                </div>
                <em>{DAYS[dow(t.d)]}</em>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="att-grid2">
        <Card title="Branches today" icon={<Icon name="branches" size={16} />}>
          {db.branches.map((b) => {
            const list = st.filter((x) => x.e.branchId === b.id);
            const p = list.filter((x) =>
              ['Present', 'Late', 'Half-day', 'Worked on Holiday'].includes(x.s.label)
            ).length;
            return (
              <div key={b.id} className="att-prog">
                <div>
                  <b>{b.name}</b>
                  <span>
                    {p} of {list.length} present
                  </span>
                </div>
                <div className="track">
                  <i style={{ width: `${list.length ? (p / list.length) * 100 : 0}%` }} />
                </div>
              </div>
            );
          })}
        </Card>

        <Card
          title={`Pending approvals (${pendingCount})`}
          icon={<Icon name="regularize" size={16} />}
        >
          {pendingCount === 0 ? (
            <p className="att-empty">No pending approvals.</p>
          ) : (
            <ul className="att-notes">
              {pendingLeaves.slice(0, 3).map((l) => (
                <li key={l.id} className="info">
                  <i />
                  <span className="att-note-text">
                    Leave: {nameOf(db, l.empId)} ({l.from} to {l.to})
                  </span>
                  <Approve
                    onOk={() => {
                      void persistAttendanceAction(
                        () =>
                          decideLeave(l.id, {
                            status: 'Approved',
                            reason: 'Approved from dashboard',
                          }).then(() => undefined),
                        reload,
                        onNotify,
                        `Leave approved: ${nameOf(db, l.empId)}`,
                        'Failed to approve leave request.'
                      );
                    }}
                    onNo={() => {
                      void persistAttendanceAction(
                        () =>
                          decideLeave(l.id, {
                            status: 'Rejected',
                            reason: 'Rejected from dashboard',
                          }).then(() => undefined),
                        reload,
                        onNotify,
                        `Leave rejected: ${nameOf(db, l.empId)}`,
                        'Failed to reject leave request.'
                      );
                    }}
                  />
                </li>
              ))}
              {pendingRegs.slice(0, 3).map((r) => (
                <li key={r.id} className="warn">
                  <i />
                  <span className="att-note-text">
                    {r.type}: {nameOf(db, r.empId)} ({r.date})
                  </span>
                  <Approve
                    onOk={() => {
                      void persistAttendanceAction(
                        () =>
                          decideRegularization(r.id, {
                            status: 'Approved',
                            reason: 'Approved from dashboard',
                          }).then(() => undefined),
                        reload,
                        onNotify,
                        `Regularization approved: ${nameOf(db, r.empId)}`,
                        'Failed to approve regularization.'
                      );
                    }}
                    onNo={() => {
                      void persistAttendanceAction(
                        () =>
                          decideRegularization(r.id, {
                            status: 'Rejected',
                            reason: 'Rejected from dashboard',
                          }).then(() => undefined),
                        reload,
                        onNotify,
                        `Regularization rejected: ${nameOf(db, r.empId)}`,
                        'Failed to reject regularization.'
                      );
                    }}
                  />
                </li>
              ))}
              {pendingOtReqs.slice(0, 2).map((o) => (
                <li key={o.id} className="info">
                  <i />
                  <span className="att-note-text">
                    Overtime: {nameOf(db, o.empId)} ({hm(o.minutes)})
                  </span>
                  <Approve
                    onOk={() => {
                      void persistAttendanceAction(
                        () =>
                          decideOvertimeRequest(o.id, {
                            status: 'Approved',
                            reason: 'Approved from dashboard',
                          }).then(() => undefined),
                        reload,
                        onNotify,
                        `Overtime approved: ${nameOf(db, o.empId)}`,
                        'Failed to approve overtime request.'
                      );
                    }}
                    onNo={() => {
                      void persistAttendanceAction(
                        () =>
                          decideOvertimeRequest(o.id, {
                            status: 'Rejected',
                            reason: 'Rejected from dashboard',
                          }).then(() => undefined),
                        reload,
                        onNotify,
                        `Overtime rejected: ${nameOf(db, o.empId)}`,
                        'Failed to reject overtime request.'
                      );
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="Needs attention today"
        icon={<Icon name="listAlert" size={16} />}
        right={attentionCols.control}
      >
        <Tbl
          resizable
          resizeKey="washdoor_att_dash_attention_col_widths"
          head={attentionHead}
          visibleIndices={attentionCols.visibleIndices}
          empty="Everyone is on time today."
          defaultPageSize={5}
          rows={flagged.map((x) => {
            const c = x.s.rec ? calc(x.s.rec, shiftOf(db, x.e), db.settings) : null;
            const detail =
              x.s.label === 'Late' && c
                ? `${fmtDur(c.late)} late`
                : x.s.label === 'Half-day'
                  ? (x.s.rec?.halfDayPart ?? 'Half-day')
                  : 'Not checked in';
            return [
              x.e.name,
              branchName(db, x.e.branchId),
              <Badge t={x.s.label} />,
              x.s.rec?.in || '-',
              detail,
            ];
          })}
        />
      </Card>

      <Card
        title="Employees on leave & upcoming holidays"
        icon={<Icon name="holidays" size={16} />}
        right={onLeaveCols.control}
      >
        <Tbl
          resizable
          resizeKey="washdoor_att_dash_leave_col_widths"
          head={onLeaveHead}
          visibleIndices={onLeaveCols.visibleIndices}
          empty="No employees on leave today."
          defaultPageSize={5}
          rows={onLeave.map((x) => [x.emp.name, x.leaveType, x.dates, x.reason])}
        />
        {upcomingHolidays.length > 0 && (
          <div className="att-sublist">
            <strong>Upcoming holidays</strong>
            <div className="att-inline">
              {upcomingHolidays.map((h) => (
                <span key={h.id} className="att-badge">
                  {h.date} • {h.name} ({h.category})
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

/* ---------- 2. employee attendance ---------- */
interface MatrixFilterState {
  month: string;
  from: string;
  to: string;
  branch: string;
  status: string;
  search: string;
}

function defaultMatrixFilters(): MatrixFilterState {
  const today = todayStr();
  const [from, to] = monthRange(today);
  return { month: today.slice(0, 7), from, to, branch: '', status: '', search: '' };
}

export function Daily({ db, onNotify, reload, mergeRecords }: ViewProps): ReactNode {
  const { user } = useAuth();
  const normalizeClaim = (v: string): string =>
    v
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
  const roleTokens = (user?.roles ?? []).map(normalizeClaim);
  const permTokens = (user?.permissions ?? []).map(normalizeClaim);
  const allowedRoles = new Set([
    'ADMIN',
    'ROLE_ADMIN',
    'OWNER',
    'ROLE_OWNER',
    'STORE_OWNER',
    'ROLE_STORE_OWNER',
    'MANAGER',
    'ROLE_MANAGER',
    'STORE_MANAGER',
    'ROLE_STORE_MANAGER',
    'BRANCH_MANAGER',
    'SUPERVISOR',
    'SUPER_USER',
    'SUPERUSER',
    'SUPER_ADMIN',
  ]);
  const allowedPerms = new Set([
    'ATTENDANCE_MARK',
    'MARK_ATTENDANCE',
    'ATTENDANCE_BULK_MARK',
    'ATTENDANCE_WRITE',
    'ATTENDANCE_MANAGE',
    'ATTENDANCE:MARK',
    'ATTENDANCE:*',
    '*',
  ]);
  const hasClaims = roleTokens.length > 0 || permTokens.length > 0;
  const canEditAttendance =
    !hasClaims ||
    roleTokens.some((r) => allowedRoles.has(r)) ||
    permTokens.some((p) => allowedPerms.has(p));
  const canBulkMark = canEditAttendance;
  const scopedUser = user as
    | (typeof user & {
        allowedBranchIds?: string[] | null;
        branchIds?: string[] | null;
        allowedEmployeeIds?: string[] | null;
      })
    | null;
  const allowedBranchIds = scopedUser?.allowedBranchIds ?? scopedUser?.branchIds ?? null;
  const allowedEmployeeIds = scopedUser?.allowedEmployeeIds ?? null;
  const canMarkEmp = (e: Employee): boolean =>
    canEditAttendance &&
    (!allowedBranchIds || allowedBranchIds.includes(e.branchId)) &&
    (!allowedEmployeeIds || allowedEmployeeIds.includes(e.id));

  const today = todayStr();
  const [draft, setDraft] = useState<MatrixFilterState>(defaultMatrixFilters);
  const [applied, setApplied] = useState<MatrixFilterState>(defaultMatrixFilters);
  const [resetCount, setResetCount] = useState(0);
  const [bulkDate, setBulkDate] = useState(today);
  const [selected, setSelected] = useState<string[]>([]);
  const [activeCell, setActiveCell] = useState<{ empId: string; date: string } | null>(null);
  const [hoverCell, setHoverCell] = useState<{
    empId: string;
    date: string;
    anchor: HoverCardRect;
    top: number;
    left: number;
    touchPreview: boolean;
  } | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');
  const hoverHideTimerRef = useRef<number | null>(null);
  const hoverCardRef = useRef<HTMLDivElement | null>(null);
  const [savingCell, setSavingCell] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [editForm, setEditForm] = useState<{
    in: string;
    out: string;
    breakMin: number;
    statusOverride: 'Present' | 'Absent' | 'Half-day';
    halfDayPart: HalfDayPart;
    remarks: string;
    reason: string;
  }>({
    in: '09:00',
    out: '18:00',
    breakMin: 60,
    statusOverride: 'Present',
    halfDayPart: 'First-half',
    remarks: '',
    reason: '',
  });

  const clearHoverHideTimer = (): void => {
    if (hoverHideTimerRef.current !== null) {
      window.clearTimeout(hoverHideTimerRef.current);
      hoverHideTimerRef.current = null;
    }
  };

  const showHoverForElement = (
    el: HTMLElement,
    empId: string,
    date: string,
    touchPreview: boolean
  ): void => {
    const r = el.getBoundingClientRect();
    const anchor: HoverCardRect = {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
    const pos = computeHoverCardPosition(anchor, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setHoverCell({ empId, date, anchor, top: pos.top, left: pos.left, touchPreview });
  };

  useLayoutEffect(() => {
    if (!hoverCell || !hoverCardRef.current) return;
    const box = hoverCardRef.current.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const pos = computeHoverCardPosition(
      hoverCell.anchor,
      { width: window.innerWidth, height: window.innerHeight },
      { width: box.width, height: box.height }
    );
    if (pos.top !== hoverCell.top || pos.left !== hoverCell.left) {
      setHoverCell((cur) => (cur ? { ...cur, top: pos.top, left: pos.left } : cur));
    }
  }, [hoverCell]);

  const permittedBranches = allowedBranchIds
    ? db.branches.filter((b) => allowedBranchIds.includes(b.id))
    : db.branches;
  const authorizedEmployees = db.employees.filter(
    (e) =>
      (!allowedBranchIds || allowedBranchIds.includes(e.branchId)) &&
      (!allowedEmployeeIds || allowedEmployeeIds.includes(e.id))
  );

  const dates = [...new Set(range(applied.from, applied.to))].filter(
    (d) =>
      !applied.status ||
      authorizedEmployees.some(
        (e) =>
          (!applied.branch || e.branchId === applied.branch) &&
          `${e.name} ${e.code || ''}`.toLowerCase().includes(applied.search.trim().toLowerCase()) &&
          getMatrixCellStatus(db, e, d, today).status === applied.status
      )
  );
  const dateHeaders = dates.map(formatDateDDMMYYYY);
  const metaColumns = ['Employee', 'Branch', 'Shift', 'Attendance Status', 'Working Hours'];
  const matrixHead = canEditAttendance
    ? ['', ...metaColumns, ...dateHeaders]
    : [...metaColumns, ...dateHeaders];
  const matrixCols = useTableColumns('daily-matrix-v4', matrixHead, {
    required: ['Employee'],
    excluded: dateHeaders,
    defaultVisible: ['Employee'],
  });
  const dateStartIdx = (canEditAttendance ? 1 : 0) + metaColumns.length;
  const optionalMetaSet = new Set(['Branch', 'Shift', 'Attendance Status', 'Working Hours']);
  const visibleExtraMetaCount = matrixCols.visibleHead.filter((h) => optionalMetaSet.has(h)).length;
  const fixedBaseWidth = (canEditAttendance ? 26 : 0) + 144;
  const matrixTableStyle: CSSProperties & Record<`--${string}`, string> = {
    '--att-fixed-w': `${fixedBaseWidth + visibleExtraMetaCount * 96}px`,
    '--att-days': String(dates.length),
  };

  const needle = applied.search.trim().toLowerCase();
  const filteredEmps = authorizedEmployees
    .filter((e) => !applied.branch || e.branchId === applied.branch)
    .filter(
      (e) =>
        !needle ||
        e.name.toLowerCase().includes(needle) ||
        (e.code || '').toLowerCase().includes(needle)
    )
    .filter(
      (e) =>
        !applied.status ||
        dates.some((d) => getMatrixCellStatus(db, e, d, today).status === applied.status)
    );

  const markableRowIds = filteredEmps.filter((e) => canMarkEmp(e)).map((e) => e.id);
  const activeSelected = selected.filter((id) => markableRowIds.includes(id));

  const activeMonthKey = (activeCell?.date ?? bulkDate ?? applied.from).slice(0, 7);
  const isBulkLocked = isMonthLocked(db, bulkDate);

  const toggleSelect = (id: string): void => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const updateMatrixFilter = (next: MatrixFilters): void => {
    const safeTo = next.to < next.from ? next.from : next.to;
    const resolved: MatrixFilters = { ...next, to: safeTo };
    setDraft(resolved);
    setApplied(resolved);
    if (
      resolved.month !== applied.month ||
      resolved.from.slice(0, 7) !== applied.from.slice(0, 7) ||
      safeTo.slice(0, 7) !== applied.to.slice(0, 7)
    ) {
      const months = Array.from(
        new Set(
          [resolved.month, resolved.from.slice(0, 7), safeTo.slice(0, 7)].filter((m) =>
            /^\d{4}-\d{2}$/.test(m)
          )
        )
      );
      if (months.length) void reload?.(months);
    }
  };

  const handleApplyFilters = (ev: React.FormEvent<HTMLFormElement>): void => {
    ev.preventDefault();
    const safeTo = draft.to < draft.from ? draft.from : draft.to;
    setApplied({ ...draft, to: safeTo });
    void reload?.([draft.month, draft.from.slice(0, 7), safeTo.slice(0, 7)]);
  };

  const handleResetFilters = (): void => {
    const def = defaultMatrixFilters();
    setDraft(def);
    setApplied(def);
    setResetCount((c) => c + 1);
    void reload?.([def.month]);
  };

  const handleBulkMark = (
    targetStatus: 'Present' | 'Absent' | 'Half-day',
    part?: HalfDayPart
  ): void => {
    if (bulkSaving) return;
    if (!canBulkMark) {
      onNotify?.('You are not authorized for bulk attendance marking.');
      return;
    }
    const bulkDateErr = validateAttendanceMarkDate(undefined, bulkDate, today);
    if (bulkDateErr) {
      onNotify?.(bulkDateErr);
      return;
    }
    if (isBulkLocked) {
      onNotify?.(`Month ${bulkDate.slice(0, 7)} is locked.`);
      return;
    }
    const eligibleIds = activeSelected.filter((id) => {
      const emp = empOf(db, id);
      return Boolean(emp && canMarkEmp(emp));
    });
    if (!eligibleIds.length) return;
    const preJoinEmps = eligibleIds
      .map((id) => empOf(db, id))
      .filter((emp): emp is Employee => Boolean(emp && validateAttendanceMarkDate(emp, bulkDate, today)));
    if (preJoinEmps.length > 0) {
      const first = preJoinEmps[0];
      const msg =
        preJoinEmps.length === 1
          ? (validateAttendanceMarkDate(first, bulkDate, today) ?? 'Cannot mark attendance before joining date.')
          : `Cannot mark attendance before joining date for ${preJoinEmps.length} selected employee(s) (e.g. ${first.name}: ${formatDateDDMMYYYY(first.joinDate ?? '')}).`;
      onNotify?.(msg);
      return;
    }
    const resolvedPart = targetStatus === 'Half-day' ? (part ?? 'First-half') : undefined;
    const labelSuffix = resolvedPart ? ` (${resolvedPart})` : '';
    setBulkSaving(true);
    void persistAttendanceAction(
      () =>
        bulkMarkAttendance({
          date: bulkDate,
          employeeIds: eligibleIds,
          status: targetStatus,
          halfDayPart: resolvedPart,
          remarks: `Bulk marked ${targetStatus}${labelSuffix}`,
        }).then(() => undefined),
      () => reload?.([bulkDate.slice(0, 7)]),
      onNotify,
      `Bulk marked ${eligibleIds.length} employee(s) as ${targetStatus}${labelSuffix} on ${bulkDate}`,
      'Failed to save bulk attendance.',
      `bulk:${bulkDate}:${targetStatus}:${resolvedPart ?? ''}`
    ).then((ok) => {
      setBulkSaving(false);
      if (ok) setSelected([]);
    });
  };

  const openCellDetail = (empId: string, cellDate: string): void => {
    const emp = empOf(db, empId);
    if (!emp) return;
    const s = dayStatus(db, emp, cellDate);
    const sh = shiftOf(db, emp);
    setActiveCell({ empId, date: cellDate });
    setEditForm({
      in: s.rec?.in ?? sh.start,
      out: s.rec?.out ?? sh.end,
      breakMin: s.rec?.breakMin ?? sh.breakMin,
      statusOverride:
        s.label === 'Absent' ? 'Absent' : s.label === 'Half-day' ? 'Half-day' : 'Present',
      halfDayPart: s.rec?.halfDayPart ?? 'First-half',
      remarks: s.rec?.remarks ?? '',
      reason: s.rec ? '' : 'Attendance entry from register',
    });
  };

  useEffect(() => {
    if (!activeCell && !hoverCell) return undefined;
    const onEsc = (ev: KeyboardEvent): void => {
      if (ev.key !== 'Escape') return;
      if (activeCell) setActiveCell(null);
      else setHoverCell(null);
    };
    const onScrollDismiss = (): void => {
      if (hoverCell) setHoverCell(null);
    };
    const onPointerOutside = (ev: PointerEvent): void => {
      if (!hoverCell?.touchPreview) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest('.att-mhover') || target?.closest('.att-mcell')) return;
      setHoverCell(null);
    };
    document.addEventListener('keydown', onEsc);
    window.addEventListener('scroll', onScrollDismiss, true);
    document.addEventListener('pointerdown', onPointerOutside);
    return () => {
      document.removeEventListener('keydown', onEsc);
      window.removeEventListener('scroll', onScrollDismiss, true);
      document.removeEventListener('pointerdown', onPointerOutside);
    };
  }, [activeCell, hoverCell]);

  useEffect(() => () => clearHoverHideTimer(), []);

  const saveCellCorrection = (): void => {
    if (!activeCell || !canEditAttendance || savingCell) return;
    const emp = empOf(db, activeCell.empId);
    if (!emp || !canMarkEmp(emp)) return;
    const dateErr = validateAttendanceMarkDate(emp, activeCell.date, today);
    if (dateErr) {
      onNotify?.(dateErr);
      return;
    }
    if (isMonthLocked(db, activeCell.date)) {
      onNotify?.(`Month ${activeCell.date.slice(0, 7)} is locked.`);
      return;
    }
    const prev = dayStatus(db, emp, activeCell.date);
    const reason = editForm.reason.trim();
    if (prev.rec && !reason) return;
    const targetDate = activeCell.date;
    setSavingCell(true);
    void persistAttendanceAction(
      async () => {
        const saved = await upsertAttendanceRecord(emp.id, targetDate, {
          status: editForm.statusOverride,
          halfDayPart: editForm.statusOverride === 'Half-day' ? editForm.halfDayPart : undefined,
          checkIn: editForm.statusOverride === 'Absent' ? '' : editForm.in,
          checkOut: editForm.statusOverride === 'Absent' ? '' : editForm.out,
          breakMin: editForm.statusOverride === 'Absent' ? 0 : editForm.breakMin,
          remarks: editForm.remarks.trim() || reason || 'Manual attendance entry',
          otReason: reason || undefined,
        });
        mergeRecords?.([mapRecordDtoToRecord(saved)]);
      },
      () => reload?.([targetDate.slice(0, 7)]),
      onNotify,
      `Attendance updated: ${emp.name} (${formatDateDDMMYYYY(targetDate)})`,
      'Failed to update attendance record.',
      `upsert:${emp.id}:${targetDate}`
    ).then((ok) => {
      setSavingCell(false);
      if (ok) setActiveCell(null);
    });
  };

  const inspectedEmp = activeCell ? empOf(db, activeCell.empId) : undefined;
  const inspectedStatus =
    activeCell && inspectedEmp ? dayStatus(db, inspectedEmp, activeCell.date) : null;
  const inspectedShift = inspectedEmp ? shiftOf(db, inspectedEmp) : null;
  const inspectedCalc =
    inspectedStatus?.rec && inspectedShift
      ? calc(inspectedStatus.rec, inspectedShift, db.settings)
      : null;
  const canEditActiveCell = Boolean(
    activeCell && inspectedEmp && canEditAttendance && canMarkEmp(inspectedEmp)
  );
  const activeCellLocked = activeCell ? isMonthLocked(db, activeCell.date) : false;

  const hoverEmp = hoverCell ? empOf(db, hoverCell.empId) : undefined;
  const hoverMatrixCell =
    hoverCell && hoverEmp ? getMatrixCellStatus(db, hoverEmp, hoverCell.date, today) : null;
  const hoverShift = hoverEmp ? shiftOf(db, hoverEmp) : null;
  const hoverRec = hoverMatrixCell?.detail.rec;
  const hoverOt =
    hoverCell && hoverEmp ? resolveEmployeeDateOvertime(db, hoverEmp, hoverCell.date) : null;
  const hoverHasPunch = Boolean(hoverRec?.in && hoverRec?.out);
  const hoverWorkedMin =
    hoverHasPunch && hoverRec && hoverShift ? calc(hoverRec, hoverShift, db.settings).worked : 0;
  const hoverReqMin = hoverEmp ? requiredShiftMinutes(db, hoverEmp) : 0;
  const hoverPerf = performanceFor(hoverWorkedMin, hoverReqMin, hoverHasPunch);
  const hoverPct =
    hoverReqMin > 0 ? Math.min(100, Math.round((hoverWorkedMin / hoverReqMin) * 100)) : 0;
  const hoverPerfLabel =
    hoverPerf.status === 'below'
      ? 'Below Shift'
      : hoverPerf.status === 'complete'
        ? 'Completed'
        : hoverPerf.status === 'overtime'
          ? 'Overtime'
          : 'No Punch';
  const hoverDeltaText = !hoverHasPunch
    ? '-'
    : hoverPerf.extraMin > 0
      ? `+${fmtDur(hoverPerf.extraMin)} overtime`
      : hoverPerf.shortMin > 0
        ? `-${fmtDur(hoverPerf.shortMin)} shortfall`
        : 'On target';
  const hoverStatusBadge = hoverMatrixCell
    ? hoverMatrixCell.detail.rec ||
      hoverMatrixCell.status === 'Absent' ||
      hoverMatrixCell.detail.label !== 'Absent'
      ? hoverMatrixCell.detail.label
      : hoverMatrixCell.status
    : '';

  return (
    <>
      {isMonthLocked(db, activeMonthKey) && (
        <LockedBanner
          month={activeMonthKey}
          onUnlock={(reason) => {
            void persistAttendanceAction(
              () =>
                updateMonthLock(activeMonthKey, {
                  month: activeMonthKey,
                  locked: false,
                  reason,
                }).then(() => undefined),
              reload,
              onNotify,
              `Attendance period unlocked: ${activeMonthKey}`,
              'Failed to unlock attendance period.'
            );
          }}
        />
      )}

      <Card>
        <form className="att-matrix-toolbar" onSubmit={handleApplyFilters}>
          <Fld label="Month">
            <StaffDatePicker
              mode="month"
              size="sm"
              value={draft.month}
              aria-label="Filter by month"
              onChange={(mVal) => {
                if (!mVal) return;
                const [fDate, tDate] = monthRange(`${mVal}-01`);
                updateMatrixFilter({ ...draft, month: mVal, from: fDate, to: tDate });
              }}
            />
          </Fld>
          <Fld label="From Date">
            <StaffDatePicker
              value={draft.from}
              aria-label="From date"
              onChange={(v) => {
                updateMatrixFilter({
                  ...draft,
                  from: v,
                  month: v.slice(0, 7),
                  to: draft.to < v ? v : draft.to,
                });
              }}
            />
          </Fld>
          <Fld label="To Date">
            <StaffDatePicker
              value={draft.to}
              minDate={draft.from}
              aria-label="To date"
              onChange={(v) => {
                updateMatrixFilter({
                  ...draft,
                  to: v,
                  from: draft.from > v ? v : draft.from,
                });
              }}
            />
          </Fld>
          <Fld label="Branch">
            <StaffSelect
              value={draft.branch}
              aria-label="Filter by branch"
              onChange={(v) => updateMatrixFilter({ ...draft, branch: v })}
              options={[
                { value: '', label: 'All branches' },
                ...permittedBranches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </Fld>
          <Fld label="Status">
            <StaffSelect
              value={draft.status}
              aria-label="Filter by attendance status"
              onChange={(v) => updateMatrixFilter({ ...draft, status: v })}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'Present', label: 'Present' },
                { value: 'Absent', label: 'Absent' },
                { value: 'Half-day', label: 'Half-day' },
                { value: 'No Entry', label: 'No Entry' },
              ]}
            />
          </Fld>
          <label className="att-fld att-matrix-search-fld">
            <span>Search</span>
            <div className="att-matrix-search">
              <Icon name="search" size={14} />
              <input
                type="search"
                value={draft.search}
                onChange={(e) => updateMatrixFilter({ ...draft, search: e.target.value })}
                placeholder="Search by ID or name"
                aria-label="Search employees by ID or name"
              />
            </div>
          </label>
          <div className="att-matrix-action-row">
            <div className="att-matrix-actions">
              <button type="submit" className="primary">
                Apply
              </button>
              <button type="button" className="mini att-reset-btn" onClick={handleResetFilters}>
                <Icon name="reset" size={14} /> Reset
              </button>
            </div>
            {matrixCols.control}
          </div>
        </form>

        <div className={`att-matrix-sheet${activeSelected.length > 0 ? ' is-selected' : ''}`}>
          <div className="att-matrix-sheet-head">
            <div className="att-legend-bar" aria-label="Attendance status legend">
              <span className="att-legend-lbl">Legend:</span>
              <span className="att-leg-pill present">
                <strong>X</strong> Present
              </span>
              <span className="att-leg-pill absent">
                <strong>A</strong> Absent
              </span>
              <span className="att-leg-pill half">
                <strong>/</strong> Half-day
              </span>
              <span className="att-leg-pill empty">
                <strong>—</strong> No Entry
              </span>
            </div>

            {canBulkMark && (
              <div className="att-bulk-bar">
                <label className="att-check-all">
                  <input
                    ref={(el) => {
                      if (el) {
                        el.indeterminate =
                          activeSelected.length > 0 && activeSelected.length < markableRowIds.length;
                      }
                    }}
                    type="checkbox"
                    checked={
                      markableRowIds.length > 0 &&
                      markableRowIds.every((id) => activeSelected.includes(id))
                    }
                    onChange={(e) => setSelected(e.target.checked ? markableRowIds : [])}
                  />
                  <span>Select all ({activeSelected.length} selected)</span>
                </label>
                <div className="att-inline att-bulk-controls">
                  <div className="att-bulk-date">
                    <span>Date</span>
                    <StaffDatePicker
                      size="sm"
                      value={bulkDate}
                      onChange={setBulkDate}
                      aria-label="Bulk attendance date"
                    />
                  </div>
                  <button
                    type="button"
                    className="mini att-bulk-btn is-present"
                    disabled={!activeSelected.length || isBulkLocked || bulkSaving}
                    onClick={() => handleBulkMark('Present')}
                  >
                    Mark Present
                  </button>
                  <button
                    type="button"
                    className="mini att-bulk-btn is-absent"
                    disabled={!activeSelected.length || isBulkLocked || bulkSaving}
                    onClick={() => handleBulkMark('Absent')}
                  >
                    Mark Absent
                  </button>
                  <button
                    type="button"
                    className="mini att-bulk-btn is-half"
                    disabled={!activeSelected.length || isBulkLocked || bulkSaving}
                    onClick={() => handleBulkMark('Half-day', 'First-half')}
                  >
                    First Half
                  </button>
                  <button
                    type="button"
                    className="mini att-bulk-btn is-half"
                    disabled={!activeSelected.length || isBulkLocked || bulkSaving}
                    onClick={() => handleBulkMark('Half-day', 'Second-half')}
                  >
                    Second Half
                  </button>
                </div>
              </div>
            )}
          </div>

          <Tbl
            key={`${applied.from}-${applied.to}-${applied.branch}-${applied.status}-${applied.search}-${resetCount}`}
            className={`att-matrix${canEditAttendance ? '' : ' att-matrix-ro'}`}
            head={matrixHead}
            visibleIndices={matrixCols.visibleIndices}
            tableStyle={matrixTableStyle}
            colClassName={(colIdx, label) => {
              if (colIdx >= dateStartIdx) return 'att-mdate-col';
              if (canEditAttendance && colIdx === 0) return 'att-mchk-col';
              if (label === 'Employee') return 'att-mname-col';
              return 'att-mmeta-col';
            }}
            renderHead={(label, colIdx) => {
              if (colIdx < dateStartIdx) return label;
              const isoDate = dates[colIdx - dateStartIdx];
              if (!isoDate) return label;
              const { day, weekday } = formatMatrixDateHeader(isoDate);
              return (
                <span className="att-mdate-hdr" title={label}>
                  <strong>{day}</strong>
                  <small>{weekday}</small>
                </span>
              );
            }}
            empty="No employees match the selected filters."
            rows={filteredEmps.map((e) => {
              const rowPermitted = canEditAttendance && canMarkEmp(e);
              const empPeriod = summary(db, e, applied.from, applied.to);
              const refDate =
                applied.from === applied.to
                  ? applied.from
                  : today >= applied.from && today <= applied.to
                    ? today
                    : applied.to;
              const refDay = dayStatus(db, e, refDate);
              // Do not auto-mark unmarked employees as Absent; only explicit records/leaves/holidays/week-offs carry a status.
              const rowStatusLabel =
                !refDay.rec && refDay.label === 'Absent' ? 'No Entry' : refDay.label;
              const empShift = shiftOf(db, e);
              const empReqMin = requiredShiftMinutes(db, e);
              const dateCells = dates.map((d) => {
                const cell = getMatrixCellStatus(db, e, d, today);
                const isSelectedCell = activeCell?.empId === e.id && activeCell?.date === d;
                const rec = cell.detail.rec;
                const hasPunch = Boolean(rec?.in && rec?.out);
                const perf =
                  cell.tone === 'present' && hasPunch && rec
                    ? performanceFor(calc(rec, empShift, db.settings).worked, empReqMin, true)
                    : null;
                const perfCls = perf && perf.status !== 'none' ? ` att-perf-${perf.status}` : '';
                const isHoverTarget = hoverCell?.empId === e.id && hoverCell?.date === d;
                return (
                  <button
                    key={`${e.id}-${d}`}
                    type="button"
                    className={`att-mcell t-${cell.tone}${perfCls}${isSelectedCell || isHoverTarget ? ' active' : ''}`}
                    onPointerDown={(ev) => {
                      lastPointerTypeRef.current = ev.pointerType || 'mouse';
                    }}
                    onMouseEnter={(ev) => {
                      if (lastPointerTypeRef.current === 'touch') return;
                      clearHoverHideTimer();
                      showHoverForElement(ev.currentTarget, e.id, d, false);
                    }}
                    onMouseLeave={() => {
                      if (lastPointerTypeRef.current === 'touch') return;
                      clearHoverHideTimer();
                      hoverHideTimerRef.current = window.setTimeout(() => {
                        setHoverCell((cur) =>
                          cur?.empId === e.id && cur?.date === d && !cur.touchPreview ? null : cur
                        );
                      }, 60);
                    }}
                    onFocus={(ev) => {
                      if (lastPointerTypeRef.current === 'touch') return;
                      clearHoverHideTimer();
                      showHoverForElement(ev.currentTarget, e.id, d, false);
                    }}
                    onBlur={() => {
                      clearHoverHideTimer();
                      setHoverCell((cur) =>
                        cur?.empId === e.id && cur?.date === d && !cur.touchPreview ? null : cur
                      );
                    }}
                    onClick={(ev) => {
                      if (lastPointerTypeRef.current === 'touch') {
                        const alreadyPreviewing =
                          hoverCell?.empId === e.id &&
                          hoverCell?.date === d &&
                          hoverCell.touchPreview;
                        if (!alreadyPreviewing) {
                          showHoverForElement(ev.currentTarget, e.id, d, true);
                          return;
                        }
                      }
                      setHoverCell(null);
                      openCellDetail(e.id, d);
                    }}
                    aria-label={`${e.name} (${e.code?.trim() || e.id}), ${formatDateDDMMYYYY(d)}: ${cell.status}`}
                  >
                    {!applied.status || cell.status === applied.status ? cell.symbol : ''}
                  </button>
                );
              });
              const baseCells: ReactNode[] = [
                <span
                  key={`${e.id}-emp`}
                  className="att-emp-cell"
                  data-emp-id={e.code?.trim() || e.id}
                >
                  <strong>{e.name}</strong>
                  <span>{e.dept}</span>
                </span>,
                <span key={`${e.id}-branch`} className="att-matrix-text">
                  {branchName(db, e.branchId)}
                </span>,
                <span key={`${e.id}-shift`} className="att-matrix-text">
                  {shiftOf(db, e).name}
                </span>,
                <span key={`${e.id}-status`} className="att-matrix-text">
                  <Badge t={rowStatusLabel} />
                </span>,
                <span key={`${e.id}-hours`} className="att-matrix-text num">
                  {empPeriod.worked > 0 ? hm(empPeriod.worked) : '-'}
                </span>,
                ...dateCells,
              ];
              if (!canEditAttendance) return baseCells;
              return [
                <input
                  key={`${e.id}-chk`}
                  type="checkbox"
                  disabled={!rowPermitted}
                  checked={rowPermitted && activeSelected.includes(e.id)}
                  onChange={() => toggleSelect(e.id)}
                  aria-label={`Select ${e.name}`}
                />,
                ...baseCells,
              ];
            })}
          />
        </div>
      </Card>

      {hoverCell && hoverEmp && hoverMatrixCell && hoverShift && !activeCell && (
        <div
          ref={hoverCardRef}
          className={`att-mhover${hoverCell.touchPreview ? ' is-interactive' : ''}`}
          role="status"
          aria-live="polite"
          style={{ top: hoverCell.top, left: hoverCell.left }}
          onMouseEnter={clearHoverHideTimer}
          onMouseLeave={() => {
            if (!hoverCell.touchPreview) setHoverCell(null);
          }}
        >
          <div className="att-mhover-head">
            <div className="att-mhover-emp">
              <span className="att-mhover-ico">
                <Icon name="daily" size={14} />
              </span>
              <div className="att-mhover-emp-meta">
                <strong>{hoverEmp.name}</strong>
                <span>
                  {hoverEmp.code?.trim() || '-'} • {hoverEmp.dept}
                </span>
              </div>
            </div>
            <Badge t={hoverStatusBadge} />
          </div>

          <div className="att-mhover-sub">
            <span className="att-mhover-date">
              <Icon name="calendarCheck" size={12} />
              <span>
                {formatDateDDMMYYYY(hoverCell.date)} ({DAYS[dow(hoverCell.date)]})
              </span>
            </span>
            <span className={`att-perf-pill ${hoverPerf.status}`}>{hoverPerfLabel}</span>
          </div>

          <div className="att-mhover-prog">
            <div className="att-work-bar" aria-hidden="true">
              <div
                className={`att-work-bar-fill ${hoverPerf.status}`}
                style={{ width: `${hoverHasPunch ? hoverPct : 0}%` }}
              />
            </div>
            <div className="att-work-meta">
              <span>
                {hoverHasPunch
                  ? `${hoverPct}% of ${fmtDur(hoverReqMin)}`
                  : `Target ${fmtDur(hoverReqMin)}`}
              </span>
              <span
                className={`att-work-delta ${hoverPerf.extraMin > 0 ? 'over' : hoverPerf.shortMin > 0 ? 'under' : 'ok'}`}
              >
                {hoverDeltaText}
              </span>
            </div>
          </div>

          <div className="att-mhover-shift">
            <span className="att-mhover-shift-lbl">
              <Icon name="shifts" size={11} /> Shift:
            </span>
            <strong>
              {hoverShift.name} ({hoverShift.start} – {hoverShift.end})
            </strong>
          </div>

          <div className="att-mhover-grid">
            <div>
              <span>Check-in</span>
              <strong>{hoverRec?.in || '-'}</strong>
            </div>
            <div>
              <span>Check-out</span>
              <strong>{hoverRec?.out || '-'}</strong>
            </div>
            <div>
              <span>Actual Hours</span>
              <strong>{hoverHasPunch ? hm(hoverWorkedMin) : '-'}</strong>
            </div>
            <div>
              <span>Target Hours</span>
              <strong>{fmtDur(hoverReqMin)}</strong>
            </div>
          </div>

          <div className="att-mhover-shift">
            <span className="att-mhover-shift-lbl">
              <Icon name="overtime" size={11} /> Overtime:
            </span>
            <strong>
              {hoverOt && hoverOt.minutes > 0
                ? `${hm(hoverOt.minutes)} (${hoverOt.status}${hoverOt.kind === 'req' && hoverOt.requestReason ? ` • ${hoverOt.requestReason}` : ''})`
                : hoverPerf.extraMin > 0
                  ? `+${fmtDur(hoverPerf.extraMin)}`
                  : '0m'}
            </strong>
          </div>

          {hoverCell.touchPreview && (
            <div className="att-mhover-foot">
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const targetEmpId = hoverEmp.id;
                  const targetDate = hoverCell.date;
                  setHoverCell(null);
                  openCellDetail(targetEmpId, targetDate);
                }}
              >
                <Icon name="edit" size={12} /> View / Edit
              </button>
              <button type="button" className="mini" onClick={() => setHoverCell(null)}>
                Close
              </button>
            </div>
          )}
        </div>
      )}

      {activeCell && inspectedEmp && inspectedStatus && inspectedShift && (
        <div
          className="att-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Attendance cell details"
          onClick={() => setActiveCell(null)}
        >
          <div className="att-modal" onClick={(e) => e.stopPropagation()}>
            <div className="att-modal-head">
              <h3>
                {inspectedEmp.name} ({inspectedEmp.code}) — {formatDateDDMMYYYY(activeCell.date)}
              </h3>
              <button
                type="button"
                className="att-modal-close"
                onClick={() => setActiveCell(null)}
                aria-label="Close details"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="att-view-grid">
                <div>
                  <span>Employee ID</span>
                  <strong>{inspectedEmp.code}</strong>
                </div>
                <div>
                  <span>Branch / Dept</span>
                  <strong>
                    {branchName(db, inspectedEmp.branchId)} • {inspectedEmp.dept}
                  </strong>
                </div>
                <div>
                  <span>Shift</span>
                  <strong>
                    {inspectedShift.name} ({inspectedShift.start} – {inspectedShift.end})
                  </strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>
                    <Badge t={inspectedStatus.label} />
                    {inspectedStatus.rec?.halfDayPart
                      ? ` (${inspectedStatus.rec.halfDayPart})`
                      : ''}
                  </strong>
                </div>
                <div>
                  <span>Check-in</span>
                  <strong>{inspectedStatus.rec?.in || '-'}</strong>
                </div>
                <div>
                  <span>Check-out</span>
                  <strong>{inspectedStatus.rec?.out || '-'}</strong>
                </div>
                <div>
                  <span>Working Hours</span>
                  <strong>
                    {inspectedCalc && inspectedStatus.rec?.out ? hm(inspectedCalc.worked) : '-'}
                  </strong>
                </div>
                <div>
                  <span>Remarks</span>
                  <strong>
                    {inspectedStatus.rec?.remarks ||
                      (inspectedStatus.leave ? inspectedStatus.leave.reason : '-')}
                  </strong>
                </div>
              </div>

              {canEditActiveCell && (
                <div className="att-modal-edit">
                  <h4>{inspectedStatus.rec ? 'Correct Attendance' : 'Mark Attendance'}</h4>
                  {activeCellLocked && (
                    <p className="att-note">
                      Month {activeCell.date.slice(0, 7)} is locked. Reopen the month to save
                      changes.
                    </p>
                  )}
                  <div className="att-form">
                    <Fld label="Status">
                      <select
                        value={editForm.statusOverride}
                        disabled={activeCellLocked}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            statusOverride: e.target.value as 'Present' | 'Absent' | 'Half-day',
                          })
                        }
                      >
                        <option value="Present">Present (X)</option>
                        <option value="Half-day">Half-day (/)</option>
                        <option value="Absent">Absent (A)</option>
                      </select>
                    </Fld>
                    {editForm.statusOverride === 'Half-day' && (
                      <Fld label="Half-day">
                        <select
                          value={editForm.halfDayPart}
                          disabled={activeCellLocked}
                          onChange={(e) =>
                            setEditForm({ ...editForm, halfDayPart: e.target.value as HalfDayPart })
                          }
                        >
                          <option value="First-half">First-half</option>
                          <option value="Second-half">Second-half</option>
                        </select>
                      </Fld>
                    )}
                    <Fld label="Check-in">
                      <input
                        type="time"
                        disabled={activeCellLocked || editForm.statusOverride === 'Absent'}
                        value={editForm.in}
                        onChange={(e) => setEditForm({ ...editForm, in: e.target.value })}
                      />
                    </Fld>
                    <Fld label="Check-out">
                      <input
                        type="time"
                        disabled={activeCellLocked || editForm.statusOverride === 'Absent'}
                        value={editForm.out}
                        onChange={(e) => setEditForm({ ...editForm, out: e.target.value })}
                      />
                    </Fld>
                    <Fld label="Break (min)">
                      <input
                        type="number"
                        min={0}
                        disabled={activeCellLocked}
                        value={editForm.breakMin}
                        onChange={(e) =>
                          setEditForm({ ...editForm, breakMin: Number(e.target.value) })
                        }
                      />
                    </Fld>
                    <Fld label="Remarks">
                      <input
                        disabled={activeCellLocked}
                        value={editForm.remarks}
                        onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                        placeholder="Notes"
                      />
                    </Fld>
                    <Fld label={inspectedStatus.rec ? 'Correction reason *' : 'Reason'}>
                      <input
                        disabled={activeCellLocked}
                        value={editForm.reason}
                        onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                        placeholder="Why was this updated?"
                      />
                    </Fld>
                  </div>
                </div>
              )}
            </div>
            <div className="att-modal-foot">
              <button type="button" className="mini" onClick={() => setActiveCell(null)}>
                Close
              </button>
              {canEditActiveCell && (
                <button
                  type="button"
                  className="primary"
                  disabled={
                    savingCell ||
                    activeCellLocked ||
                    Boolean(inspectedStatus.rec && !editForm.reason.trim())
                  }
                  onClick={saveCellCorrection}
                >
                  {savingCell ? 'Saving...' : 'Save Attendance'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- 3. tracking ---------- */
export function Tracking({ db }: ViewProps): ReactNode {
  const [from, setFrom] = useState(addDays(todayStr(), -6));
  const [to, setTo] = useState(todayStr());
  const [emp, setEmp] = useState('');
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);

  const needle = search.trim().toLowerCase();
  const rows = db.records
    .filter((r) => r.date >= from && r.date <= to && (!emp || r.empId === emp))
    .sort((a, b) => b.date.localeCompare(a.date) || (a.in || '').localeCompare(b.in || ''))
    .flatMap((r) => {
      const e = empOf(db, r.empId);
      if (!e) return [];
      if (
        needle &&
        !e.name.toLowerCase().includes(needle) &&
        !(e.code || '').toLowerCase().includes(needle)
      )
        return [];
      const sh = shiftOf(db, e);
      return [{ r, e, sh, c: calc(r, sh, db.settings), s: dayStatus(db, e, r.date) }];
    })
    .filter((x) => !onlyMissing || x.c.missingIn || x.c.missingOut);

  const trackingHead = [
    'Employee ID',
    'Employee',
    'Attendance Date',
    'Status',
    'Check-in',
    'Check-out',
    'Break Duration',
    'Worked Hours',
    'Late Arrival',
    'Early Departure',
    'Extra Hours',
    'Flags',
  ];
  const trackingCols = useTableColumns('tracking-hours', trackingHead, { required: ['Employee'] });

  /* Summary stat cards temporarily commented out
  const sum = (k: 'worked' | 'late' | 'early' | 'ot') => rows.reduce((a, x) => a + x.c[k], 0);
  const totalBreak = rows.reduce((a, x) => a + x.r.breakMin, 0);
  const missingPunches = rows.filter(x => x.c.missingIn || x.c.missingOut).length;
  */

  return (
    <>
      {/* Summary stat cards temporarily commented out
      <div className="att-stats">
        <Stat label="Total working hours" value={hm(sum('worked'))} icon={<Icon name="overtime" size={18} />} />
        <Stat label="Total break time" value={hm(totalBreak)} tone="info" icon={<Icon name="shifts" size={18} />} />
        <Stat label="Late time" value={fmtDur(sum('late'))} tone="warn" icon={<Icon name="tracking" size={18} />} />
        <Stat label="Early departure" value={fmtDur(sum('early'))} tone="bad" icon={<Icon name="close" size={18} />} />
        <Stat label="Extra working hours" value={hm(sum('ot'))} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label="Missing punches" value={missingPunches} tone={missingPunches ? 'bad' : ''} icon={<Icon name="listAlert" size={18} />} />
      </div>
      */}

      <Card title="Working hours, breaks & punctuality" right={trackingCols.control}>
        <div className="att-form compact" style={{ marginBottom: 12 }}>
          <Fld label="From">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Fld>
          <Fld label="To">
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Fld>
          <Fld label="Employee">
            <EmpSelect all db={db} value={emp} onChange={setEmp} />
          </Fld>
          <Fld label="Search">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID or name"
              aria-label="Search tracking by employee ID or name"
            />
          </Fld>
          <label className="att-check-all" style={{ minHeight: 36, alignSelf: 'flex-end' }}>
            <input
              type="checkbox"
              checked={onlyMissing}
              onChange={(e) => setOnlyMissing(e.target.checked)}
            />
            <span>Missing punch only</span>
          </label>
        </div>
        <div className="att-tracking">
          <Tbl
            resizable
            resizeKey="washdoor_att_tracking_col_widths"
            head={trackingHead}
            visibleIndices={trackingCols.visibleIndices}
            empty="No attendance in this range."
            rows={rows.map(({ r, e, c, s }) => {
              const flag = c.missingIn ? (
                <Badge t="Missing In" />
              ) : c.missingOut ? (
                <Badge t="Missing Out" />
              ) : (
                <Badge t="Complete" />
              );
              return [
                <span key={`${r.id}-code`} style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {e.code?.trim() || '-'}
                </span>,
                <span key={`${r.id}-name`}>{e.name}</span>,
                r.date,
                <Badge key={`${r.id}-status`} t={s.label} />,
                r.in || '-',
                r.out || '-',
                `${r.breakMin}m`,
                r.out ? hm(c.worked) : '-',
                fmtDur(c.late),
                fmtDur(c.early),
                hm(c.ot),
                flag,
              ];
            })}
          />
        </div>
      </Card>
    </>
  );
}

/* ---------- 4. shifts (assignment only; configuration lives in Payroll) ---------- */
export function Shifts({ db, onNotify, reload }: ViewProps): ReactNode {
  const [effDate, setEffDate] = useState(todayStr());
  const assignHead = ['Employee', 'Department', 'Branch', 'Current shift', 'Change to'];
  const assignCols = useTableColumns('shifts-assign', assignHead);

  return (
    <>
      <Card
        title="Assign shifts to employees"
        icon={<Icon name="shifts" size={16} />}
        right={
          <div className="att-inline att-shifts-toolbar">
            <span className="att-count-pill">{db.employees.length} employees</span>
            <label className="att-inline-date-fld">
              <span>Effective date</span>
              <input type="date" value={effDate} onChange={(e) => setEffDate(e.target.value)} />
            </label>
            {assignCols.control}
          </div>
        }
      >
        <Tbl
          resizable
          resizeKey="washdoor_att_shifts_col_widths"
          head={assignHead}
          visibleIndices={assignCols.visibleIndices}
          rows={db.employees.map((e) => [
            e.name,
            e.dept,
            branchName(db, e.branchId),
            shiftOf(db, e)?.name ?? '-',
            <select
              key={e.id}
              value={e.shiftId}
              onChange={(ev) => {
                const nextId = ev.target.value;
                if (nextId === e.shiftId) return;
                const oldSh = shiftOf(db, e);
                const newSh = db.shifts.find((s) => s.id === nextId);
                void persistAttendanceAction(
                  () =>
                    createShiftChange({
                      employeeId: e.id,
                      toShiftId: nextId,
                      effectiveDate: effDate,
                    }).then(() => undefined),
                  reload,
                  onNotify,
                  `Shift changed: ${e.name} (${oldSh?.name ?? '-'} -> ${newSh?.name ?? ''}, eff. ${effDate})`,
                  'Failed to update shift assignment.'
                );
              }}
            >
              {db.shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.start}-{s.end})
                </option>
              ))}
            </select>,
          ])}
        />
      </Card>
    </>
  );
}

/* ---------- 5. leave ---------- */
export function Leaves({ db, onNotify, reload }: ViewProps): ReactNode {
  const t = todayStr();
  const [f, setF] = useState({ empId: '', typeId: '', from: t, to: t, reason: '' });
  const [statusFilter, setStatusFilter] = useState('');
  const [rejectId, setRejectId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [lt, setLt] = useState({ name: '', days: 10, isPaid: true, carryForward: 2 });
  const selectedEmpId = f.empId || db.employees[0]?.id || '';
  const selectedTypeId = f.typeId || db.leaveTypes[0]?.id || '';

  const used = (empId: string, typeId: string): number =>
    db.leaves
      .filter((l) => l.empId === empId && l.typeId === typeId && l.status === 'Approved')
      .reduce((a, l) => a + dayCount(l.from, l.to), 0);
  const filteredLeaves = db.leaves.filter((l) => !statusFilter || l.status === statusFilter);
  const leaveAppsHead = [
    'Employee',
    'Type',
    'Payroll',
    'Dates',
    'Days',
    'Reason',
    'Status',
    'Decision Note',
    'Action',
  ];
  const leaveAppsCols = useTableColumns('leaves-history', leaveAppsHead);
  const leaveBalHead = [
    'Employee',
    ...db.leaveTypes.map((x) => `${x.name} (${x.isPaid ? 'Paid' : 'Unpaid'})`),
  ];
  const leaveBalCols = useTableColumns('leaves-balance', leaveBalHead);
  const leaveTypesHead = ['Leave type', 'Payroll', 'Days / year', 'Carry forward', ''];
  const leaveTypesCols = useTableColumns('leaves-types', leaveTypesHead);

  return (
    <>
      <Card title="Apply for leave">
        <div className="att-form">
          <Fld label="Employee">
            <EmpSelect db={db} value={selectedEmpId} onChange={(v) => setF({ ...f, empId: v })} />
          </Fld>
          <Fld label="Leave type">
            <select value={selectedTypeId} onChange={(e) => setF({ ...f, typeId: e.target.value })}>
              {db.leaveTypes.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({x.isPaid ? 'Paid' : 'Unpaid'})
                </option>
              ))}
            </select>
          </Fld>
          <Fld label="From">
            <input
              type="date"
              value={f.from}
              onChange={(e) => setF({ ...f, from: e.target.value })}
            />
          </Fld>
          <Fld label="To">
            <input
              type="date"
              min={f.from}
              value={f.to}
              onChange={(e) => setF({ ...f, to: e.target.value })}
            />
          </Fld>
          <Fld label="Reason">
            <input
              value={f.reason}
              onChange={(e) => setF({ ...f, reason: e.target.value })}
              placeholder="Reason for leave"
            />
          </Fld>
          <button
            type="button"
            className="primary"
            disabled={!selectedEmpId || !selectedTypeId || f.to < f.from}
            onClick={() => {
              void persistAttendanceAction(
                () =>
                  createLeave({
                    employeeId: selectedEmpId,
                    leaveTypeId: selectedTypeId,
                    fromDate: f.from,
                    toDate: f.to,
                    reason: f.reason.trim(),
                  }).then(() => undefined),
                reload,
                onNotify,
                `Leave applied: ${nameOf(db, selectedEmpId)} (${f.from} to ${f.to})`,
                'Failed to submit leave request.'
              ).then((ok) => {
                if (ok) setF({ ...f, reason: '' });
              });
            }}
          >
            Submit request
          </button>
        </div>
      </Card>

      {rejectId && (
        <Card
          title={`Reject leave request: ${nameOf(db, db.leaves.find((l) => l.id === rejectId)?.empId ?? '')}`}
        >
          <div className="att-form">
            <Fld label="Rejection reason *">
              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Staff shortage, peak day..."
              />
            </Fld>
            <button
              type="button"
              className="primary"
              disabled={!rejectReason.trim()}
              onClick={() => {
                const lv = db.leaves.find((l) => l.id === rejectId);
                void persistAttendanceAction(
                  () =>
                    decideLeave(rejectId, { status: 'Rejected', reason: rejectReason.trim() }).then(
                      () => undefined
                    ),
                  reload,
                  onNotify,
                  `Leave rejected: ${nameOf(db, lv?.empId ?? '')}`,
                  'Failed to reject leave request.'
                ).then((ok) => {
                  if (ok) {
                    setRejectId('');
                    setRejectReason('');
                  }
                });
              }}
            >
              Confirm Rejection
            </button>
            <button
              type="button"
              className="mini"
              onClick={() => {
                setRejectId('');
                setRejectReason('');
              }}
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      <Card
        title="Leave applications & history"
        right={
          <div className="att-inline">
            {leaveAppsCols.control}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter leave requests by status"
            >
              <option value="">All statuses</option>
              {['Pending', 'Approved', 'Rejected'].map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        }
      >
        <Tbl
          resizable
          resizeKey="washdoor_att_leaves_history_col_widths"
          head={leaveAppsHead}
          visibleIndices={leaveAppsCols.visibleIndices}
          empty="No leave requests match this filter."
          rows={filteredLeaves.map((l) => {
            const ltObj = db.leaveTypes.find((x) => x.id === l.typeId);
            return [
              nameOf(db, l.empId),
              ltObj?.name ?? '-',
              <Badge t={ltObj?.isPaid === false ? 'Unpaid' : 'Paid'} />,
              `${l.from} to ${l.to}`,
              dayCount(l.from, l.to),
              l.reason || '-',
              <Badge t={l.status} />,
              l.decisionReason || (l.decidedAt ? `Decided ${l.decidedAt}` : '-'),
              l.status === 'Pending' ? (
                <Approve
                  onOk={() => {
                    void persistAttendanceAction(
                      () =>
                        decideLeave(l.id, {
                          status: 'Approved',
                          reason: 'Approved by manager',
                        }).then(() => undefined),
                      reload,
                      onNotify,
                      `Leave approved: ${nameOf(db, l.empId)}`,
                      'Failed to approve leave request.'
                    );
                  }}
                  onNo={() => {
                    setRejectId(l.id);
                    setRejectReason('');
                  }}
                />
              ) : (
                '-'
              ),
            ];
          })}
        />
      </Card>

      <Card title="Leave balance (remaining / yearly quota)" right={leaveBalCols.control}>
        <Tbl
          resizable
          resizeKey="washdoor_att_leaves_balance_col_widths"
          head={leaveBalHead}
          visibleIndices={leaveBalCols.visibleIndices}
          rows={db.employees.map((e) => [
            e.name,
            ...db.leaveTypes.map((x) => `${x.days - used(e.id, x.id)} / ${x.days}`),
          ])}
        />
      </Card>

      <Card title="Leave types & policy" right={leaveTypesCols.control}>
        <div className="att-form">
          <Fld label="Leave type">
            <input
              value={lt.name}
              onChange={(e) => setLt({ ...lt, name: e.target.value })}
              placeholder="e.g. Maternity Leave"
            />
          </Fld>
          <Fld label="Days / year">
            <input
              type="number"
              min={1}
              value={lt.days}
              onChange={(e) => setLt({ ...lt, days: Number(e.target.value) })}
            />
          </Fld>
          <Fld label="Carry forward">
            <input
              type="number"
              min={0}
              value={lt.carryForward}
              onChange={(e) => setLt({ ...lt, carryForward: Number(e.target.value) })}
            />
          </Fld>
          <Fld label="Payroll impact">
            <select
              value={lt.isPaid ? 'paid' : 'unpaid'}
              onChange={(e) => setLt({ ...lt, isPaid: e.target.value === 'paid' })}
            >
              <option value="paid">Paid Leave</option>
              <option value="unpaid">Unpaid Leave (Deducted)</option>
            </select>
          </Fld>
          <button
            type="button"
            className="primary"
            disabled={!lt.name.trim()}
            onClick={() => {
              void persistAttendanceAction(
                () =>
                  createLeaveType({
                    name: lt.name.trim(),
                    annualDays: lt.days,
                    isPaid: lt.isPaid,
                    carryForwardDays: lt.carryForward,
                  }).then(() => undefined),
                reload,
                onNotify,
                `Leave type added: ${lt.name.trim()}`,
                'Failed to add leave type.'
              ).then((ok) => {
                if (ok) setLt({ name: '', days: 10, isPaid: true, carryForward: 2 });
              });
            }}
          >
            Add leave type
          </button>
        </div>
        <Tbl
          resizable
          resizeKey="washdoor_att_leaves_types_col_widths"
          head={leaveTypesHead}
          visibleIndices={leaveTypesCols.visibleIndices}
          rows={db.leaveTypes.map((x) => [
            x.name,
            <Badge t={x.isPaid ? 'Paid' : 'Unpaid'} />,
            x.days,
            `${x.carryForward} days`,
            '-',
          ])}
        />
      </Card>
    </>
  );
}
