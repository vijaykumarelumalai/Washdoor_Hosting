import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  decideLeave,
  decideOvertimeRequest,
  decideRegularization,
  getAttendanceDashboard,
  updateMonthLock,
  type DashboardSummaryDto,
} from '@/services/attendanceApiService';
import type { AttendanceDb, ViewProps } from '../attendance/attendance.types';
import {
  DAYS,
  addDays,
  branchName,
  calc,
  dayStatus,
  dow,
  fmtDur,
  hm,
  isMonthLocked,
  nameOf,
  persistAttendanceAction,
  range,
  shiftOf,
  todayStr,
} from '../attendance/attendanceEngine';
import { Approve, Badge, Card, Fld, Icon, LockedBanner, ProgressRing, Stat, Tbl } from '../attendance/attendanceUi';
import { useTableColumns } from '../attendance/attendanceColumns';
import { useStaff } from './staffStore';
import { useOrg } from './orgStore';
import StaffSelect from './StaffSelect';
import { useStaffPrefs } from './staffPrefs';

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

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
  const { t } = useStaffPrefs();
  const today = todayStr();

  const [branch, setBranch] = useState('');
  const [dept, setDept] = useState('');
  const [apiSummary, setApiSummary] = useState<DashboardSummaryDto | null>(null);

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
  ])];
  const branchList = stores && stores.length > 0 ? stores : attDb.branches;

  const filteredStaff = roster.filter(e => (!branch || e.branchId === branch) && (!dept || e.dept === dept));
  const filteredAttEmps = attDb.employees.filter(e => (!branch || e.branchId === branch) && (!dept || e.dept === dept));

  const rows = filteredStaff.map(e => {
    const attEmp = attDb.employees.find(x => x.id === e.id || (e.code && x.code === e.code));
    const st = attEmp ? dayStatus(attDb, attEmp, today) : undefined;
    const label = st ? (!st.rec && st.label === 'Absent' ? 'Not marked' : st.label) : 'Not marked';
    const sh = attEmp ? shiftOf(attDb, attEmp) : undefined;
    return {
      e,
      attEmp,
      st,
      label,
      checkIn: st?.rec?.in || '-',
      shiftLabel: sh ? `${sh.name} (${sh.start}-${sh.end})` : '-',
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
  const lateCount = hasSyncedRoster || !(isUnfiltered && apiSummary)
    ? (attStates.length ? countAtt('Late') : rows.filter(r => r.label === 'Late').length)
    : apiSummary.lateCount;
  const onLeaveCount = hasSyncedRoster || !(isUnfiltered && apiSummary)
    ? (attStates.length ? countAtt('Leave') : rows.filter(r => r.label === 'Leave').length)
    : apiSummary.onLeaveCount;
  const pct = total ? ((presentCount + halfDayCount * 0.5) / total) * 100 : 0;

  const checkedIn = attStates.filter(x => Boolean(x.s.rec?.in)).length;
  const checkedOut = attStates.filter(x => Boolean(x.s.rec?.in && x.s.rec?.out)).length;
  const pendingOut = attStates.filter(x => Boolean(x.s.rec?.in && !x.s.rec?.out)).length;

  const weekDays = range(addDays(today, -6), today);
  const trend = weekDays.map(d => ({
    d,
    present: filteredAttEmps.filter(e => ['Present', 'Late', 'Half-day', 'Worked on Holiday'].includes(dayStatus(attDb, e, d).label)).length,
    late: filteredAttEmps.filter(e => dayStatus(attDb, e, d).label === 'Late').length,
  }));
  const maxPop = Math.max(1, filteredAttEmps.length || total);
  const maxLate = Math.max(1, ...trend.map(item => item.late));

  const flagged = attStates.filter(x => ['Absent', 'Late', 'Half-day'].includes(x.s.label));
  const onLeave = attStates.filter(x => x.s.label === 'Leave').map(x => {
    const leaveType = attDb.leaveTypes.find(lt => lt.id === x.s.leave?.typeId)?.name ?? 'Approved Leave';
    return {
      emp: x.e,
      leaveType,
      dates: x.s.leave ? `${x.s.leave.from} to ${x.s.leave.to}` : today,
      reason: x.s.leave?.reason || '-',
    };
  });
  const upcomingHolidays = attDb.holidays.filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  const pendingLeaves = attDb.leaves.filter(l => l.status === 'Pending');
  const pendingRegs = attDb.regs.filter(r => r.status === 'Pending');
  const pendingOtReqs = attDb.otRequests.filter(r => r.status === 'Pending');
  const pendingCount = pendingLeaves.length + pendingRegs.length + pendingOtReqs.length;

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

  const attentionHead = ['Employee', 'Branch', 'Status', 'Check-in', 'Details'];
  const attentionCols = useTableColumns('dash-attention', attentionHead);
  const onLeaveHead = ['Employee', 'Leave type', 'Dates', 'Reason'];
  const onLeaveCols = useTableColumns('dash-on-leave', onLeaveHead);

  return (
    <>
      {isMonthLocked(attDb, today) && (
        <LockedBanner month={today.slice(0, 7)} onUnlock={reason => unlockMonth(today.slice(0, 7), reason)} />
      )}

      <div className="att-filter-bar">
        <div className="att-inline">
          <Fld label={t('staff_branch', 'Branch')}>
            <StaffSelect
              value={branch}
              onChange={setBranch}
              options={[
                { value: '', label: 'All branches' },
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
                { value: '', label: 'All departments' },
                ...deptOptions.map(d => ({ value: d, label: d })),
              ]}
              aria-label="Filter dashboard by department"
            />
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
        <Stat label={t('staff_total_staff', 'Total Staff')} value={total} icon={<Icon name="daily" size={18} />} />
        <Stat label={t('staff_present_today', 'Present Today')} value={presentCount} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_absent_today', 'Absent Today')} value={absentCount} tone="bad" icon={<Icon name="close" size={18} />} />
        <Stat label="Late Arrivals" value={lateCount} tone="warn" icon={<Icon name="overtime" size={18} />} />
        <Stat label={t('staff_on_leave', 'On Leave')} value={onLeaveCount} tone="info" icon={<Icon name="plane" size={18} />} />
        <Stat label="Half-day" value={halfDayCount} tone="warn" icon={<Icon name="shifts" size={18} />} />
        <ProgressRing percent={pct} label={t('staff_attendance', 'Attendance')} />
      </div>

      <div className="att-grid2">
        <Card title="Weekly attendance chart (7 days)" icon={<Icon name="reports" size={16} />}>
          <div className="att-bars">
            {trend.map(item => (
              <div key={item.d} className="bar">
                <div className="bar-track">
                  <small>{item.present}</small>
                  <i className={item.present === 0 ? 'zero' : ''} style={{ height: `${(item.present / maxPop) * 100}%` }} />
                </div>
                <em>{DAYS[dow(item.d)]}</em>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Late arrival trend (7 days)" icon={<Icon name="overtime" size={16} />}>
          <div className="att-bars">
            {trend.map(item => (
              <div key={item.d} className="bar">
                <div className="bar-track">
                  <small>{item.late}</small>
                  <i className={item.late === 0 ? 'zero' : 'warn-bar'} style={{ height: `${(item.late / maxLate) * 100}%` }} />
                </div>
                <em>{DAYS[dow(item.d)]}</em>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="att-grid2">
        <Card title={t('staff_dept_summary', 'Department-wise summary')} icon={<Icon name="branches" size={16} />}>
          {deptOptions.length === 0 ? (
            <p className="att-empty">No departments configured.</p>
          ) : deptOptions.map(d => {
            const s = summary(rows.filter(r => r.e.dept === d));
            return (
              <div key={d} className="att-prog">
                <div><b>{d}</b><span>{t('staff_present_of_total', { present: s.present, total: s.total })}</span></div>
                <div className="track"><i style={{ width: `${s.total ? (s.present / s.total) * 100 : 0}%` }} /></div>
              </div>
            );
          })}
        </Card>

        <Card title={t('staff_branch_summary', 'Branch-wise summary')} icon={<Icon name="branches" size={16} />}>
          {branchList.length === 0 ? (
            <p className="att-empty">No branches configured.</p>
          ) : branchList.map(b => {
            const s = summary(rows.filter(r => r.e.branchId === b.id));
            return (
              <div key={b.id} className="att-prog">
                <div><b>{b.name}</b><span>{t('staff_present_of_total', { present: s.present, total: s.total })}</span></div>
                <div className="track"><i style={{ width: `${s.total ? (s.present / s.total) * 100 : 0}%` }} /></div>
              </div>
            );
          })}
        </Card>
      </div>

      <div className="att-grid2">
        <Card title={`Pending approvals (${pendingCount})`} icon={<Icon name="regularize" size={16} />}>
          {pendingCount === 0 ? (
            <p className="att-empty">No pending approvals.</p>
          ) : (
            <ul className="att-notes">
              {pendingLeaves.slice(0, 3).map(l => (
                <li key={l.id} className="info">
                  <i />
                  <span className="att-note-text">Leave: {nameOf(attDb, l.empId)} ({l.from} to {l.to})</span>
                  {reload && (
                    <Approve
                      onOk={() => {
                        void persistAttendanceAction(
                          () => decideLeave(l.id, { status: 'Approved', reason: 'Approved from dashboard' }).then(() => undefined),
                          reload,
                          onNotify,
                          `Leave approved: ${nameOf(attDb, l.empId)}`,
                          'Failed to approve leave request.',
                        );
                      }}
                      onNo={() => {
                        void persistAttendanceAction(
                          () => decideLeave(l.id, { status: 'Rejected', reason: 'Rejected from dashboard' }).then(() => undefined),
                          reload,
                          onNotify,
                          `Leave rejected: ${nameOf(attDb, l.empId)}`,
                          'Failed to reject leave request.',
                        );
                      }}
                    />
                  )}
                </li>
              ))}
              {pendingRegs.slice(0, 3).map(r => (
                <li key={r.id} className="warn">
                  <i />
                  <span className="att-note-text">{r.type}: {nameOf(attDb, r.empId)} ({r.date})</span>
                  {reload && (
                    <Approve
                      onOk={() => {
                        void persistAttendanceAction(
                          () => decideRegularization(r.id, { status: 'Approved', reason: 'Approved from dashboard' }).then(() => undefined),
                          reload,
                          onNotify,
                          `Regularization approved: ${nameOf(attDb, r.empId)}`,
                          'Failed to approve regularization.',
                        );
                      }}
                      onNo={() => {
                        void persistAttendanceAction(
                          () => decideRegularization(r.id, { status: 'Rejected', reason: 'Rejected from dashboard' }).then(() => undefined),
                          reload,
                          onNotify,
                          `Regularization rejected: ${nameOf(attDb, r.empId)}`,
                          'Failed to reject regularization.',
                        );
                      }}
                    />
                  )}
                </li>
              ))}
              {pendingOtReqs.slice(0, 2).map(o => (
                <li key={o.id} className="info">
                  <i />
                  <span className="att-note-text">Overtime: {nameOf(attDb, o.empId)} ({hm(o.minutes)})</span>
                  {reload && (
                    <Approve
                      onOk={() => {
                        void persistAttendanceAction(
                          () => decideOvertimeRequest(o.id, { status: 'Approved', reason: 'Approved from dashboard' }).then(() => undefined),
                          reload,
                          onNotify,
                          `Overtime approved: ${nameOf(attDb, o.empId)}`,
                          'Failed to approve overtime request.',
                        );
                      }}
                      onNo={() => {
                        void persistAttendanceAction(
                          () => decideOvertimeRequest(o.id, { status: 'Rejected', reason: 'Rejected from dashboard' }).then(() => undefined),
                          reload,
                          onNotify,
                          `Overtime rejected: ${nameOf(attDb, o.empId)}`,
                          'Failed to reject overtime request.',
                        );
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Needs attention today" icon={<Icon name="listAlert" size={16} />} right={attentionCols.control}>
          <Tbl
            resizable
            resizeKey="washdoor_staff_dash_attention_col_widths"
            head={attentionHead}
            visibleIndices={attentionCols.visibleIndices}
            empty="Everyone is on time today."
            defaultPageSize={5}
            rows={flagged.map(x => {
              const c = x.s.rec ? calc(x.s.rec, shiftOf(attDb, x.e), attDb.settings) : null;
              const detail = x.s.label === 'Late' && c ? `${fmtDur(c.late)} late` : x.s.label === 'Half-day' ? (x.s.rec?.halfDayPart ?? 'Half-day') : 'Not checked in';
              return [x.e.name, branchName(attDb, x.e.branchId), <Badge key={`${x.e.id}-st`} t={x.s.label} />, x.s.rec?.in || '-', detail];
            })}
          />
        </Card>
      </div>

      <Card title={t('staff_team_directory', 'Team directory')} icon={<Icon name="daily" size={16} />}>
        <Tbl
          resizable
          resizeKey="washdoor_staff_directory_col_widths"
          head={[
            t('staff_col_employee', 'Employee'),
            t('staff_col_department', 'Department'),
            t('staff_col_branch', 'Branch'),
            t('staff_nav_shifts', 'Shift'),
            t('staff_col_checkin', 'Check-in'),
            t('staff_col_today', 'Today'),
          ]}
          defaultPageSize={10}
          empty={t('staff_no_employees', 'No employees found.')}
          rows={rows.map(r => [
            <div className="staff-emp" key={r.e.id}>
              <span className="staff-avatar">{initials(r.e.name)}</span>
              <div className="staff-emp-meta">
                <b>{r.e.name}</b>
                <small>{r.e.code}</small>
              </div>
            </div>,
            r.e.dept || '-',
            r.e.branchId ? (stores?.find(st => st.id === r.e.branchId)?.name ?? branchName(attDb, r.e.branchId)) : '-',
            r.shiftLabel,
            r.checkIn,
            <Badge key={`${r.e.id}-badge`} t={r.label} />,
          ])}
        />
      </Card>

      <Card title="Employees on leave & upcoming holidays" icon={<Icon name="holidays" size={16} />} right={onLeaveCols.control}>
        <Tbl
          resizable
          resizeKey="washdoor_staff_dash_leave_col_widths"
          head={onLeaveHead}
          visibleIndices={onLeaveCols.visibleIndices}
          empty="No employees on leave today."
          defaultPageSize={5}
          rows={onLeave.map(x => [x.emp.name, x.leaveType, x.dates, x.reason])}
        />
        {upcomingHolidays.length > 0 && (
          <div className="att-sublist">
            <strong>Upcoming holidays</strong>
            <div className="att-inline">
              {upcomingHolidays.map(h => (
                <span key={h.id} className="att-badge">{h.date} • {h.name} ({h.category})</span>
              ))}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
