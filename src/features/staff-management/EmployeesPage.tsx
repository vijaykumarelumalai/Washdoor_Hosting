import Pager, { usePaged } from './Pager';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Icon, Stat } from '../attendance/attendanceUi';
import { branchName, useAttendanceDb } from '../attendance/attendanceEngine';
import { useStaff } from './staffStore';
import EmployeeForm from './EmployeeForm';
import type { StaffFormData } from './EmployeeForm';
import type { StaffMember, StaffStatus } from './staff.types';

// Attendance badge colour used for each status
const STATUS_CLASS: Record<StaffStatus, string> = {
  Active: 't-present',
  Probation: 't-pending',
  'On Leave': 't-leave',
  Inactive: 't-absent',
};

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

// list = table, form = add/edit screen, view = read-only profile
type View = { mode: 'list' } | { mode: 'form'; id?: string } | { mode: 'view'; id: string };

export default function EmployeesPage(): ReactNode {
  const { db } = useAttendanceDb();
  const { staff, addStaff, updateStaff } = useStaff();
  const pg = usePaged(10);
  const [view, setView] = useState<View>({ mode: 'list' });
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [branch, setBranch] = useState('');
  const [status, setStatus] = useState('');
  const [message, setMessage] = useState('');

  const depts = [...new Set(staff.map(s => s.dept).filter(Boolean))];

  // ---------- Download the filtered list as a CSV file ----------
  function exportCsv(rows: StaffMember[]): void {
    const head = ['Code', 'Name', 'Department', 'Designation', 'Branch', 'Joined', 'Status', 'Phone'];
    const lines = rows.map(s =>
      [s.code, s.name, s.dept, s.role, branchName(db, s.branchId), s.joinDate, s.status, s.phone]
        .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'employees.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---------- Add / Edit screen ----------
  if (view.mode === 'form') {
    const editing = view.id ? staff.find(s => s.id === view.id) : undefined;
    const handleSave = (data: StaffFormData): void => {
      if (editing) {
        updateStaff(editing.id, data);
        setMessage(`${data.name} updated.`);
      } else {
        const created = addStaff(data);
        setMessage(`${created.name} added with ID ${created.code}.`);
      }
      setView({ mode: 'list' });
    };
    return (
      <EmployeeForm
        key={view.id ?? 'new'}
        initial={editing}
        onSave={handleSave}
        onCancel={() => setView({ mode: 'list' })}
      />
    );
  }

  // ---------- View (read-only profile) ----------
  if (view.mode === 'view') {
    const s = staff.find(x => x.id === view.id);
    if (!s) return null;
    const rows: [string, string][] = [
      ['Employee ID', s.code], ['Phone', s.phone || '-'], ['Email', s.email || '-'],
      ['Date of birth', s.dob || '-'], ['Gender', s.gender || '-'], ['Address', s.address || '-'],
      ['Emergency contact', s.emergencyName ? `${s.emergencyName} (${s.emergencyPhone})` : '-'],
      ['Department', s.dept], ['Designation', s.role || '-'], ['Branch', branchName(db, s.branchId)],
      ['Joined', s.joinDate || '-'], ['Employment type', s.employmentType],
      ['Salary', `Rs ${s.baseSalary.toLocaleString('en-IN')} / ${s.salaryType.toLowerCase()}`],
      ['Bank', s.bankName ? `${s.bankName} - ${s.accountNo}` : '-'],
      ['CRM access', s.crmAccess ? `Yes (${s.username}) - ${s.permissions.join(', ') || 'no modules'}` : 'No'],
      ['Documents', s.documents.filter(d => d.fileName).map(d => d.type).join(', ') || 'None uploaded'],
    ];
    return (
      <Card
        title={`${s.name} (${s.code})`}
        icon={<Icon name="daily" size={16} />}
        right={<span className={`att-badge ${STATUS_CLASS[s.status]}`}>{s.status}</span>}
      >
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', gap: 16, padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
            <span style={{ width: 170, color: 'var(--mut)' }}>{k}</span>
            <b style={{ fontWeight: 600 }}>{v}</b>
          </div>
        ))}
        <div className="att-inline" style={{ marginTop: 16 }}>
          <button type="button" onClick={() => setView({ mode: 'list' })}>Back to list</button>
          <button type="button" className="primary" onClick={() => setView({ mode: 'form', id: s.id })}>Edit</button>
        </div>
      </Card>
    );
  }

  // ---------- Employee list ----------
  const list = staff.filter(s =>
    (!dept || s.dept === dept) &&
    (!branch || s.branchId === branch) &&
    (!status || s.status === status) &&
    (!q || (s.name + s.code).toLowerCase().includes(q.toLowerCase()))
  );

  return (
    <>
      {message && <p className="att-note" role="status" style={{ marginBottom: 12 }}>{message}</p>}

      <div className="att-stats">
        <Stat label="All employees" value={staff.length} sub="Registered team members" icon={<Icon name="daily" size={18} />} />
        <Stat label="Active" value={staff.filter(s => s.status === 'Active').length} tone="ok" sub="Active employment" icon={<Icon name="check" size={18} />} />
        <Stat label="On probation" value={staff.filter(s => s.status === 'Probation').length} tone="warn" sub="Pending confirmation" icon={<Icon name="shifts" size={18} />} />
        <Stat label="Inactive" value={staff.filter(s => s.status === 'Inactive').length} tone="bad" sub="Not currently active" icon={<Icon name="close" size={18} />} />
      </div>

      <Card
        right={
          <button type="button" className="primary" onClick={() => { setMessage(''); setView({ mode: 'form' }); }}>
            + Add employee
          </button>
        }
      >
        <div className="att-form compact">
          <input
            style={{ flex: 1, minWidth: 220 }}
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search name or employee ID..."
            aria-label="Search employee"
          />
          <select value={dept} onChange={e => setDept(e.target.value)} aria-label="Filter by department">
            <option value="">All departments</option>
            {depts.map(d => <option key={d}>{d}</option>)}
          </select>
          <select value={branch} onChange={e => setBranch(e.target.value)} aria-label="Filter by branch">
            <option value="">All branches</option>
            {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option>Active</option>
            <option>Probation</option>
            <option>On Leave</option>
            <option>Inactive</option>
          </select>
        </div>

        <div className="att-scroll">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department</th>
                <th>Designation</th>
                <th>Branch</th>
                <th>Joined</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pg.slice(list).map(s => (
                <tr key={s.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        style={{
                          width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center',
                          background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 700, fontSize: 12,
                        }}
                      >
                        {initials(s.name)}
                      </span>
                      <div>
                        <b>{s.name}</b>
                        <div style={{ color: 'var(--mut)', fontSize: 12 }}>{s.code}</div>
                      </div>
                    </div>
                  </td>
                  <td>{s.dept}</td>
                  <td>{s.role || '-'}</td>
                  <td>{branchName(db, s.branchId)}</td>
                  <td>{s.joinDate || '-'}</td>
                  <td><span className={`att-badge ${STATUS_CLASS[s.status]}`}>{s.status}</span></td>
                  <td>
                    <div className="att-inline">
                      <button type="button" className="mini" onClick={() => setView({ mode: 'view', id: s.id })}>View</button>
                      <button type="button" className="mini" onClick={() => { setMessage(''); setView({ mode: 'form', id: s.id }); }}>Edit</button>
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--mut)' }}>No employees found.</td></tr>
              )}
            </tbody><tfoot><Pager pg={pg} total={list.length} cols={7} /></tfoot>
          </table>
        </div>

        <div className="att-pag">
          <div className="att-pag-info">
            <span>Showing <strong>{list.length}</strong> of <strong>{staff.length}</strong> employees</span>
            <button type="button" className="mini" onClick={() => exportCsv(list)}>Export CSV</button>
          </div>
        </div>
      </Card>
    </>
  );
}
