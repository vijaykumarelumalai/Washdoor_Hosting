import { useState } from 'react';
import type { ReactNode } from 'react';
import type { TabKey } from './attendance.types';
import { /* getNotes, */ useAttendanceDb } from './attendanceEngine';
import { Icon } from './attendanceUi';
import { Daily, Dashboard, Leaves, Shifts, Tracking } from './AttendanceOpsViews';
import { Activity, Branches, Holidays, Notices, Overtime, Payroll, Regularize, Reports, SettingsView } from './AttendanceAdminViews';
import { DailyRegister } from './AttendanceDailyRegister';
import './attendance.css';

const TITLES: Record<TabKey, [string, string]> = {
  dashboard: ['Attendance Dashboard', 'Headcount, attendance percentage ring, quick marking, trends and approvals.'],
  notifications: ['Notifications', 'Late arrival, absence, missing punch, leave and overtime alerts with Email & WhatsApp dispatch.'],
  register: ['Daily Attendance Register', 'Daily attendance sheet with quick marking, filters, export and admin reporting.'],
  daily: ['Employee Attendance', 'Traditional day-wise attendance register with date-based status tracking.'],
  tracking: ['Attendance Tracking', 'In/out times, break windows, working hours, missing punches and extra hours.'],
  regularize: ['Attendance Regularization', 'Correction requests, manager review, supervisor sign-off, verification and month locking.'],
  overtime: ['Overtime Management', 'Automatic & requested overtime tracking, approvals, branch totals and payroll sync.'],
  shifts: ['Shift Management', 'Create & edit shifts, break schedules, assignments and shift change history.'],
  leave: ['Leave Management', 'Leave applications, approvals/rejections with reasons, paid/unpaid policies and balances.'],
  holidays: ['Weekly Off & Holidays', 'Default & employee-wise weekly offs, public/festival holidays, calendar and comp-offs.'],
  branches: ['Branch Management', 'Branch & department attendance percentages, employee transfers and branch reports.'],
  reports: ['Attendance Reports', '10 report types with date, branch, department, shift, status & search filters plus export/print.'],
  payroll: ['Payroll Integration', 'Sync present, absent, paid/unpaid leave, approved overtime and net payable days.'],
  activity: ['Activity History', 'Attendance changes, manual entries, corrections (old -> new) and approval audit log.'],
  settings: ['System Settings', 'Working hours, grace period, half-day & overtime rules, leave policy, backup and print.'],
};

const NAV_GROUPS: { label: string; keys: TabKey[] }[] = [
  /* TEMPORARY: Notifications tab hidden from Attendance sidebar; restore 'notifications' to re-enable. */
  { label: 'OVERVIEW', keys: ['dashboard' /* , 'notifications' */] },
  /* TEMPORARY: Overtime Management tab hidden from Attendance sidebar (integrated into Daily Attendance Register); restore 'overtime' to re-enable. */
  { label: 'ATTENDANCE OPERATIONS', keys: ['register', 'daily', 'tracking', 'regularize', /* 'overtime', */ 'shifts'] },
  { label: 'LEAVE & SCHEDULE', keys: ['leave', 'holidays'] },
  { label: 'ADMINISTRATION', keys: ['branches', 'reports', 'payroll', 'activity', 'settings'] },
];

/* Tabs hidden from sidebar navigation only; components and logic remain available. */
const HIDDEN_NAV_TABS = new Set<TabKey>([
  'leave',
  'settings',
  'reports',
  'payroll',
  'notifications',
  'overtime',
  'tracking',
  'regularize',
]);

const VISIBLE_NAV_GROUPS = NAV_GROUPS
  .map(g => ({ ...g, keys: g.keys.filter(k => !HIDDEN_NAV_TABS.has(k)) }))
  .filter(g => g.keys.length > 0);

export default function AttendancePage(): ReactNode {
  const { db, act, toast, notify, loading, error, reload, mergeRecords } = useAttendanceDb();
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [isSideCollapsed, setIsSideCollapsed] = useState(false);

  const p = { db, act, onNotify: notify, reload, mergeRecords };
  const views: Record<TabKey, ReactNode> = {
    dashboard: <Dashboard {...p} />,
    register: <DailyRegister {...p} />,
    daily: <Daily {...p} />,
    tracking: <Tracking {...p} />,
    shifts: <Shifts {...p} />,
    leave: <Leaves {...p} />,
    holidays: <Holidays {...p} />,
    overtime: <Overtime {...p} />,
    branches: <Branches {...p} />,
    regularize: <Regularize {...p} />,
    reports: <Reports {...p} />,
    payroll: <Payroll {...p} />,
    notifications: <Notices {...p} />,
    activity: <Activity {...p} />,
    settings: <SettingsView {...p} />,
  };

  /* TEMPORARY: Attendance sidebar notification count hidden while Notifications tab is commented out.
   * const alerts = getNotes(db).length; */
  const [title, desc] = TITLES[tab];

  return (
    <div className={`att${isSideCollapsed ? ' is-side-collapsed' : ''}`}>
      <aside className="att-side no-print" aria-label="Attendance sidebar">
        <div className="att-side-head">
          {!isSideCollapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Icon name="calendarCheck" size={20} /></span>
              <div className="att-side-meta">
                <strong>Attendance</strong>
              </div>
            </div>
          )}
          <button
            type="button"
            className="att-side-toggle"
            onClick={() => setIsSideCollapsed(c => !c)}
            title={isSideCollapsed ? 'Expand Attendance Panel' : 'Collapse Attendance Panel'}
            aria-label={isSideCollapsed ? 'Expand Attendance Panel' : 'Collapse Attendance Panel'}
            aria-expanded={!isSideCollapsed}
          >
            <Icon name={isSideCollapsed ? 'chevronsRight' : 'chevronsLeft'} size={16} />
          </button>
        </div>
        <nav className="att-nav" aria-label="Attendance sections">
          {VISIBLE_NAV_GROUPS.map(g => (
            <div key={g.label} className="grp">
              <p>{g.label}</p>
              {g.keys.map(k => {
                const label = TITLES[k][0];
                return (
                  <button
                    key={k}
                    type="button"
                    className={tab === k ? 'on' : ''}
                    onClick={() => setTab(k)}
                    title={isSideCollapsed ? label : undefined}
                    aria-label={label}
                    aria-current={tab === k ? 'page' : undefined}
                  >
                    <span className="att-nav-lbl"><Icon name={k} size={16} /><span>{label}</span></span>
                    {/* TEMPORARY: Notification count badge hidden with Notifications tab.
                        {k === 'notifications' && alerts > 0 && <em>{alerts}</em>} */}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
      <main className="att-main">
        <header className="att-head">
          <div><h2>{title}</h2><p>{desc}</p></div>
          <span className="att-head-date">
            <Icon name="shifts" size={14} />
            <span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </span>
        </header>
        {error && (
          <div className="att-lock" role="alert">
            <span>{error}</span>
            <button type="button" className="mini" onClick={() => { void reload(); }}>Retry</button>
          </div>
        )}
        {loading && db.employees.length === 0 ? (
          <div className="att-card"><p className="att-note">Loading attendance data...</p></div>
        ) : views[tab]}
      </main>
      {toast && <div className="att-toast no-print" role="status">{toast}</div>}
    </div>
  );
}
