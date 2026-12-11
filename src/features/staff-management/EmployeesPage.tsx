import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Card, ExportBar, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { branchName, useAttendanceDb } from '../attendance/attendanceEngine';
import { nextStaffCode, useStaff } from './staffStore';
import EmployeeForm from './EmployeeForm';
import type { StaffFormData } from './EmployeeForm';
import type { EmploymentType, SalaryType, StaffMember, StaffStatus } from './staff.types';

const EMPLOYMENT_TYPES: EmploymentType[] = ['Full-time', 'Part-time', 'Contract', 'Intern', 'Temporary'];
const SALARY_TYPES: SalaryType[] = ['Monthly', 'Weekly', 'Daily', 'Hourly', 'Garment-based', 'Delivery-based', 'Contract'];
const STATUS_OPTIONS: StaffStatus[] = ['Active', 'Probation', 'On Leave', 'Inactive'];

const STATUS_CLASS: Record<StaffStatus, string> = {
  Active: 't-present',
  Probation: 't-pending',
  'On Leave': 't-leave',
  Inactive: 't-absent',
};

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

type FormModalState = { open: false } | { open: true; id?: string };

export default function EmployeesPage({ onNotify }: { onNotify?: (msg: string) => void }): ReactNode {
  const { db } = useAttendanceDb();
  const { staff, addStaff, updateStaff } = useStaff();
  const [formModal, setFormModal] = useState<FormModalState>({ open: false });
  const [viewId, setViewId] = useState('');
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [branch, setBranch] = useState('');
  const [empType, setEmpType] = useState('');
  const [salType, setSalType] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!viewId) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setViewId('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewId]);

  const defaultCode = nextStaffCode(staff);
  const existingCodes = staff.map(s => s.code);

  const depts = [...new Set(staff.map(s => s.dept).filter(Boolean))];
  const editing = formModal.open && formModal.id ? staff.find(s => s.id === formModal.id) : undefined;

  const handleSave = (data: StaffFormData): void => {
    if (editing) {
      updateStaff(editing.id, data);
      onNotify?.(`${data.name} updated.`);
    } else {
      const created = addStaff(data);
      onNotify?.(`${created.name} added (${created.code}).`);
    }
    setFormModal({ open: false });
  };

  const hasFilter = Boolean(q || dept || branch || empType || salType || shiftId || status);
  const clearFilters = (): void => {
    setQ('');
    setDept('');
    setBranch('');
    setEmpType('');
    setSalType('');
    setShiftId('');
    setStatus('');
  };

  const shiftLabel = (id?: string): { name: string; time: string } | null => {
    if (!id) return null;
    const sh = db.shifts.find(x => x.id === id);
    return sh ? { name: sh.name, time: `${sh.start}-${sh.end}` } : null;
  };

  const list = staff.filter(s =>
    (!dept || s.dept === dept) &&
    (!branch || s.branchId === branch) &&
    (!empType || s.employmentType === empType) &&
    (!salType || s.salaryType === salType) &&
    (!shiftId || (shiftId === '__none__' ? !s.shiftId : s.shiftId === shiftId)) &&
    (!status || s.status === status) &&
    (!q || (s.name + s.code + s.phone).toLowerCase().includes(q.toLowerCase()))
  );

  const exportHead = ['Code', 'Name', 'Department', 'Designation', 'Branch', 'Shift', 'Employment Type', 'Salary Type', 'Joined', 'Status', 'Phone'];
  const exportRows: (string | number)[][] = list.map((s: StaffMember) => {
    const sh = shiftLabel(s.shiftId);
    return [
      s.code,
      s.name,
      s.dept,
      s.role,
      branchName(db, s.branchId),
      sh ? `${sh.name} (${sh.time})` : '-',
      s.employmentType,
      s.salaryType,
      s.joinDate,
      s.status,
      s.phone,
    ];
  });

  const viewed = viewId ? staff.find(x => x.id === viewId) : undefined;
  const profileRows: [string, string][] = viewed
    ? [
        ['Employee ID', viewed.code],
        ['Phone', viewed.phone || '-'],
        ['Email', viewed.email || '-'],
        ['Date of birth', viewed.dob || '-'],
        ['Gender', viewed.gender || '-'],
        ['Address', viewed.address || '-'],
        ['Referred person', viewed.refName ? `${viewed.refName}${viewed.refPhone ? ` (${viewed.refPhone})` : ''}` : '-'],
        ['Emergency contact', viewed.emergencyName ? `${viewed.emergencyName} (${viewed.emergencyPhone})` : '-'],
        ['Department', viewed.dept || '-'],
        ['Designation', viewed.role || '-'],
        ['Branch', branchName(db, viewed.branchId)],
        ['Shift', db.shifts.find(sh => sh.id === viewed.shiftId)?.name || '-'],
        ['Joined', viewed.joinDate || '-'],
        ['Employment type', viewed.employmentType],
        ['Salary', `Rs ${viewed.baseSalary.toLocaleString('en-IN')} / ${viewed.salaryType.toLowerCase()} (${viewed.payMode || 'Bank Transfer'})`],
        ['PF / ESI', `PF: ${viewed.pfApplicable ?? 'No'}${viewed.pfUan ? ` (${viewed.pfUan})` : ''} • ESI: ${viewed.esiApplicable ?? 'No'}${viewed.esiNumber ? ` (${viewed.esiNumber})` : ''}`],
        ['Bank', viewed.bankName ? `${viewed.bankName} - ${viewed.accountNo} (${viewed.ifsc || '-'})` : '-'],
        ['UPI', viewed.upiId ? `${viewed.upiId}${viewed.upiApp ? ` (${viewed.upiApp})` : ''}` : '-'],
        ['CRM access', viewed.crmAccess ? `Yes (${viewed.username}) - ${viewed.permissions.join(', ') || 'no modules'}` : 'No'],
        ['Documents', viewed.documents.filter(d => d.fileName).map(d => d.type).join(', ') || 'None uploaded'],
      ]
    : [];

  return (
    <>
      <div className="att-stats">
        <Stat label="All employees" value={staff.length} sub="Registered team" icon={<Icon name="daily" size={18} />} />
        <Stat label="Active" value={staff.filter(s => s.status === 'Active').length} tone="ok" sub="Active employment" icon={<Icon name="check" size={18} />} />
        <Stat label="On probation" value={staff.filter(s => s.status === 'Probation').length} tone="warn" sub="Pending confirmation" icon={<Icon name="shifts" size={18} />} />
        <Stat label="Inactive" value={staff.filter(s => s.status === 'Inactive').length} tone="bad" sub="Not currently active" icon={<Icon name="close" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>Search</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  value={q}
                  onChange={e => setQ(e.target.value)}
                  placeholder="Name, ID, or phone..."
                  aria-label="Search employee"
                />
              </div>
            </div>
            <Fld label="Department">
              <select value={dept} onChange={e => setDept(e.target.value)} aria-label="Filter by department">
                <option value="">All departments</option>
                {depts.map(d => <option key={d}>{d}</option>)}
              </select>
            </Fld>
            <Fld label="Branch">
              <select value={branch} onChange={e => setBranch(e.target.value)} aria-label="Filter by branch">
                <option value="">All branches</option>
                {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Fld>
            <Fld label="Shift">
              <select value={shiftId} onChange={e => setShiftId(e.target.value)} aria-label="Filter by shift">
                <option value="">All shifts</option>
                <option value="__none__">Not assigned</option>
                {db.shifts.map(sh => <option key={sh.id} value={sh.id}>{sh.name}</option>)}
              </select>
            </Fld>
            <Fld label="Employment Type">
              <select value={empType} onChange={e => setEmpType(e.target.value)} aria-label="Filter by employment type">
                <option value="">All types</option>
                {EMPLOYMENT_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </Fld>
            <Fld label="Salary Type">
              <select value={salType} onChange={e => setSalType(e.target.value)} aria-label="Filter by salary type">
                <option value="">All salary types</option>
                {SALARY_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </Fld>
            <Fld label="Status">
              <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status">
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map(st => <option key={st}>{st}</option>)}
              </select>
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">Showing<strong>{list.length}</strong>of<strong>{staff.length}</strong></span>
            {hasFilter && (
              <button type="button" className="mini cancel" onClick={clearFilters}>
                <Icon name="close" size={12} /> Clear
              </button>
            )}
            <button type="button" className="primary" onClick={() => setFormModal({ open: true })}>
              + Add Employee
            </button>
          </div>
        </div>
        <div className="staff-filter-foot">
          <div className="staff-filter-pills" role="group" aria-label="Quick status filters">
            <button type="button" className={`staff-filter-pill${!status ? ' on' : ''}`} onClick={() => setStatus('')}>
              All <span className="staff-pill-cnt">{staff.length}</span>
            </button>
            {STATUS_OPTIONS.map(st => (
              <button key={st} type="button" className={`staff-filter-pill${status === st ? ' on' : ''}`} onClick={() => setStatus(status === st ? '' : st)}>
                {st} <span className="staff-pill-cnt">{staff.filter(x => x.status === st).length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <Card
        title="Employee Directory"
        icon={<Icon name="daily" size={16} />}
        right={<ExportBar filenameBase="staff-directory" title="Washdoor Staff Directory" head={exportHead} rows={exportRows} />}
      >
        <Tbl
          head={['Employee', 'Department', 'Designation', 'Branch', 'Shift', 'Employment Type', 'Salary Type', 'Joined', 'Status', 'Action']}
          defaultPageSize={10}
          empty="No employees found."
          rows={list.map(s => {
            const sh = shiftLabel(s.shiftId);
            return [
              <div className="staff-emp" key={s.id}>
                <span className="staff-avatar">{initials(s.name)}</span>
                <div className="staff-emp-meta">
                  <b>{s.name}</b>
                  <small>{s.code}</small>
                </div>
              </div>,
              s.dept || '-',
              s.role || '-',
              branchName(db, s.branchId),
              sh ? (
                <div className="staff-emp-meta">
                  <b>{sh.name}</b>
                  <small>{sh.time}</small>
                </div>
              ) : (
                <span className="att-mut">-</span>
              ),
              <span className="att-badge t-leave">{s.employmentType || '-'}</span>,
              <div className="staff-emp-meta">
                <b>{s.salaryType}</b>
                <small>₹{s.baseSalary.toLocaleString('en-IN')}</small>
              </div>,
              s.joinDate || '-',
              <span className={`att-badge ${STATUS_CLASS[s.status]}`}>{s.status}</span>,
              <div className="att-inline">
                <button type="button" className="mini" onClick={() => setViewId(s.id)}>
                  <Icon name="eye" size={13} /> View
                </button>
                <button type="button" className="mini" onClick={() => setFormModal({ open: true, id: s.id })}>
                  <Icon name="edit" size={13} /> Edit
                </button>
              </div>,
            ];
          })}
        />
      </Card>

      {formModal.open && (
        <EmployeeForm
          key={formModal.id ?? 'new'}
          initial={editing}
          defaultCode={defaultCode}
          existingCodes={existingCodes}
          onSave={handleSave}
          onCancel={() => setFormModal({ open: false })}
        />
      )}

      {viewed && (
        <div
          className="att-modal-overlay att-view-modal-overlay"
          onClick={() => setViewId('')}
          role="dialog"
          aria-modal="true"
          aria-label={`Profile: ${viewed.name}`}
        >
          <div className="att-modal att-view-modal" onClick={e => e.stopPropagation()}>
            <div className="att-modal-head">
              <div className="att-inline">
                <h3>{viewed.name} ({viewed.code})</h3>
                <span className={`att-badge ${STATUS_CLASS[viewed.status]}`}>{viewed.status}</span>
              </div>
              <button type="button" className="att-modal-close" onClick={() => setViewId('')} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="staff-detail-grid">
                {profileRows.map(([k, v]) => (
                  <div key={k} className="staff-detail-item">
                    <span>{k}</span>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
            </div>
            <div className="att-modal-foot">
              <button type="button" className="cancel" onClick={() => setViewId('')}>Close</button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const id = viewed.id;
                  setViewId('');
                  setFormModal({ open: true, id });
                }}
              >
                <Icon name="edit" size={14} /> Edit employee
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
