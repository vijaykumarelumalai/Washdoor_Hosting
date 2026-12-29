import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { IconName } from '../attendance/attendance.types';
import { useAttendanceDb } from '../attendance/attendanceEngine';
import { Icon } from '../attendance/attendanceUi';
import { Daily, Shifts } from '../attendance/AttendanceOpsViews';
import { Branches, Holidays } from '../attendance/AttendanceAdminViews';
import { DailyRegister } from '../attendance/AttendanceDailyRegister';
import StaffDashboard from './StaffDashboard';
import EmployeesPage from './EmployeesPage';
import OrganizationPage from './OrganizationPage';
import PerformancePage from './PerformancePage';
import SalaryPage from './SalaryPage';
import ReportsPage from './ReportsPage';
import AuditPage from './AuditPage';
import PayrollPage from '../payroll/PayrollPage';
import { StaffPrefsProvider, useStaffPrefs } from './staffPrefs';
import '../attendance/attendance.css';
import './staff.css';

export type StaffTab =
  | 'dashboard'
  | 'att_register'
  | 'att_daily'
  | 'employees'
  | 'documents'
  | 'organization'
  | 'branches'
  | 'shifts'
  | 'holidays'
  | 'salary'
  | 'performance'
  | 'reports'
  | 'audit'
  | 'pay_periods'
  | 'pay_salary'
  | 'pay_payments'
  | 'pay_rules';

const TITLE_KEYS: Record<StaffTab, [string, string, string, string]> = {
  pay_periods: ['staff_nav_pay_periods', 'Payroll Period', 'staff_desc_pay_periods', 'Choose payroll dates and finalize payroll.'],
  pay_salary: ['staff_nav_pay_salary', 'Salary Calculation', 'staff_desc_pay_salary', 'Salary calculation for every employee.'],
  pay_payments: ['staff_nav_pay_payments', 'Salary Payments', 'staff_desc_pay_payments', 'Record payments and track balances.'],
  pay_rules: ['staff_nav_pay_rules', 'Pay Rules', 'staff_desc_pay_rules', 'Working days and standard hours.'],
  dashboard: [
    'staff_nav_dashboard',
    'Dashboard',
    'staff_desc_dashboard',
    'Unified staff overview, live attendance stats, weekly trends, pending approvals, branch & department summaries.',
  ],
  att_register: [
    'staff_nav_att_register',
    'Daily Attendance Register',
    'staff_desc_att_register',
    'Daily attendance sheet with quick marking, filters, export and admin reporting.',
  ],
  att_daily: [
    'staff_nav_att_daily',
    'Employee Attendance',
    'staff_desc_att_daily',
    'Traditional day-wise attendance register with date-based status tracking.',
  ],
  employees: [
    'staff_nav_employees',
    'Employees',
    'staff_desc_employees',
    'Directory, employee profiles, onboarding and status tracking.',
  ],
  documents: [
    'staff_nav_documents',
    'Documents',
    'staff_desc_documents',
    'Required ID proofs, expiry tracking and file uploads.',
  ],
  organization: [
    'staff_nav_organization',
    'Organization',
    'staff_desc_organization',
    'Manage departments, roles and branches, then assign team members.',
  ],
  branches: [
    'staff_nav_branches',
    'Branch Management',
    'staff_desc_branches',
    'Branch-wise & department-wise attendance percentages, headcount and exportable summaries.',
  ],
  shifts: [
    'staff_nav_shifts',
    'Shift Management',
    'staff_desc_shifts',
    'Assign shifts, configure shift timings and track employee shift updates.',
  ],
  holidays: [
    'staff_nav_holidays',
    'Weekly Off & Holidays',
    'staff_desc_holidays',
    'Default and employee-wise weekly offs, public/festival holidays, calendar and comp-offs.',
  ],
  salary: [
    'staff_nav_salary',
    'Salary & Bank',
    'staff_desc_salary',
    'Salary structure, PF/ESI, bank accounts, UPI details and CSV export.',
  ],
  performance: [
    'staff_nav_performance',
    'Performance',
    'staff_desc_performance',
    'Single-screen view of employee performance ratings, attendance %, shift, branch, salary summary and remarks.',
  ],
  reports: [
    'staff_nav_reports',
    'Staff Reports',
    'staff_desc_reports',
    'Directory, status, department, branch, joining, salary and document reports.',
  ],
  audit: [
    'staff_nav_audit',
    'Audit History',
    'staff_desc_audit',
    'Staff changes, salary updates, document uploads and review log.',
  ],
};

const NAV_GROUPS: { key: string; label: string; keys: StaffTab[] }[] = [
  { key: 'staff_grp_overview', label: 'OVERVIEW', keys: ['dashboard'] },
  { key: 'staff_grp_attendance', label: 'ATTENDANCE OPERATIONS', keys: ['att_register', 'att_daily'] },
  { key: 'staff_grp_people', label: 'PEOPLE', keys: ['employees', 'organization', 'holidays'] },
  { key: 'staff_grp_pay_perf', label: 'PAY & PERFORMANCE', keys: ['salary', 'pay_periods', 'pay_salary', 'pay_payments', 'pay_rules', 'performance'] },
  { key: 'staff_grp_admin', label: 'ADMINISTRATION', keys: ['reports', 'audit'] },
];

const ICONS: Record<StaffTab, IconName> = {
  pay_periods: 'holidays',
  pay_salary: 'payroll',
  pay_payments: 'payroll',
  pay_rules: 'regularize',
  dashboard: 'calendarCheck',
  att_register: 'register',
  att_daily: 'daily',
  employees: 'daily',
  documents: 'regularize',
  organization: 'branches',
  branches: 'branches',
  shifts: 'shifts',
  holidays: 'holidays',
  salary: 'payroll',
  performance: 'overtime',
  reports: 'reports',
  audit: 'activity',
};

const STAFF_TAB_STORAGE_KEY = 'washdoor_staff_active_tab';
const SCHEDULE_SUBTAB_STORAGE_KEY = 'washdoor_staff_schedule_subtab';
const STAFF_SIDE_STORAGE_KEY = 'washdoor_staff_side_collapsed';

function readStoredStaffTab(fallback: StaffTab): StaffTab {
  try {
    const raw = localStorage.getItem(STAFF_TAB_STORAGE_KEY);
    if (raw && raw in TITLE_KEYS) return raw as StaffTab;
  } catch {
    /* ignore storage errors */
  }
  return fallback;
}

function readStoredScheduleSubTab(fallback: 'holidays' | 'shifts'): 'holidays' | 'shifts' {
  try {
    const raw = localStorage.getItem(SCHEDULE_SUBTAB_STORAGE_KEY);
    if (raw === 'holidays' || raw === 'shifts') return raw;
  } catch {
    /* ignore storage errors */
  }
  return fallback;
}

function StaffManagementShell({
  initialTab = 'dashboard',
  entrySeq = 0,
}: {
  initialTab?: StaffTab;
  entrySeq?: number;
}): ReactNode {
  const { dateLocale, isRtl, t } = useStaffPrefs();
  const { db: attDb, act: attAct, toast: attToast, loading: attLoading, error: attError, reload: attReload, mergeRecords: attMergeRecords } = useAttendanceDb();
  const [tab, setTab] = useState<StaffTab>(() =>
    entrySeq > 0 || initialTab !== 'dashboard' ? initialTab : readStoredStaffTab(initialTab),
  );
  const [scheduleSubTab, setScheduleSubTab] = useState<'holidays' | 'shifts'>(() =>
    initialTab === 'shifts' ? 'shifts' : readStoredScheduleSubTab('holidays'),
  );
  const [isSideCollapsed, setIsSideCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STAFF_SIDE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [toastState, setToastState] = useState<{ id: number; message: string; tone: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_TAB_STORAGE_KEY, tab);
    } catch {
      /* ignore storage errors */
    }
  }, [tab]);

  useEffect(() => {
    try {
      localStorage.setItem(SCHEDULE_SUBTAB_STORAGE_KEY, scheduleSubTab);
    } catch {
      /* ignore storage errors */
    }
  }, [scheduleSubTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_SIDE_STORAGE_KEY, String(isSideCollapsed));
    } catch {
      /* ignore storage errors */
    }
  }, [isSideCollapsed]);

  useEffect(() => {
    if (entrySeq > 0) {
      setTab(initialTab);
      if (initialTab === 'shifts') setScheduleSubTab('shifts');
      else if (initialTab === 'holidays') setScheduleSubTab('holidays');
    }
  }, [initialTab, entrySeq]);

  useEffect(() => {
    if (!toastState) return;
    const timer = setTimeout(() => setToastState(null), 4000);
    return () => clearTimeout(timer);
  }, [toastState]);

  const notify = (msg: string): void => {
    const trimmed = msg.trim();
    if (!trimmed) return;
    const isError = /\b(fail(ed|s)?|error|unable|invalid|cannot|mismatch|conflict|required|already exists|not found|denied|forbidden|unauthorized|still has|locked)\b/i.test(trimmed);
    const isSuccess = !isError && /\b(added|updated|deleted|saved|changed|uploaded|cleared|moved|refreshed|created|removed|completed|approved|marked)\b/i.test(trimmed);
    setToastState({
      id: Date.now() + Math.random(),
      message: trimmed,
      tone: isError ? 'error' : isSuccess ? 'success' : 'info',
    });
  };
  const resolvedTab: StaffTab = tab === 'documents' ? 'reports' : tab === 'shifts' ? 'holidays' : tab;
  const [titleKey, titleFallback, descKey, descFallback] = TITLE_KEYS[resolvedTab];
  const title = t(titleKey, titleFallback);
  const desc = t(descKey, descFallback);
  const attProps = {
    db: attDb,
    act: attAct,
    onNotify: notify,
    reload: attReload,
    mergeRecords: attMergeRecords,
  };
  const isAttendanceTab =
    resolvedTab === 'att_register' ||
    resolvedTab === 'att_daily' ||
    resolvedTab === 'branches' ||
    resolvedTab === 'shifts' ||
    resolvedTab === 'holidays';

  const views: Record<StaffTab, ReactNode> = {
    dashboard: <StaffDashboard attDb={attDb} onNotify={notify} reload={attReload} />,
    att_register: <DailyRegister {...attProps} />,
    att_daily: <Daily {...attProps} />,
    employees: <EmployeesPage onNotify={notify} />,
    documents: <ReportsPage initialKey="docs" onNotify={notify} />,
    organization: <OrganizationPage onNotify={notify} attDb={attDb} attAct={attAct} reload={attReload} mergeRecords={attMergeRecords} />,
    branches: <Branches {...attProps} />,
    shifts: <Shifts {...attProps} />,
    holidays: (
      <>
        <div className="att-filter-bar staff-org-bar">
          <div className="staff-org-tabs" role="tablist" aria-label="Schedule sections">
            <button
              type="button"
              role="tab"
              aria-selected={scheduleSubTab === 'holidays'}
              className={`staff-org-tab${scheduleSubTab === 'holidays' ? ' on' : ''}`}
              onClick={() => setScheduleSubTab('holidays')}
            >
              <Icon name="holidays" size={14} />
              <span>{t('staff_nav_holidays', 'Weekly Off & Holidays')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scheduleSubTab === 'shifts'}
              className={`staff-org-tab${scheduleSubTab === 'shifts' ? ' on' : ''}`}
              onClick={() => setScheduleSubTab('shifts')}
            >
              <Icon name="shifts" size={14} />
              <span>{t('staff_nav_shifts', 'Shift Management')}</span>
            </button>
          </div>
        </div>
        {scheduleSubTab === 'holidays' ? <Holidays {...attProps} /> : <Shifts {...attProps} />}
      </>
    ),
    salary: <SalaryPage onNotify={notify} />,
    pay_periods: <PayrollPage key="payroll-embedded" embedded="periods" />,
    pay_salary: <PayrollPage key="payroll-embedded" embedded="structure" />,
    pay_payments: <PayrollPage key="payroll-embedded" embedded="payments" />,
    pay_rules: <PayrollPage key="payroll-embedded" embedded="rules" />,
    performance: <PerformancePage attDb={attDb} onNotify={notify} />,
    reports: <ReportsPage initialKey={tab === 'documents' ? 'docs' : undefined} onNotify={notify} />,
    audit: <AuditPage attDb={attDb} />,
  };

  const activeToast = toastState?.message || attToast;
  const activeToastTone = toastState ? toastState.tone : 'info';

  return (
    <div className={`att staff-root${isSideCollapsed ? ' is-side-collapsed' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      <aside className="att-side no-print" aria-label={t('staff_unified_title', 'Staff Management')}>
        <div className="att-side-head">
          {!isSideCollapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Icon name="calendarCheck" size={20} /></span>
              <div className="att-side-meta">
                <strong>{t('staff_unified_title', 'Staff Management')}</strong>
              </div>
            </div>
          )}
          <button
            type="button"
            className="att-side-toggle"
            onClick={() => setIsSideCollapsed(c => !c)}
            title={isSideCollapsed ? 'Expand Staff Management Panel' : 'Collapse Staff Management Panel'}
            aria-label={isSideCollapsed ? 'Expand Staff Management Panel' : 'Collapse Staff Management Panel'}
            aria-expanded={!isSideCollapsed}
          >
            <Icon name={isSideCollapsed ? 'chevronsRight' : 'chevronsLeft'} size={16} />
          </button>
        </div>
        <nav className="att-nav" aria-label="Staff Management sections">
          {NAV_GROUPS.map(g => (
            <div key={g.label} className="grp">
              <p>{t(g.key, g.label)}</p>
              {g.keys.map(k => {
                const [kTitle, kFallback] = TITLE_KEYS[k];
                const label = t(kTitle, kFallback);
                return (
                  <button
                    key={k}
                    type="button"
                    className={resolvedTab === k ? 'on' : ''}
                    onClick={e => {
                      setTab(k);
                      e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                    }}
                    title={isSideCollapsed ? label : undefined}
                    aria-label={label}
                    aria-current={resolvedTab === k ? 'page' : undefined}
                  >
                    <span className="att-nav-lbl">
                      <Icon name={ICONS[k]} size={16} />
                      <span>{label}</span>
                    </span>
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
            {new Date().toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
        </header>
        {isAttendanceTab && attError && (
          <div className="att-lock" role="alert">
            <span>{attError}</span>
            <button type="button" className="mini" onClick={() => { void attReload(); }}>Retry</button>
          </div>
        )}
        {isAttendanceTab && attLoading && attDb.employees.length === 0 ? (
          <div className="att-card"><p className="att-note">Loading attendance data...</p></div>
        ) : views[resolvedTab]}
      </main>
      {activeToast && (
        <div
          key={toastState?.id ?? 'att-toast'}
          className={`att-toast no-print is-${activeToastTone}`}
          role={activeToastTone === 'error' ? 'alert' : 'status'}
          aria-live={activeToastTone === 'error' ? 'assertive' : 'polite'}
        >
          {activeToast}
        </div>
      )}
    </div>
  );
}

export default function StaffManagementPage({
  currencySymbol = '₹',
  currencyCode = 'IN',
  initialTab = 'dashboard',
  entrySeq = 0,
}: {
  currencySymbol?: string;
  currencyCode?: string;
  initialTab?: StaffTab;
  entrySeq?: number;
} = {}): ReactNode {
  return (
    <StaffPrefsProvider currencySymbol={currencySymbol} currencyCode={currencyCode}>
      <StaffManagementShell initialTab={initialTab} entrySeq={entrySeq} />
    </StaffPrefsProvider>
  );
}
