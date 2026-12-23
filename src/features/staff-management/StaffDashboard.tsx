import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  bulkMarkAttendance,
  getAttendanceDashboard,
  updateMonthLock,
  type DashboardSummaryDto,
} from '@/services/attendanceApiService';
import type { AttendanceDb, ViewProps } from '../attendance/attendance.types';
import {
  DAYS,
  addDays,
  branchName,
  dateOf,
  dayStatus,
  dow,
  isMonthLocked,
  persistAttendanceAction,
  range,
  shiftOf,
  todayStr,
} from '../attendance/attendanceEngine';
import { Badge, Card, Fld, Icon, LockedBanner, ProgressRing, Stat, Tbl } from '../attendance/attendanceUi';
import { useTableColumns } from '../attendance/attendanceColumns';
import { useStaff } from './staffStore';
import { useOrg } from './orgStore';
import StaffSelect from './StaffSelect';
import StaffExportBar from './StaffExportBar';
import { useStaffPrefs } from './staffPrefs';

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const initials = (name: string): string =>
  name.split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';

const pad2 = (n: number): string => String(Math.max(0, n)).padStart(2, '0');

const norm = (value?: string): string => (value ?? '').trim().toLowerCase();

function computeAxisTicks(maxValue: number): { yMax: number; ticks: number[] } {
  const safeMax = Math.max(1, maxValue);
  let step = 1;
  if (safeMax > 40) step = Math.ceil(safeMax / 4 / 5) * 5;
  else if (safeMax > 16) step = Math.ceil(safeMax / 4 / 2) * 2;
  else if (safeMax > 8) step = Math.ceil(safeMax / 4);
  else if (safeMax > 4) step = 2;
  const yMax = Math.max(step, Math.ceil(safeMax / step) * step);
  const ticks: number[] = [];
  for (let v = yMax; v >= 0; v -= step) {
    ticks.push(v);
  }
  if (ticks[ticks.length - 1] !== 0) ticks.push(0);
  return { yMax, ticks };
}

function progressTone(pct: number, total: number): string {
  if (total === 0) return 'is-empty';
  if (pct >= 80) return 'is-ok';
  if (pct >= 50) return 'is-brand';
  if (pct > 0) return 'is-warn';
  return 'is-bad';
}

export default function StaffDashboard({
  attDb,
  onNotify,
  reload,
}: {
  attDb: AttendanceDb;
  onNotify?: ViewProps['onNotify'];
  reload?: ViewProps['reload'];
}): ReactNode {
  const { staff } = useStaff();
  const { stores } = useOrg();
  const { dateLocale, t } = useStaffPrefs();
  const today = todayStr();

  const [branch, setBranch] = useState('');
  const [dept, setDept] = useState('');
  const [apiSummary, setApiSummary] = useState<DashboardSummaryDto | null>(null);
  const [hoveredWeeklyDay, setHoveredWeeklyDay] = useState<string | null>(null);
  const [hoveredLateDay, setHoveredLateDay] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  // Team directory local filters
  const [dirSearch, setDirSearch] = useState('');
  const [dirDept, setDirDept] = useState('');
  const [dirBranch, setDirBranch] = useState('');
  const [dirShift, setDirShift] = useState('');

  useEffect(() => {
    let active = true;
    getAttendanceDashboard(today)
      .then(res => {
        if (active) setApiSummary(res);
      })
      .catch(() => {
        /* fallback display uses loaded employee/record counts below if dashboard fails */
      });
    return () => {
      active = false;
    };
  }, [today, attDb.records, attDb.leaves, attDb.regs, attDb.otRequests]);

  const roster = staff ?? [];
  const deptOptions = [...new Set([
    ...roster.map(e => e.dept).filter(Boolean),
    ...attDb.employees.map(e => e.dept).filter(Boolean),
  ])].sort((a, b) => a.localeCompare(b));
  const branchList = stores && stores.length > 0 ? stores : attDb.branches;

  const filteredStaff = roster.filter(
    e => (!branch || norm(e.branchId) === norm(branch)) && (!dept || norm(e.dept) === norm(dept)),
  );
  const filteredAttEmps = attDb.employees.filter(
    e => (!branch || norm(e.branchId) === norm(branch)) && (!dept || norm(e.dept) === norm(dept)),
  );

  const resolveBranchLabel = (branchId?: string): string => {
    if (!branchId) return '-';
    return stores?.find(st => norm(st.id) === norm(branchId))?.name ?? branchName(attDb, branchId);
  };

  const rows = filteredStaff.map(e => {
    const attEmp = attDb.employees.find(x => x.id === e.id || (e.code && x.code === e.code));
    const st = attEmp ? dayStatus(attDb, attEmp, today) : undefined;
    const label = st ? (!st.rec && st.label === 'Absent' ? 'Not marked' : st.label) : 'Not marked';
    const sh = attEmp ? shiftOf(attDb, attEmp) : attDb.shifts.find(s => s.id === e.shiftId);
    const checkIn = st?.rec?.in || '-';
    const punchStatus = st?.rec?.in ? (st.rec.out ? 'Checked Out' : 'Checked In') : 'Not Checked In';
    return {
      e,
      attEmp,
      st,
      label,
      checkIn,
      punchStatus,
      shiftId: sh?.id ?? e.shiftId ?? '',
      shiftLabel: sh ? `${sh.name} (${sh.start}-${sh.end})` : '-',
      branchLabel: resolveBranchLabel(e.branchId),
    };
  });

  const attStates = filteredAttEmps.map(e => ({ e, s: dayStatus(attDb, e, today) }));
  const countAtt = (...labels: string[]): number => attStates.filter(x => labels.includes(x.s.label)).length;

  const hasSyncedRoster = attDb.employees.length > 0;
  const isUnfiltered = !branch && !dept;
  const total = filteredStaff.length || filteredAttEmps.length;
  const presentCount = hasSyncedRoster || !(isUnfiltered && apiSummary)
    ? (attStates.length ? countAtt(...PRESENT) : rows.filter(r => PRESENT.includes(r.label)).length)
    : apiSummary.presentCount;
  const halfDayCount = attStates.length ? countAtt('Half-day') : rows.filter(r => r.label === 'Half-day').length;
  const absentCount = hasSyncedRoster || !(isUnfiltered && apiSummary)
    ? (attStates.length ? countAtt('Absent') : rows.filter(r => r.label === 'Absent').length)
    : apiSummary.absentCount;
  const onLeaveCount = hasSyncedRoster || !(isUnfiltered && apiSummary)
    ? (attStates.length ? countAtt('Leave') : rows.filter(r => r.label === 'Leave').length)
    : apiSummary.onLeaveCount;
  const pct = total ? ((presentCount + halfDayCount * 0.5) / total) * 100 : 0;

  const weekDays = range(addDays(today, -6), today);
  const trend = weekDays.map(d => {
    let onTime = 0;
    let late = 0;
    let halfDay = 0;
    let holidayWork = 0;
    let leave = 0;
    let absent = 0;
    let offOrHoliday = 0;
    const lateNames: string[] = [];

    filteredAttEmps.forEach(emp => {
      const st = dayStatus(attDb, emp, d);
      if (st.label === 'Present') onTime += 1;
      else if (st.label === 'Late') {
        late += 1;
        lateNames.push(emp.name);
      } else if (st.label === 'Half-day') halfDay += 1;
      else if (st.label === 'Worked on Holiday') holidayWork += 1;
      else if (st.label === 'Leave') leave += 1;
      else if (st.label === 'Holiday' || st.label === 'Week Off') offOrHoliday += 1;
      else absent += 1;
    });

    const present = onTime + late + halfDay + holidayWork;
    const rate = filteredAttEmps.length > 0 ? Math.round(((present - halfDay * 0.5) / filteredAttEmps.length) * 100) : 0;
    const dt = dateOf(d);
    return {
      d,
      dayName: DAYS[dow(d)],
      shortDate: dt.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short' }),
      fullDate: dt.toLocaleDateString(dateLocale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
      isToday: d === today,
      present,
      onTime,
      late,
      halfDay,
      holidayWork,
      leave,
      absent,
      offOrHoliday,
      rate,
      lateNames,
    };
  });

  const maxWeeklyPresent = Math.max(1, filteredAttEmps.length || total, ...trend.map(item => item.present));
  const weeklyAxis = computeAxisTicks(maxWeeklyPresent);
  const maxLateVal = Math.max(1, ...trend.map(item => item.late));
  const lateAxis = computeAxisTicks(maxLateVal);
  const totalWeeklyLate = trend.reduce((sum, item) => sum + item.late, 0);

  // Separate today's holiday from strictly upcoming (> today) holidays
  const todayHoliday = attDb.holidays.find(h => h.date === today);
  const upcomingHolidays = attDb.holidays
    .filter(h => h.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  const unlockMonth = (monthKey: string, reason: string): void => {
    if (!reload) return;
    void persistAttendanceAction(
      () => updateMonthLock(monthKey, { month: monthKey, locked: false, reason }).then(() => undefined),
      reload,
      onNotify,
      `Attendance period unlocked: ${monthKey}`,
      'Failed to unlock attendance period.',
    );
  };

  const summary = (items: typeof rows): { total: number; present: number } => ({
    total: items.length,
    present: items.filter(r => PRESENT.includes(r.label) || r.label === 'Half-day').length,
  });

  const deptSummaryList = (dept ? deptOptions.filter(d => norm(d) === norm(dept)) : deptOptions)
    .map(d => ({
      name: d,
      ...summary(rows.filter(r => norm(r.e.dept) === norm(d))),
    }))
    .sort((a, b) => Number(b.total > 0) - Number(a.total) || b.total - a.total);

  const branchSummaryList = (branch ? branchList.filter(b => norm(b.id) === norm(branch)) : branchList)
    .map(b => ({
      id: b.id,
      name: b.name,
      ...summary(rows.filter(r => norm(r.e.branchId) === norm(b.id))),
    }))
    .filter(b => !dept || b.total > 0)
    .sort((a, b) => Number(b.total > 0) - Number(a.total) || b.total - a.total);

  const shiftOptions = attDb.shifts.map(s => ({ value: s.id, label: `${s.name} (${s.start}-${s.end})` }));

  const directoryRows = rows.filter(r => {
    if (dirDept && norm(r.e.dept) !== norm(dirDept)) return false;
    if (dirBranch && norm(r.e.branchId) !== norm(dirBranch)) return false;
    if (dirShift && norm(r.shiftId) !== norm(dirShift)) return false;
    if (dirSearch.trim()) {
      const needle = dirSearch.trim().toLowerCase();
      const hay = `${r.e.name} ${r.e.code} ${r.e.dept} ${r.branchLabel}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const hasDirFilter = Boolean(dirSearch.trim() || dirDept || dirBranch || dirShift);

  const dirHead = [
    t('staff_col_employee', 'Employee'),
    t('staff_col_department', 'Department'),
    t('staff_col_branch', 'Branch'),
    t('staff_nav_shifts', 'Shift'),
    t('staff_col_checkin', 'Check-in'),
    t('staff_col_status', 'Status'),
    t('staff_col_today', 'Today'),
  ];
  const dirCols = useTableColumns('staff-dash-directory', dirHead, {
    required: [t('staff_col_employee', 'Employee')],
    adaptivePopover: true,
  });

  const exportAllRows: (string | number)[][] = directoryRows.map(r => [
    `${r.e.name} (${r.e.code})`,
    r.e.dept || '-',
    r.branchLabel,
    r.shiftLabel,
    r.checkIn,
    r.punchStatus,
    r.label,
  ]);

  const daysUntilLabel = (isoDate: string): string => {
    const diff = Math.round((dateOf(isoDate).getTime() - dateOf(today).getTime()) / 86400000);
    if (diff === 1) return 'Tomorrow';
    return `In ${diff} days`;
  };

  const monthLocked = isMonthLocked(attDb, today);

  const handleMarkAllPresent = (): void => {
    if (markingAll || !reload) return;
    if (monthLocked) {
      onNotify?.(`Month ${today.slice(0, 7)} is locked.`);
      return;
    }
    const eligibleIds = filteredAttEmps.map(e => e.id).filter(Boolean);
    if (!eligibleIds.length) {
      onNotify?.('No employees available to mark present.');
      return;
    }
    setMarkingAll(true);
    void persistAttendanceAction(
      () =>
        bulkMarkAttendance({
          date: today,
          employeeIds: eligibleIds,
          status: 'Present',
          remarks: 'Marked all present from dashboard',
        }).then(() => undefined),
      () => reload([today.slice(0, 7)]),
      onNotify,
      `Marked ${eligibleIds.length} employee(s) as Present on ${today}`,
      'Failed to mark employees as present.',
      `dash-mark-all:${today}:${branch}:${dept}`,
    ).finally(() => {
      setMarkingAll(false);
    });
  };

  return (
    <>
      {monthLocked && (
        <LockedBanner month={today.slice(0, 7)} onUnlock={reason => unlockMonth(today.slice(0, 7), reason)} />
      )}

      <div className="att-filter-bar staff-dash-toolbar">
        <div className="staff-dash-filters">
          <Fld label={t('staff_branch', 'Branch')}>
            <StaffSelect
              value={branch}
              onChange={setBranch}
              options={[
                { value: '', label: t('staff_all_branches', 'All branches') },
                ...branchList.map(b => ({ value: b.id, label: b.name })),
              ]}
              aria-label="Filter dashboard by branch"
            />
          </Fld>
          <Fld label={t('staff_department', 'Department')}>
            <StaffSelect
              value={dept}
              onChange={setDept}
              options={[
                { value: '', label: t('staff_all_depts', 'All departments') },
                ...deptOptions.map(d => ({ value: d, label: d })),
              ]}
              aria-label="Filter dashboard by department"
            />
          </Fld>
          {(branch || dept) && (
            <button
              type="button"
              className="mini staff-dash-reset"
              onClick={() => { setBranch(''); setDept(''); }}
            >
              <Icon name="reset" size={13} />
              <span>{t('staff_clear', 'Clear')}</span>
            </button>
          )}
        </div>
        <div className="staff-dash-actions">
          <button
            type="button"
            className="primary staff-mark-all-btn"
            onClick={handleMarkAllPresent}
            disabled={markingAll || monthLocked || filteredAttEmps.length === 0}
          >
            <Icon name="check" size={15} />
            <span>{markingAll ? 'Marking...' : 'Mark All Present'}</span>
          </button>
        </div>
      </div>

      <div className="att-stats att-stats-5 staff-dash-kpis">
        <Stat label={t('staff_total_staff', 'Total Staff')} value={pad2(total)} icon={<Icon name="daily" size={18} />} />
        <Stat label={t('staff_present_today', 'Present Today')} value={pad2(presentCount)} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_absent_today', 'Absent Today')} value={pad2(absentCount)} tone="bad" icon={<Icon name="close" size={18} />} />
        <Stat label={t('staff_on_leave', 'On Leave')} value={pad2(onLeaveCount)} tone="info" icon={<Icon name="plane" size={18} />} />
        <ProgressRing percent={pct} label={t('staff_attendance', 'Attendance')} />
      </div>

      <div className="att-grid2">
        <Card
          title="Weekly attendance chart (7 days)"
          icon={<Icon name="reports" size={16} />}
          right={
            <span className="staff-chart-legend" title="Daily count of employees marked Present, Late, Half-day, or Worked on Holiday">
              <i className="dot brand" />
              <span>Present / day ({filteredAttEmps.length || total} staff)</span>
            </span>
          }
        >
          <div className="staff-chart-wrap" onMouseLeave={() => setHoveredWeeklyDay(null)}>
            <div className="staff-chart-yaxis" aria-hidden="true">
              {weeklyAxis.ticks.map(tick => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
            <div className="staff-chart-plot">
              <div className="staff-chart-grid" aria-hidden="true">
                {weeklyAxis.ticks.map(tick => (
                  <div key={tick} className="staff-chart-gridline" />
                ))}
              </div>
              <div className="att-bars staff-chart-bars">
                {trend.map(item => {
                  const pctH = Math.min(100, (item.present / weeklyAxis.yMax) * 100);
                  const isActive = hoveredWeeklyDay === item.d;
                  return (
                    <div
                      key={item.d}
                      className={`bar${item.isToday ? ' is-today' : ''}${isActive ? ' is-active' : ''}`}
                      tabIndex={0}
                      role="group"
                      aria-label={`${item.fullDate}: ${item.present} present of ${filteredAttEmps.length || total}`}
                      onMouseEnter={() => setHoveredWeeklyDay(item.d)}
                      onFocus={() => setHoveredWeeklyDay(item.d)}
                      onBlur={() => setHoveredWeeklyDay(prev => (prev === item.d ? null : prev))}
                    >
                      <div className="bar-track">
                        <small className={item.present === 0 ? 'is-zero' : ''}>{item.present}</small>
                        <i className={item.present === 0 ? 'zero' : ''} style={{ height: item.present === 0 ? '3px' : `${pctH}%` }} />
                      </div>
                      <em className="staff-bar-lbl">
                        <b>{item.dayName}</b>
                        <span>{item.isToday ? 'Today' : item.shortDate}</span>
                      </em>
                      {isActive && (
                        <div className="staff-chart-tip" role="tooltip">
                          <div className="staff-chart-tip-head">
                            <strong>{item.fullDate}</strong>
                            <span>{item.rate}%</span>
                          </div>
                          <div className="staff-chart-tip-grid">
                            <span>Present total</span><b>{item.present} / {filteredAttEmps.length || total}</b>
                            <span>On time</span><b>{item.onTime}</b>
                            <span>Late</span><b>{item.late}</b>
                            <span>Half-day</span><b>{item.halfDay}</b>
                            {item.holidayWork > 0 && <><span>Holiday work</span><b>{item.holidayWork}</b></>}
                            <span>On leave</span><b>{item.leave}</b>
                            {item.offOrHoliday > 0 && <><span>Holiday / Off</span><b>{item.offOrHoliday}</b></>}
                            {item.absent > 0 && <><span>Absent / Unmarked</span><b>{item.absent}</b></>}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>

        <Card
          title="Late arrival trend (7 days)"
          icon={<Icon name="overtime" size={16} />}
          right={
            <span className="staff-chart-legend">
              <i className="dot warn" />
              <span>{totalWeeklyLate} late in 7 days</span>
            </span>
          }
        >
          <div className="staff-chart-wrap" onMouseLeave={() => setHoveredLateDay(null)}>
            <div className="staff-chart-yaxis" aria-hidden="true">
              {lateAxis.ticks.map(tick => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
            <div className="staff-chart-plot">
              <div className="staff-chart-grid" aria-hidden="true">
                {lateAxis.ticks.map(tick => (
                  <div key={tick} className="staff-chart-gridline" />
                ))}
              </div>
              <div className="att-bars staff-chart-bars">
                {trend.map(item => {
                  const pctH = Math.min(100, (item.late / lateAxis.yMax) * 100);
                  const isActive = hoveredLateDay === item.d;
                  return (
                    <div
                      key={item.d}
                      className={`bar${item.isToday ? ' is-today' : ''}${isActive ? ' is-active' : ''}`}
                      tabIndex={0}
                      role="group"
                      aria-label={`${item.fullDate}: ${item.late} late arrivals`}
                      onMouseEnter={() => setHoveredLateDay(item.d)}
                      onFocus={() => setHoveredLateDay(item.d)}
                      onBlur={() => setHoveredLateDay(prev => (prev === item.d ? null : prev))}
                    >
                      <div className="bar-track">
                        <small className={item.late === 0 ? 'is-zero' : ''}>{item.late}</small>
                        <i className={item.late === 0 ? 'zero' : 'warn-bar'} style={{ height: item.late === 0 ? '3px' : `${pctH}%` }} />
                      </div>
                      <em className="staff-bar-lbl">
                        <b>{item.dayName}</b>
                        <span>{item.isToday ? 'Today' : item.shortDate}</span>
                      </em>
                      {isActive && (
                        <div className="staff-chart-tip" role="tooltip">
                          <div className="staff-chart-tip-head">
                            <strong>{item.fullDate}</strong>
                            <span>{item.late} late</span>
                          </div>
                          {item.lateNames.length > 0 ? (
                            <p className="staff-chart-tip-note">
                              {item.lateNames.slice(0, 3).join(', ')}
                              {item.lateNames.length > 3 ? ` +${item.lateNames.length - 3} more` : ''}
                            </p>
                          ) : (
                            <p className="staff-chart-tip-note">No late arrivals recorded.</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="att-grid2">
        <Card
          title={t('staff_dept_summary', 'Department-wise summary')}
          icon={<Icon name="branches" size={16} />}
          right={<span className="att-count-pill">{deptSummaryList.length} departments</span>}
        >
          {deptSummaryList.length === 0 ? (
            <div className="staff-dash-empty">
              <span className="staff-dash-empty-ico muted"><Icon name="branches" size={16} /></span>
              <div>
                <strong>No departments configured</strong>
                <small>Create departments in Organization to track attendance by team.</small>
              </div>
            </div>
          ) : (
            <div className="staff-prog-list">
              {deptSummaryList.map(d => {
                const ratio = d.total ? Math.round((d.present / d.total) * 100) : 0;
                const tone = progressTone(ratio, d.total);
                return (
                  <div key={d.name} className="att-prog staff-prog-item">
                    <div className="staff-prog-row">
                      <b>{d.name}</b>
                      <div className="staff-prog-meta">
                        <span>
                          {d.total > 0
                            ? t('staff_present_of_total', { present: d.present, total: d.total })
                            : 'No staff assigned'}
                        </span>
                        <em className={`staff-prog-pct ${tone}`}>{d.total > 0 ? `${ratio}%` : '—'}</em>
                      </div>
                    </div>
                    <div className="track">
                      <i className={tone} style={{ width: `${d.total ? ratio : 0}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          title={t('staff_branch_summary', 'Branch-wise summary')}
          icon={<Icon name="branches" size={16} />}
          right={<span className="att-count-pill">{branchSummaryList.length} branches</span>}
        >
          {branchSummaryList.length === 0 ? (
            <div className="staff-dash-empty">
              <span className="staff-dash-empty-ico muted"><Icon name="branches" size={16} /></span>
              <div>
                <strong>No matching branches</strong>
                <small>No branches have staff matching the active filter.</small>
              </div>
            </div>
          ) : (
            <div className="staff-prog-list">
              {branchSummaryList.map(b => {
                const ratio = b.total ? Math.round((b.present / b.total) * 100) : 0;
                const tone = progressTone(ratio, b.total);
                return (
                  <div key={b.id} className="att-prog staff-prog-item">
                    <div className="staff-prog-row">
                      <b>{b.name}</b>
                      <div className="staff-prog-meta">
                        <span>
                          {b.total > 0
                            ? t('staff_present_of_total', { present: b.present, total: b.total })
                            : 'No staff assigned'}
                        </span>
                        <em className={`staff-prog-pct ${tone}`}>{b.total > 0 ? `${ratio}%` : '—'}</em>
                      </div>
                    </div>
                    <div className="track">
                      <i className={tone} style={{ width: `${b.total ? ratio : 0}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Holidays"
        icon={<Icon name="holidays" size={16} />}
        right={<span className="att-count-pill">{upcomingHolidays.length} upcoming</span>}
      >
        <div className="staff-holiday-panel">
          {todayHoliday && (
            <div className="staff-holiday-today">
              <div className="staff-holiday-date is-today">
                <b>{dateOf(todayHoliday.date).getDate()}</b>
                <span>{dateOf(todayHoliday.date).toLocaleDateString(dateLocale, { month: 'short' })}</span>
              </div>
              <div className="staff-holiday-meta">
                <div className="staff-holiday-title">
                  <strong>{todayHoliday.name}</strong>
                  <span className="staff-today-tag">Today</span>
                </div>
                <small>{dateOf(todayHoliday.date).toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</small>
              </div>
              <Badge t={todayHoliday.category} />
            </div>
          )}

          {upcomingHolidays.length === 0 ? (
            <div className="staff-dash-empty">
              <span className="staff-dash-empty-ico muted"><Icon name="holidays" size={16} /></span>
              <div>
                <strong>No upcoming holidays</strong>
                <small>Add public or festival holidays in Weekly Off &amp; Holidays.</small>
              </div>
            </div>
          ) : (
            <ul className="staff-holiday-list">
              {upcomingHolidays.map(h => {
                const dt = dateOf(h.date);
                return (
                  <li key={h.id} className="staff-holiday-item">
                    <div className="staff-holiday-date">
                      <b>{dt.getDate()}</b>
                      <span>{dt.toLocaleDateString(dateLocale, { month: 'short' })}</span>
                    </div>
                    <div className="staff-holiday-meta">
                      <strong>{h.name}</strong>
                      <small>
                        {dt.toLocaleDateString(dateLocale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} • {daysUntilLabel(h.date)}
                      </small>
                    </div>
                    <Badge t={h.category} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>

      <Card
        title={t('staff_team_directory', 'Team directory')}
        icon={<Icon name="daily" size={16} />}
        right={
          <div className="att-inline">
            <span className="att-count-pill">{directoryRows.length} of {rows.length}</span>
            {dirCols.control}
            <StaffExportBar
              filenameBase={`washdoor-team-directory-${today}`}
              title={`Washdoor Team Directory (${today})`}
              head={dirCols.visibleHead}
              rows={dirCols.filterRows(exportAllRows)}
            />
          </div>
        }
      >
        <div className="staff-dir-toolbar">
          <div className="staff-search-wrap staff-dir-search">
            <Icon name="search" size={15} />
            <input
              type="search"
              value={dirSearch}
              onChange={e => setDirSearch(e.target.value)}
              placeholder={t('staff_ph_search_emp', 'Search employee name or ID...')}
              aria-label="Search team directory"
            />
          </div>
          <div className="staff-dir-selects">
            <StaffSelect
              value={dirDept}
              onChange={setDirDept}
              size="sm"
              options={[
                { value: '', label: t('staff_all_depts', 'All departments') },
                ...deptOptions.map(d => ({ value: d, label: d })),
              ]}
              aria-label="Filter team directory by department"
            />
            <StaffSelect
              value={dirBranch}
              onChange={setDirBranch}
              size="sm"
              options={[
                { value: '', label: t('staff_all_branches', 'All branches') },
                ...branchList.map(b => ({ value: b.id, label: b.name })),
              ]}
              aria-label="Filter team directory by branch"
            />
            <StaffSelect
              value={dirShift}
              onChange={setDirShift}
              size="sm"
              options={[
                { value: '', label: 'All shifts' },
                ...shiftOptions,
              ]}
              aria-label="Filter team directory by shift"
            />
            {hasDirFilter && (
              <button
                type="button"
                className="mini staff-dir-clear"
                onClick={() => {
                  setDirSearch('');
                  setDirDept('');
                  setDirBranch('');
                  setDirShift('');
                }}
              >
                <Icon name="reset" size={13} />
                <span>{t('staff_clear', 'Clear')}</span>
              </button>
            )}
          </div>
        </div>

        <Tbl
          resizable
          resizeKey="washdoor_staff_directory_col_widths"
          className="staff-dir-table"
          head={dirHead}
          visibleIndices={dirCols.visibleIndices}
          defaultPageSize={10}
          empty={t('staff_no_employees', 'No employees found.')}
          rows={directoryRows.map(r => [
            <div className="staff-emp" key={r.e.id}>
              <span className="staff-avatar">{initials(r.e.name)}</span>
              <div className="staff-emp-meta">
                <b>{r.e.name}</b>
                <small className="staff-emp-code">{r.e.code}</small>
              </div>
            </div>,
            r.e.dept || '-',
            r.branchLabel,
            r.shiftLabel,
            <span key={`${r.e.id}-in`} className="staff-dir-time">{r.checkIn}</span>,
            <Badge key={`${r.e.id}-status`} t={r.punchStatus} />,
            <Badge key={`${r.e.id}-badge`} t={r.label} />,
          ])}
        />
      </Card>
    </>
  );
}
