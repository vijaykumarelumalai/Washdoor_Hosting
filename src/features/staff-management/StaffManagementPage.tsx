import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../attendance/attendanceUi';
import StaffDashboard from './StaffDashboard';
import EmployeesPage from './EmployeesPage';
import OrganizationPage from './OrganizationPage';
import DocumentsPage from './DocumentsPage';
import PerformancePage from './PerformancePage';
import SalaryPage from './SalaryPage';
import ReportsPage from './ReportsPage';
import AuditPage from './AuditPage';
import TabbedPage from './TabbedPage';
import '../attendance/attendance.css';

type StaffTab = 'dashboard' | 'employees' | 'organization' | 'pay' | 'insights';

const TITLES: Record<StaffTab, [string, string]> = {
  dashboard: ['Staff Dashboard', 'Total staff, present and absent today, department and branch summary.'],
  employees: ['Employees', 'Add and edit employees, and view or upload their documents.'],
  organization: ['Organization', 'Create and manage departments, roles and branches, then assign them to employees.'],
  pay: ['Pay & Performance', 'Salary and bank details, and monthly performance reviews.'],
  insights: ['Reports & Audit', 'Export people reports and see who changed what.'],
};

const NAV_GROUPS: { label: string; keys: StaffTab[] }[] = [
  { label: 'OVERVIEW', keys: ['dashboard'] },
  { label: 'PEOPLE', keys: ['employees', 'organization'] },
  { label: 'PAY & INSIGHTS', keys: ['pay', 'insights'] },
];

const ICONS: Record<StaffTab, 'dashboard' | 'branches'> = {
  dashboard: 'dashboard',
  employees: 'branches',
  organization: 'branches',
  pay: 'dashboard',
  insights: 'dashboard',
};

export default function StaffManagementPage(): ReactNode {
  const [tab, setTab] = useState<StaffTab>('dashboard');
  const [isSideCollapsed, setIsSideCollapsed] = useState(false);
  const [title, desc] = TITLES[tab];

  return (
    <div className={`att${isSideCollapsed ? ' is-side-collapsed' : ''}`}>
      <aside className="att-side no-print" aria-label="Staff Management sidebar">
        <div className="att-side-head">
          {!isSideCollapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Icon name="branches" size={20} /></span>
              <div className="att-side-meta"><strong>Staff Management</strong></div>
            </div>
          )}
          <button
            type="button"
            className="att-side-toggle"
            onClick={() => setIsSideCollapsed(c => !c)}
            aria-label={isSideCollapsed ? 'Expand panel' : 'Collapse panel'}
            aria-expanded={!isSideCollapsed}
          >
            <Icon name={isSideCollapsed ? 'chevronsRight' : 'chevronsLeft'} size={16} />
          </button>
        </div>
        <nav className="att-nav" aria-label="Staff Management sections">
          {NAV_GROUPS.map(g => (
            <div key={g.label} className="grp">
              <p>{g.label}</p>
              {g.keys.map(k => (
                <button
                  key={k}
                  type="button"
                  className={tab === k ? 'on' : ''}
                  onClick={() => setTab(k)}
                  title={isSideCollapsed ? TITLES[k][0] : undefined}
                  aria-current={tab === k ? 'page' : undefined}
                >
                  <span className="att-nav-lbl"><Icon name={ICONS[k]} size={16} /><span>{TITLES[k][0]}</span></span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <main className="att-main">
        <header className="att-head">
          <div><h2>{title}</h2><p>{desc}</p></div>
          <span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </header>
        {tab === 'dashboard' ? <StaffDashboard />
          : tab === 'employees' ? (
            <TabbedPage tabs={[
              { label: 'Employee list', node: <EmployeesPage /> },
              { label: 'Documents', node: <DocumentsPage /> },
            ]} />
          )
          : tab === 'organization' ? <OrganizationPage />
          : tab === 'pay' ? (
            <TabbedPage tabs={[
              { label: 'Salary & Bank', node: <SalaryPage /> },
              { label: 'Performance', node: <PerformancePage /> },
            ]} />
          )
          : (
            <TabbedPage tabs={[
              { label: 'Reports', node: <ReportsPage /> },
              { label: 'Audit Log', node: <AuditPage /> },
            ]} />
          )}
      </main>
    </div>
  );
}