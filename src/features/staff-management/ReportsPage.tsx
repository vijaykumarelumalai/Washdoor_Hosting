import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { branchName, useAttendanceDb } from '../attendance/attendanceEngine';
import { useStaff } from './staffStore';
import { downloadCsv } from './docUtils';
import Pager, { usePaged } from './Pager';
import type { StaffMember } from './staff.types';

type Cell = string | number;
interface Built { cols: string[]; rows: Cell[][] }

const REPORTS = [
  { key: 'employees', title: 'Employee list', desc: 'Full staff directory with job details' },
  { key: 'status', title: 'Active / inactive', desc: 'Employees by employment status' },
  { key: 'dept', title: 'Department-wise', desc: 'Team size and payroll per department' },
  { key: 'branch', title: 'Branch-wise', desc: 'Team size and payroll per branch' },
  { key: 'joining', title: 'Joining report', desc: 'Joining dates and time in service' },
  { key: 'salary', title: 'Salary summary', desc: 'Salary and bank overview' },
  { key: 'docs', title: 'Document status', desc: 'Required documents per employee' },
];
const box: CSSProperties = { border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card, #fff)' };
const monthly = (s: StaffMember): number =>
  s.salaryType === 'Monthly' ? s.baseSalary : s.salaryType === 'Daily' ? s.baseSalary * 26 : s.baseSalary * 8 * 26;
const inr = (n: number): string => 'Rs ' + Math.round(n).toLocaleString('en-IN');

export default function ReportsPage(): ReactNode {
  const { db } = useAttendanceDb();
  const { staff } = useStaff();
  const [key, setKey] = useState('employees');
  const pg = usePaged(6);
  const report = REPORTS.find(r => r.key === key) ?? REPORTS[0];

  function build(): Built {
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
          return [d, m.length, m.filter(s => s.status === 'Active').length, inr(m.reduce((a, s) => a + monthly(s), 0))];
        }),
      };
    }
    if (key === 'branch') {
      return {
        cols: ['Branch', 'Employees', 'Active', 'Est. monthly payroll'],
        rows: db.branches.map(b => {
          const m = staff.filter(s => s.branchId === b.id);
          return [b.name, m.length, m.filter(s => s.status === 'Active').length, inr(m.reduce((a, s) => a + monthly(s), 0))];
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
        rows: staff.map(s => [s.code, s.name, s.salaryType, inr(s.baseSalary), inr(monthly(s)), s.bankName || '-']),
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

  const data = build();

  return (
    <div style={{ height: 'calc(100vh - 180px)', minHeight: 440, display: 'flex', gap: 12, overflow: 'hidden' }}>
      <div style={{ ...box, width: 250, flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--line)' }}><b>Reports</b></div>
        <div style={{ overflowY: 'auto', padding: 8, flex: 1 }}>
          {REPORTS.map(r => {
            const on = r.key === key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => { setKey(r.key); pg.setPage(1); }}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', padding: '9px 10px', marginBottom: 4,
                  borderRadius: 9, cursor: 'pointer', color: 'inherit',
                  border: '1px solid ' + (on ? 'var(--brand)' : 'transparent'),
                  background: on ? 'var(--brand-soft)' : 'transparent',
                }}
              >
                <b style={{ display: 'block' }}>{r.title}</b>
                <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>{r.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ ...box, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: 12, minHeight: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>{report.title}</h3>
            <div style={{ color: 'var(--mut)', fontSize: 12.5 }}>{data.rows.length} row(s). {report.desc}.</div>
          </div>
          <button type="button" className="primary" onClick={() => downloadCsv(`${report.key}-report.csv`, data.cols, data.rows)}>Export CSV</button>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', border: '1px solid var(--line)', borderRadius: 10 }}>
          <table style={{ width: '100%', tableLayout: 'fixed' }}>
            <thead>
              <tr>{data.cols.map(c => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {pg.slice(data.rows).map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => <td key={j} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</td>)}
                </tr>
              ))}
              {data.rows.length === 0 && <tr><td colSpan={data.cols.length} style={{ textAlign: 'center', color: 'var(--mut)' }}>No data.</td></tr>}
            </tbody>
            <tfoot><Pager pg={pg} total={data.rows.length} cols={data.cols.length} /></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}