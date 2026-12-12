import { useState } from 'react';
import type { ReactNode } from 'react';
import { branchName, useAttendanceDb } from '../attendance/attendanceEngine';
import { Card, ExportBar, Icon, Tbl } from '../attendance/attendanceUi';
import { monthlyEstimate, useStaff } from './staffStore';
import { useStaffPrefs } from './staffPrefs';
import type { StaffMember } from './staff.types';

type Cell = string | number;
interface Built { cols: string[]; rows: Cell[][] }

const REPORTS = [
  { key: 'employees', titleKey: 'staff_rep_employees', title: 'Employee list', desc: 'Full staff directory with job details' },
  { key: 'status', titleKey: 'staff_rep_status', title: 'Active / inactive', desc: 'Employees by employment status' },
  { key: 'dept', titleKey: 'staff_rep_dept', title: 'Department-wise', desc: 'Team size and payroll per department' },
  { key: 'branch', titleKey: 'staff_rep_branch', title: 'Branch-wise', desc: 'Team size and payroll per branch' },
  { key: 'joining', titleKey: 'staff_rep_joining', title: 'Joining report', desc: 'Joining dates and time in service' },
  { key: 'salary', titleKey: 'staff_rep_salary', title: 'Salary summary', desc: 'Salary and bank overview' },
  { key: 'docs', titleKey: 'staff_rep_docs', title: 'Document status', desc: 'Required documents per employee' },
];

export default function ReportsPage(): ReactNode {
  const { db } = useAttendanceDb();
  const { staff } = useStaff();
  const { formatMoney, t } = useStaffPrefs();
  const [key, setKey] = useState('employees');
  const report = REPORTS.find(r => r.key === key) ?? REPORTS[0];

  function build(pdfSafe = false): Built {
    const inr = (n: number): string => formatMoney(n, { pdfSafe });
    const has = (s: StaffMember, t: string): string => (s.documents.some(d => d.type === t && d.fileName) ? 'Yes' : 'No');
    if (key === 'status') {
      const list = ['Active', 'Probation', 'On Leave', 'Inactive'];
      return {
        cols: ['Status', 'Employees', 'Share'],
        rows: list.map(x => {
          const n = staff.filter(s => s.status === x).length;
          return [x, n, staff.length ? Math.round((n / staff.length) * 100) + '%' : '0%'];
        }),
      };
    }
    if (key === 'dept') {
      const list = [...new Set(staff.map(s => s.dept || 'Unassigned'))];
      return {
        cols: ['Department', 'Employees', 'Active', 'Est. monthly payroll'],
        rows: list.map(d => {
          const m = staff.filter(s => (s.dept || 'Unassigned') === d);
          return [d, m.length, m.filter(s => s.status === 'Active').length, inr(m.reduce((a, s) => a + monthlyEstimate(s), 0))];
        }),
      };
    }
    if (key === 'branch') {
      return {
        cols: ['Branch', 'Employees', 'Active', 'Est. monthly payroll'],
        rows: db.branches.map(b => {
          const m = staff.filter(s => s.branchId === b.id);
          return [b.name, m.length, m.filter(s => s.status === 'Active').length, inr(m.reduce((a, s) => a + monthlyEstimate(s), 0))];
        }),
      };
    }
    if (key === 'joining') {
      const now = new Date();
      return {
        cols: ['Code', 'Name', 'Joined', 'In service'],
        rows: [...staff]
          .sort((a, b) => (b.joinDate || '').localeCompare(a.joinDate || ''))
          .map(s => {
            if (!s.joinDate) return [s.code, s.name, '-', '-'];
            const j = new Date(s.joinDate);
            const months = (now.getFullYear() - j.getFullYear()) * 12 + now.getMonth() - j.getMonth();
            return [s.code, s.name, s.joinDate, months >= 12 ? `${Math.floor(months / 12)} yr ${months % 12} mo` : `${Math.max(0, months)} mo`];
          }),
      };
    }
    if (key === 'salary') {
      return {
        cols: ['Code', 'Name', 'Salary type', 'Salary', 'Monthly est.', 'Bank'],
        rows: staff.map(s => [s.code, s.name, s.salaryType, inr(s.baseSalary), inr(monthlyEstimate(s)), s.bankName || '-']),
      };
    }
    if (key === 'docs') {
      return {
        cols: ['Code', 'Name', 'Aadhaar', 'PAN', 'Address proof'],
        rows: staff.map(s => [s.code, s.name, has(s, 'Aadhaar'), has(s, 'PAN'), has(s, 'Address proof')]),
      };
    }
    return {
      cols: ['Code', 'Name', 'Department', 'Designation', 'Branch', 'Joined', 'Status', 'Phone'],
      rows: staff.map(s => [s.code, s.name, s.dept || '-', s.role || '-', branchName(db, s.branchId), s.joinDate || '-', s.status, s.phone || '-']),
    };
  }

  const data = build(false);
  const exportData = build(true);

  return (
    <div className="staff-split staff-split-tall">
      <Card title={t('staff_rep_types', 'Report Types')} icon={<Icon name="reports" size={16} />}>
        <div className="staff-side-list">
          {REPORTS.map(r => {
            const on = r.key === key;
            return (
              <button
                key={r.key}
                type="button"
                className={`staff-side-item${on ? ' on' : ''}`}
                onClick={() => setKey(r.key)}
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

      <Card
        title={t(report.titleKey, report.title)}
        icon={<Icon name="reports" size={16} />}
        right={<ExportBar filenameBase={`staff-${report.key}-report`} title={`Washdoor Staff Report: ${report.title}`} head={exportData.cols} rows={exportData.rows} />}
      >
        <div className="staff-split-body">
          <p className="att-note" style={{ marginBottom: 12 }}>
            {t('staff_rep_rows', { count: data.rows.length })} {report.desc}.
          </p>
          <Tbl head={data.cols} rows={data.rows} defaultPageSize={10} empty="No data." />
        </div>
      </Card>
    </div>
  );
}
