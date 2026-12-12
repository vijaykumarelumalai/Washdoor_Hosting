import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Card, ExportBar, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { branchName, useAttendanceDb } from '../attendance/attendanceEngine';
import { nextStaffCode, useStaff } from './staffStore';
import EmployeeForm from './EmployeeForm';
import StaffSelect from './StaffSelect';
import { useStaffPrefs } from './staffPrefs';
import type { StaffFormData } from './EmployeeForm';
import type { SalaryType, StaffMember, StaffStatus } from './staff.types';

const SALARY_TYPES: SalaryType[] = ['Monthly', 'Weekly', 'Daily', 'Hourly', 'Garment-based', 'Delivery-based', 'Contract'];
const STATUS_KEYS: Record<StaffStatus, string> = {
  Active: 'staff_status_active',
  Probation: 'staff_status_probation',
  'On Leave': 'staff_status_on_leave',
  Inactive: 'staff_status_inactive',
};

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
  const { formatMoney, t } = useStaffPrefs();
  const [formModal, setFormModal] = useState<FormModalState>({ open: false });
  const [viewId, setViewId] = useState('');
  const [q, setQ] = useState('');
  const [branch, setBranch] = useState('');
  const [salType, setSalType] = useState('');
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
  const existingUsernames = staff
    .filter(s => s.id !== formModal.id && s.username?.trim())
    .map(s => s.username.trim().toLowerCase());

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

  const hasFilter = Boolean(q || branch || salType || status);
  const clearFilters = (): void => {
    setQ('');
    setBranch('');
    setSalType('');
    setStatus('');
  };

  const list = staff.filter(s =>
    (!branch || s.branchId === branch) &&
    (!salType || s.salaryType === salType) &&
    (!status || s.status === status) &&
    (!q || (s.name + s.code + s.phone).toLowerCase().includes(q.toLowerCase()))
  );

  const exportHead = ['Code', 'Name', 'Branch', 'Designation', 'Department', 'Salary Type', 'Salary', 'Status', 'Phone'];
  const exportRows: (string | number)[][] = list.map((s: StaffMember) => [
    s.code,
    s.name,
    branchName(db, s.branchId),
    s.role,
    s.dept,
    s.salaryType,
    s.baseSalary,
    s.status,
    s.phone,
  ]);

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
        ['Salary', `${formatMoney(viewed.baseSalary)} / ${viewed.salaryType.toLowerCase()} (${viewed.payMode || 'Bank Transfer'})`],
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
        <Stat label={t('staff_all_employees', 'All employees')} value={staff.length} sub={t('staff_registered_team', 'Registered team')} icon={<Icon name="daily" size={18} />} />
        <Stat label={t('staff_active', 'Active')} value={staff.filter(s => s.status === 'Active').length} tone="ok" sub={t('staff_active_employment', 'Active employment')} icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_on_probation', 'On probation')} value={staff.filter(s => s.status === 'Probation').length} tone="warn" sub={t('staff_pending_confirm', 'Pending confirmation')} icon={<Icon name="shifts" size={18} />} />
        <Stat label={t('staff_inactive', 'Inactive')} value={staff.filter(s => s.status === 'Inactive').length} tone="bad" sub={t('staff_not_active_sub', 'Not currently active')} icon={<Icon name="close" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>{t('staff_search', 'Search')}</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  value={q}
                  onChange={e => setQ(e.target.value)}
                  placeholder={t('staff_ph_search_emp', 'Name, ID, or phone...')}
                  aria-label="Search employee"
                />
              </div>
            </div>
            <Fld label={t('staff_branch', 'Branch')}>
              <StaffSelect
                value={branch}
                onChange={setBranch}
                placeholder={t('staff_all_branches', 'All branches')}
                options={db.branches.map(b => ({ value: b.id, label: b.name }))}
                aria-label="Filter by branch"
              />
            </Fld>
            <Fld label={t('staff_salary_type', 'Salary Type')}>
              <StaffSelect
                value={salType}
                onChange={setSalType}
                placeholder={t('staff_all_salary_types', 'All salary types')}
                options={SALARY_TYPES}
                aria-label="Filter by salary type"
              />
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">{t('staff_showing', 'Showing')}<strong>{list.length}</strong>{t('staff_of', 'of')}<strong>{staff.length}</strong></span>
            {hasFilter && (
              <button type="button" className="mini cancel" onClick={clearFilters}>
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
            <button type="button" className="primary" onClick={() => setFormModal({ open: true })}>
              {t('staff_btn_add_employee', '+ Add Employee')}
            </button>
          </div>
        </div>
        <div className="staff-filter-foot">
          <div className="staff-filter-pills" role="group" aria-label="Quick status filters">
            <button type="button" className={`staff-filter-pill${!status ? ' on' : ''}`} onClick={() => setStatus('')}>
              {t('staff_all', 'All')} <span className="staff-pill-cnt">{staff.length}</span>
            </button>
            {STATUS_OPTIONS.map(st => (
              <button key={st} type="button" className={`staff-filter-pill${status === st ? ' on' : ''}`} onClick={() => setStatus(status === st ? '' : st)}>
                {t(STATUS_KEYS[st], st)} <span className="staff-pill-cnt">{staff.filter(x => x.status === st).length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <Card
        title={t('staff_employee_directory', 'Employee Directory')}
        icon={<Icon name="daily" size={16} />}
        right={<ExportBar filenameBase="staff-directory" title="Washdoor Staff Directory" head={exportHead} rows={exportRows} />}
      >
        <Tbl
          head={[
            t('staff_col_employee', 'Employee'),
            t('staff_col_branch', 'Branch'),
            t('staff_col_designation', 'Designation'),
            t('staff_col_department', 'Department'),
            t('staff_col_salary_type', 'Salary & Type'),
            t('staff_col_status', 'Status'),
            t('staff_col_action', 'Action'),
          ]}
          defaultPageSize={10}
          empty={t('staff_no_employees', 'No employees found.')}
          rows={list.map(s => [
            <div className="staff-emp" key={s.id}>
              <span className="staff-avatar">{initials(s.name)}</span>
              <div className="staff-emp-meta">
                <b>{s.name}</b>
                <small>{s.code}</small>
              </div>
            </div>,
            branchName(db, s.branchId),
            s.role || '-',
            s.dept || '-',
            <div className="staff-emp-meta">
              <b>{s.salaryType}</b>
              <small>{formatMoney(s.baseSalary)}</small>
            </div>,
            <span className={`att-badge ${STATUS_CLASS[s.status]}`}>{t(STATUS_KEYS[s.status], s.status)}</span>,
            <div className="att-inline">
              <button type="button" className="mini" onClick={() => setViewId(s.id)}>
                <Icon name="eye" size={13} /> {t('staff_view', 'View')}
              </button>
              <button type="button" className="mini" onClick={() => setFormModal({ open: true, id: s.id })}>
                <Icon name="edit" size={13} /> {t('staff_edit', 'Edit')}
              </button>
            </div>,
          ])}
        />
      </Card>

      {formModal.open && (
        <EmployeeForm
          key={formModal.id ?? 'new'}
          initial={editing}
          defaultCode={defaultCode}
          existingCodes={existingCodes}
          existingUsernames={existingUsernames}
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
          <div className="att-modal staff-emp-modal staff-emp-dialog" onClick={e => e.stopPropagation()}>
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
              <button type="button" className="cancel" onClick={() => setViewId('')}>{t('staff_close', 'Close')}</button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const id = viewed.id;
                  setViewId('');
                  setFormModal({ open: true, id });
                }}
              >
                <Icon name="edit" size={14} /> {t('staff_edit_employee', 'Edit employee')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
