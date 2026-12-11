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

const TITLES: Record<StaffTab, [string, string]> = {
  dashboard: ['Staff Dashboard', 'Total staff, present and absent today, department and branch summary.'],
  employees: ['Employees', 'Directory, employee profiles, onboarding and status tracking.'],
  documents: ['Documents', 'Required ID proofs, expiry tracking and file uploads.'],
  organization: ['Organization', 'Manage departments, roles and branches, then assign team members.'],
  salary: ['Salary & Bank', 'Salary structure, PF/ESI, bank accounts, UPI details and CSV export.'],
  performance: ['Performance', 'Monthly performance ratings, attendance score and reviews.'],
  reports: ['Staff Reports', 'Directory, status, department, branch, joining, salary and document reports.'],
  audit: ['Audit History', 'Staff changes, salary updates, document uploads and review log.'],
};

const NAV_GROUPS: { label: string; keys: StaffTab[] }[] = [
  { label: 'OVERVIEW', keys: ['dashboard'] },
  { label: 'PEOPLE', keys: ['employees', 'documents', 'organization'] },
  { label: 'PAY & PERFORMANCE', keys: ['salary', 'performance'] },
  { label: 'ADMINISTRATION', keys: ['reports', 'audit'] },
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

export default function StaffManagementPage(): ReactNode {
  const [tab, setTab] = useState<StaffTab>('dashboard');
  const [isSideCollapsed, setIsSideCollapsed] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (msg: string): void => setToast(msg);
  const [title, desc] = TITLES[tab];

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
    <div className={`att staff-root${isSideCollapsed ? ' is-side-collapsed' : ''}`}>
      <aside className="att-side no-print" aria-label="Staff Management sidebar">
        <div className="att-side-head">
          {!isSideCollapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Icon name="daily" size={20} /></span>
              <div className="att-side-meta">
                <strong>Staff Management</strong>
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
          <span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </header>
        {views[tab]}
      </main>
      {toast && <div className="att-toast no-print" role="status">{toast}</div>}
    </div>
  );
}
