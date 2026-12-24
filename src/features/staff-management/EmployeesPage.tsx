import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { useAttendanceDb } from '../attendance/attendanceEngine';
import { nextStaffCode, useStaff } from './staffStore';
import EmployeeForm from './EmployeeForm';
import EmployeeViewProfile from './EmployeeViewProfile';
import StaffSelect from './StaffSelect';
import { confirmDialog } from './confirmDialog';
import { matchesSearch } from './tableSearch';
import { useStaffPrefs } from './staffPrefs';
import { useOrg } from './orgStore';
import { staffBranchLabel } from './staffApiAdapter';
import { staffErrorMessage } from '@/hooks/staff/staffHookUtils';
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
  const { staff, loading, error, addStaff, updateStaff, removeStaff } = useStaff();
  const { stores } = useOrg();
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

  const handleSave = async (data: StaffFormData): Promise<void> => {
    const code = data.code.trim().toUpperCase();
    const duplicate = staff.find(s => s.code.trim().toUpperCase() === code && s.id !== editing?.id);
    if (duplicate) {
  const message =
    `Employee code ${data.code} already exists (${duplicate.name}). Use a different code.`;

  throw new Error(message);
}
    try {
      if (editing) {
        await updateStaff(editing.id, data);
        onNotify?.(`${data.name} updated.`);
      } else {
        const created = await addStaff(data);
        onNotify?.(`${created.name} added (${created.code}).`);
      }
      setFormModal({ open: false });
    } catch (caught) {
      const message = staffErrorMessage(caught);
      onNotify?.(message);
      if (!editing) {
        const existing = staff.find(s => s.code.trim().toUpperCase() === code);
        if (existing && /was created, but saving profile\/documents failed/i.test(message)) {
          setFormModal({ open: true, id: existing.id });
        }
      }
      throw caught;
    }
  };
  const handleRemove = async (id: string, name: string): Promise<void> => {
    if (!(await confirmDialog(`Delete ${name}? This cannot be undone.`))) return;
    try {
      await removeStaff(id);
      onNotify?.(`${name} deleted.`);
    } catch (caught) {
      onNotify?.(staffErrorMessage(caught));
    }
  };

  const handleStatus = async (id: string, status: StaffStatus): Promise<void> => {
    try {
      await updateStaff(id, { status });
      onNotify?.(`Status changed to ${status}.`);
    } catch (caught) {
      onNotify?.(staffErrorMessage(caught));
    }
  };

  const list = staff.filter(s =>
    (!branch || s.branchId === branch) &&
    (!salType || s.salaryType === salType) &&
    (!status || s.status === status) &&
    matchesSearch(q, [s.name, s.code, s.phone, staffBranchLabel(s.branchId, db, stores), s.role, s.dept, s.salaryType, s.baseSalary, formatMoney(s.baseSalary), s.status, t(STATUS_KEYS[s.status], s.status)])
  );

  const exportHead = ['Code', 'Name', 'Branch', 'Designation', 'Department', 'Salary Type', 'Salary', 'Status', 'Phone'];
  const exportRows: (string | number)[][] = list.map((s: StaffMember) => [
    s.code,
    s.name,
    staffBranchLabel(s.branchId, db, stores),
    s.role,
    s.dept,
    s.salaryType,
    s.baseSalary,
    s.status,
    s.phone,
  ]);

  const viewed = viewId ? staff.find(x => x.id === viewId) : undefined;
  const viewedShiftObj = viewed ? db.shifts.find(sh => sh.id === viewed.shiftId) : undefined;
  const viewedShift = viewedShiftObj
    ? `${viewedShiftObj.name} (${viewedShiftObj.start}-${viewedShiftObj.end})`
    : t('staff_not_assigned', 'Not assigned');

  return (
    <>
      {error && !loading && <div className="staff-err" role="alert">{error}</div>}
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
                  placeholder={t('staff_ph_search_emp', 'Name or ID...')}
                  aria-label="Search employee"
                />
              </div>
            </div>
            <Fld label={t('staff_branch', 'Branch')}>
              <StaffSelect
                value={branch}
                onChange={setBranch}
                placeholder={t('staff_all_branches', 'All branches')}
                options={stores.map(store => ({ value: store.id, label: store.name }))}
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
        right={<StaffExportBar filenameBase="staff-directory" title="Washdoor Staff Directory" head={exportHead} rows={exportRows} />}
      >
        <Tbl
          resizable
          resizeKey="washdoor_staff_employees_col_widths"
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
            staffBranchLabel(s.branchId, db, stores),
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
              <button type="button" className="mini no" onClick={() => { void handleRemove(s.id, s.name); }}>
                <Icon name="close" size={13} /> {t('staff_delete', 'Delete')}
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
          existingPhones={staff.filter(s => s.id !== editing?.id).map(s => s.phone)}
          existingEmails={staff.filter(s => s.id !== editing?.id).map(s => s.email)}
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
                <span className={`att-badge ${STATUS_CLASS[viewed.status]}`}>{t(STATUS_KEYS[viewed.status], viewed.status)}</span>
              </div>
              <button type="button" className="att-modal-close" onClick={() => setViewId('')} aria-label={t('staff_close', 'Close')}>
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body staff-vp-modal-body">
              <EmployeeViewProfile
                employee={viewed}
                branch={staffBranchLabel(viewed.branchId, db, stores)}
                shiftLabel={viewedShift}
              />
            </div>
            <div className="att-modal-foot staff-vp-modal-foot">
              <div className="staff-vp-status-ctl">
                <span className="staff-vp-status-lbl">{t('staff_col_status', 'Status')}</span>
                <StaffSelect
                  size="sm"
                  value={viewed.status}
                  onChange={value => { void handleStatus(viewed.id, value as StaffStatus); }}
                  options={STATUS_OPTIONS}
                  aria-label="Change employee status"
                />
              </div>
              <div className="staff-vp-foot-actions">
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
        </div>
      )}
    </>
  );
}
