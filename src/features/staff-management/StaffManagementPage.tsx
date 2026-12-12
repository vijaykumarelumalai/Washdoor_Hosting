import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { IconName } from '../attendance/attendance.types';
import { Icon } from '../attendance/attendanceUi';
import StaffDashboard from './StaffDashboard';
import EmployeesPage from './EmployeesPage';
import OrganizationPage from './OrganizationPage';
import DocumentsPage from './DocumentsPage';
import PerformancePage from './PerformancePage';
import SalaryPage from './SalaryPage';
import ReportsPage from './ReportsPage';
import AuditPage from './AuditPage';
import { StaffPrefsProvider, useStaffPrefs } from './staffPrefs';
import '../attendance/attendance.css';
import './staff.css';

type StaffTab =
  | 'dashboard'
  | 'employees'
  | 'documents'
  | 'organization'
  | 'salary'
  | 'performance'
  | 'reports'
  | 'audit';

const TITLE_KEYS: Record<StaffTab, [string, string, string, string]> = {
  dashboard: ['staff_nav_dashboard', 'Staff Dashboard', 'staff_desc_dashboard', 'Total staff, present and absent today, department and branch summary.'],
  employees: ['staff_nav_employees', 'Employees', 'staff_desc_employees', 'Directory, employee profiles, onboarding and status tracking.'],
  documents: ['staff_nav_documents', 'Documents', 'staff_desc_documents', 'Required ID proofs, expiry tracking and file uploads.'],
  organization: ['staff_nav_organization', 'Organization', 'staff_desc_organization', 'Manage departments, roles and branches, then assign team members.'],
  salary: ['staff_nav_salary', 'Salary & Bank', 'staff_desc_salary', 'Salary structure, PF/ESI, bank accounts, UPI details and CSV export.'],
  performance: ['staff_nav_performance', 'Performance', 'staff_desc_performance', 'Monthly performance ratings, attendance score and reviews.'],
  reports: ['staff_nav_reports', 'Staff Reports', 'staff_desc_reports', 'Directory, status, department, branch, joining, salary and document reports.'],
  audit: ['staff_nav_audit', 'Audit History', 'staff_desc_audit', 'Staff changes, salary updates, document uploads and review log.'],
};

const NAV_GROUPS: { key: string; label: string; keys: StaffTab[] }[] = [
  { key: 'staff_grp_overview', label: 'OVERVIEW', keys: ['dashboard'] },
  { key: 'staff_grp_people', label: 'PEOPLE', keys: ['employees', 'documents', 'organization'] },
  { key: 'staff_grp_pay_perf', label: 'PAY & PERFORMANCE', keys: ['salary', 'performance'] },
  { key: 'staff_grp_admin', label: 'ADMINISTRATION', keys: ['reports', 'audit'] },
];

const ICONS: Record<StaffTab, IconName> = {
  dashboard: 'dashboard',
  employees: 'daily',
  documents: 'regularize',
  organization: 'branches',
  salary: 'payroll',
  performance: 'overtime',
  reports: 'reports',
  audit: 'activity',
};

function StaffManagementShell(): ReactNode {
  const { dateLocale, isRtl, t } = useStaffPrefs();
  const [tab, setTab] = useState<StaffTab>('dashboard');
  const [isSideCollapsed, setIsSideCollapsed] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (msg: string): void => setToast(msg);
  const [titleKey, titleFallback, descKey, descFallback] = TITLE_KEYS[tab];
  const title = t(titleKey, titleFallback);
  const desc = t(descKey, descFallback);

  const views: Record<StaffTab, ReactNode> = {
    dashboard: <StaffDashboard />,
    employees: <EmployeesPage onNotify={notify} />,
    documents: <DocumentsPage onNotify={notify} />,
    organization: <OrganizationPage onNotify={notify} />,
    salary: <SalaryPage onNotify={notify} />,
    performance: <PerformancePage onNotify={notify} />,
    reports: <ReportsPage />,
    audit: <AuditPage />,
  };

  return (
    <div className={`att staff-root${isSideCollapsed ? ' is-side-collapsed' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      <aside className="att-side no-print" aria-label={t('staff_title', 'Staff Management')}>
        <div className="att-side-head">
          {!isSideCollapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Icon name="daily" size={20} /></span>
              <div className="att-side-meta">
                <strong>{t('staff_title', 'Staff Management')}</strong>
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
                    className={tab === k ? 'on' : ''}
                    onClick={e => {
                      setTab(k);
                      e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                    }}
                    title={isSideCollapsed ? label : undefined}
                    aria-label={label}
                    aria-current={tab === k ? 'page' : undefined}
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
          <span>{new Date().toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </header>
        {views[tab]}
      </main>
      {toast && <div className="att-toast no-print" role="status">{toast}</div>}
    </div>
  );
}

export default function StaffManagementPage({
  currencySymbol = '₹',
  currencyCode = 'IN',
}: {
  currencySymbol?: string;
  currencyCode?: string;
} = {}): ReactNode {
  return (
    <StaffPrefsProvider currencySymbol={currencySymbol} currencyCode={currencyCode}>
      <StaffManagementShell />
    </StaffPrefsProvider>
  );
}
