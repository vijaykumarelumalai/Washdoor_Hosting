import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { branchName, useAttendanceDb } from '../attendance/attendanceEngine';
import { Card, Icon, Tbl } from '../attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { monthlyEstimate, useStaff } from './staffStore';
import { useStaffPrefs } from './staffPrefs';
import DocumentsPage from './DocumentsPage';
import type { StaffMember, StaffStatus } from './staff.types';

type Cell = string | number;
interface Built {
  cols: string[];
  exportRows: Cell[][];
  richRows: ReactNode[][];
}

const STATUS_BADGE: Record<StaffStatus, { cls: string; key: string }> = {
  Active: { cls: 'is-active', key: 'staff_status_active' },
  Probation: { cls: 'is-probation', key: 'staff_status_probation' },
  'On Leave': { cls: 'is-leave', key: 'staff_status_on_leave' },
  Inactive: { cls: 'is-inactive', key: 'staff_status_inactive' },
};

const REPORTS = [
  { key: 'employees', titleKey: 'staff_rep_employees', title: 'Employee list', desc: 'Full staff directory with job details' },
  { key: 'status', titleKey: 'staff_rep_status', title: 'Active / inactive', desc: 'Employees by employment status' },
  { key: 'dept', titleKey: 'staff_rep_dept', title: 'Department-wise', desc: 'Team size and payroll per department' },
  { key: 'branch', titleKey: 'staff_rep_branch', title: 'Branch-wise', desc: 'Team size and payroll per branch' },
  { key: 'joining', titleKey: 'staff_rep_joining', title: 'Joining report', desc: 'Joining dates and time in service' },
  { key: 'salary', titleKey: 'staff_rep_salary', title: 'Salary summary', desc: 'Salary and bank overview' },
  { key: 'docs', titleKey: 'staff_rep_docs', title: 'Document status', desc: 'ID proofs, expiry tracking, upload & preview' },
];

export default function ReportsPage({
  initialKey,
  onNotify,
}: {
  initialKey?: string;
  onNotify?: (msg: string) => void;
} = {}): ReactNode {
  const { db } = useAttendanceDb();
  const { staff, loading, error, reload } = useStaff();
  const { formatMoney, t } = useStaffPrefs();
  const [key, setKey] = useState(initialKey || 'employees');
  const [query, setQuery] = useState('');
  const report = REPORTS.find(r => r.key === key) ?? REPORTS[0];

  const renderStatusPill = (status: StaffStatus): ReactNode => {
    const info = STATUS_BADGE[status] ?? STATUS_BADGE.Active;
    return (
      <span className={`staff-grid-badge ${info.cls}`}>
        <i aria-hidden="true" />
        {t(info.key, status)}
      </span>
    );
  };

  const renderDocPill = (present: boolean): ReactNode => (
    <span className={`staff-grid-badge ${present ? 'is-yes' : 'is-no'}`}>
      <Icon name={present ? 'check' : 'close'} size={11} />
      {present ? t('staff_yes', 'Yes') : t('staff_no', 'No')}
    </span>
  );

  function build(pdfSafe = false): Built {
    const inr = (n: number): string => formatMoney(n, { pdfSafe });
    const has = (s: StaffMember, docType: string): boolean => s.documents.some(d => d.type === docType && Boolean(d.fileName));
    const hasTxt = (s: StaffMember, docType: string): string => (has(s, docType) ? 'Yes' : 'No');

    if (key === 'status') {
      const list: StaffStatus[] = ['Active', 'Probation', 'On Leave', 'Inactive'];
      const exportRows: Cell[][] = [];
      const richRows: ReactNode[][] = [];
      for (const x of list) {
        const n = staff.filter(s => s.status === x).length;
        const pct = staff.length ? Math.round((n / staff.length) * 100) : 0;
        exportRows.push([x, n, `${pct}%`]);
        richRows.push([
          renderStatusPill(x),
          <span className="staff-grid-chip is-count">{n}</span>,
          <div className="staff-grid-progress">
            <div className="staff-grid-progress-track">
              <div className={`staff-grid-progress-fill ${STATUS_BADGE[x].cls}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="staff-grid-mono">{pct}%</span>
          </div>,
        ]);
      }
      return { cols: ['Status', 'Employees', 'Share'], exportRows, richRows };
    }

    if (key === 'dept') {
      const list = [...new Set(staff.map(s => s.dept || 'Unassigned'))];
      const exportRows: Cell[][] = [];
      const richRows: ReactNode[][] = [];
      for (const d of list) {
        const m = staff.filter(s => (s.dept || 'Unassigned') === d);
        const activeCount = m.filter(s => s.status === 'Active').length;
        const payroll = inr(m.reduce((a, s) => a + monthlyEstimate(s), 0));
        exportRows.push([d, m.length, activeCount, payroll]);
        richRows.push([
          <span className="staff-grid-chip">{d}</span>,
          <span className="staff-grid-chip is-count">{m.length}</span>,
          <span className="staff-grid-badge is-yes">{activeCount}</span>,
          <strong className="staff-grid-money">{payroll}</strong>,
        ]);
      }
      return { cols: ['Department', 'Employees', 'Active', 'Est. monthly payroll'], exportRows, richRows };
    }

    if (key === 'branch') {
      const exportRows: Cell[][] = [];
      const richRows: ReactNode[][] = [];
      for (const b of db.branches) {
        const m = staff.filter(s => s.branchId === b.id);
        const activeCount = m.filter(s => s.status === 'Active').length;
        const payroll = inr(m.reduce((a, s) => a + monthlyEstimate(s), 0));
        exportRows.push([b.name, m.length, activeCount, payroll]);
        richRows.push([
          <strong className="staff-grid-strong">{b.name}</strong>,
          <span className="staff-grid-chip is-count">{m.length}</span>,
          <span className="staff-grid-badge is-yes">{activeCount}</span>,
          <strong className="staff-grid-money">{payroll}</strong>,
        ]);
      }
      return { cols: ['Branch', 'Employees', 'Active', 'Est. monthly payroll'], exportRows, richRows };
    }

    if (key === 'joining') {
      const now = new Date();
      const sorted = [...staff].sort((a, b) => (b.joinDate || '').localeCompare(a.joinDate || ''));
      const exportRows: Cell[][] = [];
      const richRows: ReactNode[][] = [];
      for (const s of sorted) {
        let tenure = '-';
        if (s.joinDate) {
          const j = new Date(s.joinDate);
          const months = (now.getFullYear() - j.getFullYear()) * 12 + now.getMonth() - j.getMonth();
          tenure = months >= 12 ? `${Math.floor(months / 12)} yr ${months % 12} mo` : `${Math.max(0, months)} mo`;
        }
        exportRows.push([s.code, s.name, s.joinDate || '-', tenure]);
        richRows.push([
          <span className="staff-grid-code">{s.code}</span>,
          <strong className="staff-grid-strong">{s.name}</strong>,
          <span className="staff-grid-mono">{s.joinDate || '-'}</span>,
          <span className="staff-grid-chip">{tenure}</span>,
        ]);
      }
      return { cols: ['Code', 'Name', 'Joined', 'In service'], exportRows, richRows };
    }

    if (key === 'salary') {
      const exportRows: Cell[][] = [];
      const richRows: ReactNode[][] = [];
      for (const s of staff) {
        const base = inr(s.baseSalary);
        const est = inr(monthlyEstimate(s));
        exportRows.push([s.code, s.name, s.salaryType, base, est, s.bankName || '-']);
        richRows.push([
          <span className="staff-grid-code">{s.code}</span>,
          <strong className="staff-grid-strong">{s.name}</strong>,
          <span className="staff-grid-chip">{s.salaryType}</span>,
          <span className="staff-grid-mono">{base}</span>,
          <strong className="staff-grid-money">{est}</strong>,
          <span>{s.bankName || '-'}</span>,
        ]);
      }
      return { cols: ['Code', 'Name', 'Salary type', 'Salary', 'Monthly est.', 'Bank'], exportRows, richRows };
    }

    if (key === 'docs') {
      const exportRows: Cell[][] = [];
      const richRows: ReactNode[][] = [];
      for (const s of staff) {
        const hasAadhaar = has(s, 'Aadhaar');
        const hasPan = has(s, 'PAN');
        const hasAddr = has(s, 'Address proof');
        exportRows.push([s.code, s.name, hasTxt(s, 'Aadhaar'), hasTxt(s, 'PAN'), hasTxt(s, 'Address proof')]);
        richRows.push([
          <span className="staff-grid-code">{s.code}</span>,
          <strong className="staff-grid-strong">{s.name}</strong>,
          renderDocPill(hasAadhaar),
          renderDocPill(hasPan),
          renderDocPill(hasAddr),
        ]);
      }
      return { cols: ['Code', 'Name', 'Aadhaar', 'PAN', 'Address proof'], exportRows, richRows };
    }

    const exportRows: Cell[][] = [];
    const richRows: ReactNode[][] = [];
    for (const s of staff) {
      const br = branchName(db, s.branchId);
      exportRows.push([s.code, s.name, s.dept || '-', s.role || '-', br, s.joinDate || '-', s.status, s.phone || '-']);
      richRows.push([
        <span className="staff-grid-code">{s.code}</span>,
        <strong className="staff-grid-strong">{s.name}</strong>,
        <span className="staff-grid-chip">{s.dept || '-'}</span>,
        <span>{s.role || '-'}</span>,
        <span>{br}</span>,
        <span className="staff-grid-mono">{s.joinDate || '-'}</span>,
        renderStatusPill(s.status),
        <span className="staff-grid-mono">{s.phone || '-'}</span>,
      ]);
    }
    return {
      cols: ['Code', 'Name', 'Department', 'Designation', 'Branch', 'Joined', 'Status', 'Phone'],
      exportRows,
      richRows,
    };
  }

  const data = build(false);
  const exportData = build(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return { richRows: data.richRows, exportRows: exportData.exportRows };
    }
    const richRows: ReactNode[][] = [];
    const exportRows: Cell[][] = [];
    data.exportRows.forEach((row, idx) => {
      if (row.some(cell => String(cell).toLowerCase().includes(q))) {
        richRows.push(data.richRows[idx]);
        exportRows.push(exportData.exportRows[idx]);
      }
    });
    return { richRows, exportRows };
  }, [data.exportRows, data.richRows, exportData.exportRows, query]);

  return (
    <div className={`staff-split staff-split-tall${key === 'docs' ? ' is-docs-view' : ''}`}>
      <Card title={t('staff_rep_types', 'Report Types')} icon={<Icon name="reports" size={16} />}>
        <div className="staff-side-list">
          {REPORTS.map(r => {
            const on = r.key === key;
            return (
              <button
                key={r.key}
                type="button"
                className={`staff-side-item${on ? ' on' : ''}`}
                onClick={() => {
                  setKey(r.key);
                  setQuery('');
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <b style={{ display: 'block' }}>{t(r.titleKey, r.title)}</b>
                  <small>{r.desc}</small>
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {key === 'docs' ? (
        <div className="staff-rep-docs-view">
          <div className="att-card staff-rep-docs-head">
            <div className="att-card-title">
              <span className="att-card-ico"><Icon name="regularize" size={16} /></span>
              <div>
                <h3>{t('staff_rep_docs', 'Document status')}</h3>
                <p className="att-note" style={{ margin: 0 }}>{report.desc}.</p>
              </div>
            </div>
            <StaffExportBar
              filenameBase={`staff-${report.key}-report`}
              title={`Washdoor Staff Report: ${report.title}`}
              head={exportData.cols}
              rows={filtered.exportRows}
            />
          </div>
          <DocumentsPage onNotify={onNotify} />
        </div>
      ) : (
        <Card
          title={t(report.titleKey, report.title)}
          icon={<Icon name="reports" size={16} />}
          right={
            <StaffExportBar
              filenameBase={`staff-${report.key}-report`}
              title={`Washdoor Staff Report: ${report.title}`}
              head={exportData.cols}
              rows={filtered.exportRows}
            />
          }
        >
          <div className="staff-split-body">
            <div className="staff-rep-toolbar">
              <div className="staff-rep-meta">
                <span className="staff-rep-count">{t('staff_rep_rows', { count: filtered.richRows.length })}</span>
                <span className="att-note">{report.desc}.</span>
              </div>
              <label className="staff-rep-search">
                <Icon name="search" size={14} />
                <input
                  type="search"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={t('staff_search_placeholder', 'Filter table rows...')}
                  aria-label="Filter report table"
                />
              </label>
            </div>
            <Tbl
              resizable
              resizeKey={`washdoor_staff_reports_${key}_col_widths`}
              className="staff-rep-tbl"
              head={data.cols}
              rows={filtered.richRows}
              defaultPageSize={10}
              empty={loading && staff.length === 0 ? 'Loading report...' : error ? error : t('staff_no_data', 'No matching rows found.')}
            />
            {error && !loading && (
              <div className="staff-err" role="alert">
                <span>{error}</span>
                <button type="button" className="mini" onClick={() => { void reload(); }}>
                  {t('staff_refresh', 'Refresh')}
                </button>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
