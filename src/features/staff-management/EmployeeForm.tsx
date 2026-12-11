import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { readDoc } from './docUtils';
import { Fld, Icon } from '../attendance/attendanceUi';
import { useAttendanceDb } from '../attendance/attendanceEngine';
import { useOrg } from './orgStore';
import type { CrmLevel } from './orgStore';
import type { EmploymentType, SalaryType, StaffDocument, StaffMember, StaffStatus } from './staff.types';

export type StaffFormData = Omit<StaffMember, 'id'>;

const MODULES = ['Dashboard', 'Orders & POS', 'Customers', 'Attendance', 'Payroll', 'Staff Management', 'Reports', 'Audit Log', 'Account'];
const EMPLOYMENT_TYPES: EmploymentType[] = ['Full-time', 'Part-time', 'Contract', 'Intern', 'Temporary'];
const SALARY_TYPES: SalaryType[] = ['Monthly', 'Weekly', 'Daily', 'Hourly', 'Garment-based', 'Delivery-based', 'Contract'];
const PAY_MODES = ['Bank Transfer', 'UPI', 'Cash', 'Cheque'];
const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'Other UPI App'];

const DOC_TYPES: { type: string; required: boolean }[] = [
  { type: 'Aadhaar', required: true },
  { type: 'PAN', required: true },
  { type: 'Address proof', required: true },
  { type: 'Bank Passbook', required: false },
  { type: 'UPI QR Code', required: false },
  { type: 'Employee Photo', required: false },
  { type: 'Resume', required: false },
  { type: 'Educational certificate', required: false },
  { type: 'Employment agreement', required: false },
];

type FieldKey =
  | 'code'
  | 'name'
  | 'phone'
  | 'email'
  | 'refPhone'
  | 'emergencyPhone'
  | 'dept'
  | 'role'
  | 'branchId'
  | 'baseSalary'
  | 'accountNo'
  | 'ifsc'
  | 'upiId'
  | 'upiMobile'
  | 'username';

const makeEmpty = (defaultCode: string): StaffFormData => ({
  code: defaultCode,
  name: '', phone: '', email: '', dob: '', gender: '', address: '',
  refName: '', refPhone: '',
  emergencyName: '', emergencyPhone: '',
  dept: '', role: '', branchId: '', shiftId: '',
  joinDate: new Date().toISOString().slice(0, 10),
  employmentType: 'Full-time', status: 'Active', workHistory: '',
  salaryType: 'Monthly', baseSalary: 0, payMode: 'Bank Transfer', divisor: 26, otRate: 0, allowance: 0,
  pfApplicable: 'No', pfUan: '', pfMemberId: '', esiApplicable: 'No', esiNumber: '',
  bankName: '', accountHolder: '', accountNo: '', ifsc: '', bankBranch: '',
  upiApp: '', upiId: '', upiMobile: '',
  crmAccess: false, username: '', permissions: [],
  documents: [],
});

function StaffFld({ label, required, children }: { label: string; required?: boolean; children: ReactNode }): ReactNode {
  return (
    <label className={`att-fld${required ? ' is-req' : ''}`}>
      <span>
        {label}
        {required && <em className="staff-req-mark" aria-hidden="true"> *</em>}
      </span>
      {children}
    </label>
  );
}

interface Props {
  initial?: StaffMember;
  defaultCode: string;
  existingCodes: string[];
  onSave: (data: StaffFormData) => void;
  onCancel: () => void;
}

export default function EmployeeForm({ initial, defaultCode, existingCodes, onSave, onCancel }: Props): ReactNode {
  const { db, act } = useAttendanceDb();
  const { departments, roles, saveDepartment, saveRole } = useOrg();
  const [f, setF] = useState<StaffFormData>(() => (initial ? { ...makeEmpty(initial.code), ...initial } : makeEmpty(defaultCode)));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [error, setError] = useState('');
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [newDept, setNewDept] = useState('');
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [newRole, setNewRole] = useState('');
  const [newRoleCrm, setNewRoleCrm] = useState<CrmLevel>('None');
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [newBranch, setNewBranch] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  function validateField(key: FieldKey, data: StaffFormData): string {
    if (key === 'code') {
      const code = data.code.trim().toUpperCase();
      if (!code) return 'Employee ID is required.';
      if (!initial && existingCodes.some(c => c.toUpperCase() === code)) return `Employee ID ${code} is already in use.`;
    }
    if (key === 'name' && !data.name.trim()) return 'Full name is required.';
    if (key === 'phone') {
      const digits = data.phone.replace(/\D/g, '');
      if (!digits) return 'Mobile number is required.';
      if (!/^\d{10}$/.test(digits)) return 'Enter a valid 10-digit mobile number.';
    }
    if (key === 'email' && data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      return 'Enter a valid email address.';
    }
    if (key === 'refPhone' && data.refPhone?.trim() && !/^\d{10}$/.test(data.refPhone.replace(/\D/g, ''))) {
      return 'Enter a valid 10-digit referral contact number.';
    }
    if (key === 'emergencyPhone' && data.emergencyPhone.trim() && !/^\d{10}$/.test(data.emergencyPhone.replace(/\D/g, ''))) {
      return 'Enter a valid 10-digit emergency contact number.';
    }
    if (key === 'dept' && !data.dept) return 'Please select a department.';
    if (key === 'role' && !data.role) return 'Please select a role.';
    if (key === 'branchId' && !data.branchId) return 'Please select a branch.';
    if (key === 'baseSalary' && (!Number.isFinite(data.baseSalary) || data.baseSalary < 0)) {
      return 'Salary amount must be 0 or greater.';
    }
    if (key === 'accountNo' && data.accountNo.trim() && !/^\d{9,18}$/.test(data.accountNo.trim())) {
      return 'Account number must be 9 to 18 digits.';
    }
    if (key === 'ifsc' && data.ifsc.trim() && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(data.ifsc.trim().toUpperCase())) {
      return 'IFSC must be 11 characters (e.g. SBIN0001234).';
    }
    if (key === 'upiId' && data.upiId?.trim() && !/^[^\s@]+@[^\s@]+$/.test(data.upiId.trim())) {
      return 'Enter a valid UPI ID (e.g. name@upi).';
    }
    if (key === 'upiMobile' && data.upiMobile?.trim() && !/^\d{10}$/.test(data.upiMobile.replace(/\D/g, ''))) {
      return 'Enter a valid 10-digit UPI mobile number.';
    }
    if (key === 'username' && data.crmAccess && !data.username.trim()) {
      return 'Username is required when CRM access is enabled.';
    }
    return '';
  }

  function validateAll(data: StaffFormData): Partial<Record<FieldKey, string>> {
    const keys: FieldKey[] = [
      'code', 'name', 'phone', 'email', 'refPhone', 'emergencyPhone',
      'dept', 'role', 'branchId', 'baseSalary', 'accountNo', 'ifsc', 'upiId', 'upiMobile', 'username',
    ];
    const next: Partial<Record<FieldKey, string>> = {};
    keys.forEach(k => {
      const msg = validateField(k, data);
      if (msg) next[k] = msg;
    });
    return next;
  }

  function set<K extends keyof StaffFormData>(key: K, value: StaffFormData[K]): void {
    const nextData = { ...f, [key]: value };
    setF(nextData);
    if (key in fieldErrors) {
      const msg = validateField(key as FieldKey, nextData);
      setFieldErrors(prev => {
        const copy = { ...prev };
        if (msg) copy[key as FieldKey] = msg;
        else delete copy[key as FieldKey];
        return copy;
      });
    }
    if (key === 'crmAccess' && value === false) {
      setFieldErrors(prev => {
        const copy = { ...prev };
        delete copy.username;
        return copy;
      });
    }
  }

  function blurCheck(key: FieldKey): void {
    const msg = validateField(key, f);
    setFieldErrors(prev => {
      const copy = { ...prev };
      if (msg) copy[key] = msg;
      else delete copy[key];
      return copy;
    });
  }

  function setDoc(type: string, patch: Partial<StaffDocument>): void {
    const others = f.documents.filter(d => d.type !== type);
    const current = f.documents.find(d => d.type === type) ?? { type, fileName: '' };
    set('documents', [...others, { ...current, ...patch }]);
  }

  async function pickFile(type: string, file?: File): Promise<void> {
    if (!file) { setDoc(type, { fileName: '', dataUrl: '' }); return; }
    const r = await readDoc(file);
    if (r.error) { setError(r.error); return; }
    setError('');
    setDoc(type, { fileName: file.name, dataUrl: r.dataUrl });
  }

  function togglePermission(m: string): void {
    set('permissions', f.permissions.includes(m) ? f.permissions.filter(p => p !== m) : [...f.permissions, m]);
  }

  function handleAddDept(): void {
    const name = newDept.trim();
    if (!name) return;
    if (!departments.some(d => d.name.toLowerCase() === name.toLowerCase())) {
      saveDepartment({ id: 'd' + Date.now().toString(36), name, headId: '', active: true });
    }
    set('dept', name);
    setNewDept('');
    setAddDeptOpen(false);
  }

  function handleAddRole(): void {
    const name = newRole.trim();
    if (!name) return;
    if (!roles.some(r => r.name.toLowerCase() === name.toLowerCase())) {
      saveRole({ id: 'r' + Date.now().toString(36), name, crmAccess: newRoleCrm, active: true });
    }
    set('role', name);
    setNewRole('');
    setAddRoleOpen(false);
  }

  function handleAddBranch(): void {
    const name = newBranch.trim();
    if (!name) return;
    const existing = db.branches.find(b => b.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      set('branchId', existing.id);
    } else {
      const id = 'b' + Date.now().toString(36);
      act(`Branch added: ${name}`, d => ({ ...d, branches: [...d.branches, { id, name }] }), { category: 'System' });
      set('branchId', id);
    }
    setNewBranch('');
    setAddBranchOpen(false);
  }

  function handleSave(): void {
    const errs = validateAll(f);
    setFieldErrors(errs);
    const errList = Object.entries(errs);
    if (errList.length > 0) {
      setError(`Please fix ${errList.length} highlighted field${errList.length > 1 ? 's' : ''} before saving.`);
      const firstKey = errList[0][0];
      requestAnimationFrame(() => {
        const el = bodyRef.current?.querySelector(`[data-field="${firstKey}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return;
    }
    setError('');
    onSave({ ...f, code: f.code.trim().toUpperCase(), ifsc: f.ifsc.trim().toUpperCase() });
  }

  const errMsg = (k: FieldKey): ReactNode =>
    fieldErrors[k] ? <span className="staff-fld-err" role="alert">{fieldErrors[k]}</span> : null;
  const cls = (k: FieldKey): string => (fieldErrors[k] ? 'is-invalid' : '');
  const selCls = (val?: string, k?: FieldKey): string =>
    [k && fieldErrors[k] ? 'is-invalid' : '', !val ? 'is-placeholder' : ''].filter(Boolean).join(' ');

  return (
    <div
      className="att-modal-overlay att-view-modal-overlay"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label={initial ? `Edit ${initial.name}` : 'Add Employee'}
    >
      <div className="att-modal staff-emp-modal" onClick={e => e.stopPropagation()}>
        <div className="att-modal-head">
          <h3>{initial ? `Edit Employee · ${initial.name}` : 'Add Employee'}</h3>
          <button type="button" className="att-modal-close" onClick={onCancel} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="att-modal-body" ref={bodyRef}>
          <div className="staff-modal-banner">
            Personal details, job assignment, documents, salary, PF/ESI, bank &amp; UPI details, and CRM access.{' '}
            <strong>Fields in bold with <span className="staff-req-mark">*</span> are required.</strong>
          </div>

          <h4 className="staff-sec-head first">01 · Personal Details</h4>
          <div className="staff-modal-grid">
            <div className="staff-field-wrap" data-field="code">
              <StaffFld label="Employee ID" required>
                <input className={cls('code')} value={f.code} readOnly={!!initial} onChange={e => set('code', e.target.value)} onBlur={() => blurCheck('code')} placeholder="EMP-001" />
              </StaffFld>
              {errMsg('code')}
            </div>
            <div className="staff-field-wrap" data-field="name">
              <StaffFld label="Full Name" required>
                <input autoFocus className={cls('name')} placeholder="Full name" value={f.name} onChange={e => set('name', e.target.value)} onBlur={() => blurCheck('name')} />
              </StaffFld>
              {errMsg('name')}
            </div>
            <div className="staff-field-wrap" data-field="phone">
              <StaffFld label="Mobile Number" required>
                <input className={cls('phone')} maxLength={10} inputMode="numeric" placeholder="10-digit mobile number" value={f.phone} onChange={e => set('phone', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('phone')} />
              </StaffFld>
              {errMsg('phone')}
            </div>
            <div className="staff-field-wrap" data-field="email">
              <StaffFld label="Email ID">
                <input className={cls('email')} type="email" placeholder="name@example.com" value={f.email} onChange={e => set('email', e.target.value)} onBlur={() => blurCheck('email')} />
              </StaffFld>
              {errMsg('email')}
            </div>
            <StaffFld label="Date of Birth">
              <input type="date" value={f.dob} onChange={e => set('dob', e.target.value)} />
            </StaffFld>
            <StaffFld label="Gender">
              <select className={selCls(f.gender)} value={f.gender} onChange={e => set('gender', e.target.value)}>
                <option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option>
              </select>
            </StaffFld>
            <StaffFld label="Address">
              <input placeholder="Residential address" value={f.address} onChange={e => set('address', e.target.value)} />
            </StaffFld>
            <StaffFld label="Referred Person Name">
              <input placeholder="Referral name" value={f.refName ?? ''} onChange={e => set('refName', e.target.value)} />
            </StaffFld>
            <div className="staff-field-wrap" data-field="refPhone">
              <StaffFld label="Referred Person Contact Number">
                <input className={cls('refPhone')} maxLength={10} inputMode="numeric" placeholder="10-digit contact number" value={f.refPhone ?? ''} onChange={e => set('refPhone', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('refPhone')} />
              </StaffFld>
              {errMsg('refPhone')}
            </div>
            <StaffFld label="Emergency Contact Person">
              <input placeholder="Contact person's name" value={f.emergencyName} onChange={e => set('emergencyName', e.target.value)} />
            </StaffFld>
            <div className="staff-field-wrap" data-field="emergencyPhone">
              <StaffFld label="Emergency Contact Number">
                <input className={cls('emergencyPhone')} maxLength={10} inputMode="numeric" placeholder="10-digit contact number" value={f.emergencyPhone} onChange={e => set('emergencyPhone', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('emergencyPhone')} />
              </StaffFld>
              {errMsg('emergencyPhone')}
            </div>
          </div>

          <h4 className="staff-sec-head">02 · Job Details</h4>
          <div className="staff-modal-grid">
            <div className="staff-field-wrap" data-field="dept">
              <StaffFld label="Department" required>
                <select className={selCls(f.dept, 'dept')} value={f.dept} onChange={e => set('dept', e.target.value)} onBlur={() => blurCheck('dept')}>
                  <option value="">Select department</option>
                  {[...new Set([...departments.filter(d => d.active).map(d => d.name), ...(f.dept ? [f.dept] : [])])].map(d => <option key={d}>{d}</option>)}
                </select>
              </StaffFld>
              {errMsg('dept')}
              {addDeptOpen ? (
                <div className="staff-inline-add">
                  <input value={newDept} onChange={e => setNewDept(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddDept(); } }} placeholder="New department" />
                  <button type="button" className="mini on" onClick={handleAddDept}>Add</button>
                  <button type="button" className="mini cancel" onClick={() => setAddDeptOpen(false)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="mini" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setAddDeptOpen(true)}>+ Add Department</button>
              )}
            </div>

            <div className="staff-field-wrap" data-field="role">
              <StaffFld label="Role" required>
                <select className={selCls(f.role, 'role')} value={f.role} onChange={e => set('role', e.target.value)} onBlur={() => blurCheck('role')}>
                  <option value="">Select role</option>
                  {[...new Set([...roles.filter(r => r.active).map(r => r.name), ...(f.role ? [f.role] : [])])].map(r => <option key={r}>{r}</option>)}
                </select>
              </StaffFld>
              {errMsg('role')}
              {addRoleOpen ? (
                <div className="staff-inline-add">
                  <input value={newRole} onChange={e => setNewRole(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddRole(); } }} placeholder="New role" />
                  <select value={newRoleCrm} onChange={e => setNewRoleCrm(e.target.value as CrmLevel)} aria-label="Default CRM access">
                    <option value="None">CRM: None</option>
                    <option value="Limited">CRM: Limited</option>
                    <option value="Full">CRM: Full</option>
                  </select>
                  <button type="button" className="mini on" onClick={handleAddRole}>Add</button>
                  <button type="button" className="mini cancel" onClick={() => setAddRoleOpen(false)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="mini" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setAddRoleOpen(true)}>+ Add Role</button>
              )}
            </div>

            <div className="staff-field-wrap" data-field="branchId">
              <StaffFld label="Branch" required>
                <select className={selCls(f.branchId, 'branchId')} value={f.branchId} onChange={e => set('branchId', e.target.value)} onBlur={() => blurCheck('branchId')}>
                  <option value="">Select branch</option>
                  {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </StaffFld>
              {errMsg('branchId')}
              {addBranchOpen ? (
                <div className="staff-inline-add">
                  <input value={newBranch} onChange={e => setNewBranch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddBranch(); } }} placeholder="New branch name" />
                  <button type="button" className="mini on" onClick={handleAddBranch}>Add</button>
                  <button type="button" className="mini cancel" onClick={() => setAddBranchOpen(false)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="mini" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setAddBranchOpen(true)}>+ Add Branch</button>
              )}
            </div>

            <StaffFld label="Shift">
              <select className={selCls(f.shiftId)} value={f.shiftId ?? ''} onChange={e => set('shiftId', e.target.value)}>
                <option value="">Not assigned</option>
                {db.shifts.map(s => <option key={s.id} value={s.id}>{s.name} ({s.start}-{s.end})</option>)}
              </select>
            </StaffFld>

            <StaffFld label="Joining Date">
              <input type="date" value={f.joinDate} onChange={e => set('joinDate', e.target.value)} />
            </StaffFld>
            <StaffFld label="Employment Type">
              <select value={f.employmentType} onChange={e => set('employmentType', e.target.value as EmploymentType)}>
                {EMPLOYMENT_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </StaffFld>
            <StaffFld label="Employee Status" required>
              <select value={f.status} onChange={e => set('status', e.target.value as StaffStatus)}>
                <option>Active</option><option>Probation</option><option>On Leave</option><option>Inactive</option>
              </select>
            </StaffFld>

            <div className="wide">
              <StaffFld label="Working Experience / Previous Work History">
                <textarea rows={2} placeholder="Previous company, role and experience" value={f.workHistory ?? ''} onChange={e => set('workHistory', e.target.value)} />
              </StaffFld>
            </div>
          </div>

          <h4 className="staff-sec-head">03 · Documents</h4>
          <div className="staff-doc-grid">
            {DOC_TYPES.map(d => {
              const doc = f.documents.find(x => x.type === d.type);
              const hasFile = Boolean(doc?.fileName);
              return (
                <div key={d.type} className="staff-doc-card">
                  <div className="staff-doc-card-head">
                    <b>{d.type}</b>
                    <div className="att-inline">
                      <span className={`att-badge ${d.required ? 't-pending' : ''}`}>{d.required ? 'Required' : 'Optional'}</span>
                      <span className={`att-badge ${hasFile ? 't-present' : ''}`}>{hasFile ? 'Uploaded' : 'Empty'}</span>
                    </div>
                  </div>
                  <div className="staff-doc-upload">
                    <label className="mini">
                      <Icon name="download" size={13} />
                      {hasFile ? 'Replace' : 'Upload'}
                      <input type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={e => { void pickFile(d.type, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                    <span className={`staff-doc-name${hasFile ? ' has' : ''}`} title={doc?.fileName || 'No file chosen'}>
                      {doc?.fileName || 'No file chosen'}
                    </span>
                    {hasFile && (
                      <button type="button" className="mini no" onClick={() => setDoc(d.type, { fileName: '', dataUrl: '' })} title="Remove file" aria-label={`Remove ${d.type}`}>
                        <Icon name="close" size={12} />
                      </button>
                    )}
                  </div>
                  <Fld label="Expiry date (if any)">
                    <input type="date" value={doc?.expiry ?? ''} onChange={e => setDoc(d.type, { expiry: e.target.value })} />
                  </Fld>
                </div>
              );
            })}
          </div>
          <p className="att-note" style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>
            Files are stored locally in this browser (up to 800 KB per file).
          </p>

          <h4 className="staff-sec-head">04 · Salary &amp; Bank Details</h4>
          <div className="staff-subsec">Salary Settings</div>
          <div className="staff-modal-grid">
            <StaffFld label="Salary Type" required>
              <select value={f.salaryType} onChange={e => set('salaryType', e.target.value as SalaryType)}>
                {SALARY_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </StaffFld>
            <div className="staff-field-wrap" data-field="baseSalary">
              <StaffFld label="Salary Amount (₹)" required>
                <input className={cls('baseSalary')} type="number" min={0} value={f.baseSalary} onChange={e => set('baseSalary', Number(e.target.value))} onBlur={() => blurCheck('baseSalary')} />
              </StaffFld>
              {errMsg('baseSalary')}
            </div>
            <StaffFld label="Pay Mode" required>
              <select value={f.payMode ?? 'Bank Transfer'} onChange={e => set('payMode', e.target.value)}>
                {PAY_MODES.map(m => <option key={m}>{m}</option>)}
              </select>
            </StaffFld>
            <StaffFld label="Divisor">
              <input type="number" min={1} value={f.divisor ?? 26} onChange={e => set('divisor', Number(e.target.value))} />
            </StaffFld>
            <StaffFld label="Overtime Rate (per hour ₹)">
              <input type="number" min={0} value={f.otRate ?? 0} onChange={e => set('otRate', Number(e.target.value))} />
            </StaffFld>
            <StaffFld label="Default Allowance (₹)">
              <input type="number" min={0} value={f.allowance ?? 0} onChange={e => set('allowance', Number(e.target.value))} />
            </StaffFld>
          </div>

          <div className="staff-subsec">PF &amp; ESI Details</div>
          <div className="staff-modal-grid">
            <StaffFld label="PF Applicable">
              <select value={f.pfApplicable ?? 'No'} onChange={e => set('pfApplicable', e.target.value as 'Yes' | 'No')}>
                <option value="No">No</option><option value="Yes">Yes</option>
              </select>
            </StaffFld>
            <StaffFld label="UAN Number">
              <input placeholder="Employee UAN number" value={f.pfUan ?? ''} onChange={e => set('pfUan', e.target.value)} />
            </StaffFld>
            <StaffFld label="PF Member / Account ID">
              <input placeholder="PF member ID" value={f.pfMemberId ?? ''} onChange={e => set('pfMemberId', e.target.value)} />
            </StaffFld>
            <StaffFld label="ESI Applicable">
              <select value={f.esiApplicable ?? 'No'} onChange={e => set('esiApplicable', e.target.value as 'Yes' | 'No')}>
                <option value="No">No</option><option value="Yes">Yes</option>
              </select>
            </StaffFld>
            <StaffFld label="ESI Number">
              <input placeholder="Employee ESI number" value={f.esiNumber ?? ''} onChange={e => set('esiNumber', e.target.value)} />
            </StaffFld>
          </div>

          <div className="staff-subsec">Bank &amp; UPI Payment Details</div>
          <div className="staff-modal-grid">
            <StaffFld label="Bank Name">
              <input placeholder="Bank name" value={f.bankName} onChange={e => set('bankName', e.target.value)} />
            </StaffFld>
            <StaffFld label="Account Holder Name">
              <input placeholder="Name as per bank account" value={f.accountHolder ?? ''} onChange={e => set('accountHolder', e.target.value)} />
            </StaffFld>
            <div className="staff-field-wrap" data-field="accountNo">
              <StaffFld label="Bank Account Number">
                <input className={cls('accountNo')} placeholder="Account number" value={f.accountNo} onChange={e => set('accountNo', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('accountNo')} />
              </StaffFld>
              {errMsg('accountNo')}
            </div>
            <div className="staff-field-wrap" data-field="ifsc">
              <StaffFld label="IFSC Code">
                <input className={cls('ifsc')} placeholder="IFSC code" value={f.ifsc} onChange={e => set('ifsc', e.target.value.toUpperCase())} onBlur={() => blurCheck('ifsc')} />
              </StaffFld>
              {errMsg('ifsc')}
            </div>
            <StaffFld label="Bank Branch">
              <input placeholder="Bank branch" value={f.bankBranch ?? ''} onChange={e => set('bankBranch', e.target.value)} />
            </StaffFld>
            <StaffFld label="UPI App">
              <select className={selCls(f.upiApp)} value={f.upiApp ?? ''} onChange={e => set('upiApp', e.target.value)}>
                <option value="">Select UPI app</option>
                {UPI_APPS.map(app => <option key={app}>{app}</option>)}
              </select>
            </StaffFld>
            <div className="staff-field-wrap" data-field="upiId">
              <StaffFld label="UPI ID">
                <input className={cls('upiId')} placeholder="name@upi" value={f.upiId ?? ''} onChange={e => set('upiId', e.target.value)} onBlur={() => blurCheck('upiId')} />
              </StaffFld>
              {errMsg('upiId')}
            </div>
            <div className="staff-field-wrap" data-field="upiMobile">
              <StaffFld label="UPI Registered Mobile Number">
                <input className={cls('upiMobile')} maxLength={10} inputMode="numeric" placeholder="10-digit mobile number" value={f.upiMobile ?? ''} onChange={e => set('upiMobile', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('upiMobile')} />
              </StaffFld>
              {errMsg('upiMobile')}
            </div>
          </div>

          <h4 className="staff-sec-head">05 · CRM Access</h4>
          <label className="staff-check" style={{ marginBottom: f.crmAccess ? 12 : 0 }}>
            <input type="checkbox" checked={f.crmAccess} onChange={e => set('crmAccess', e.target.checked)} />
            <b>Allow this employee to log in to the CRM</b>
          </label>
          {f.crmAccess && (
            <div className="staff-modal-grid">
              <div className="staff-field-wrap" data-field="username">
                <StaffFld label="Username" required>
                  <input className={cls('username')} placeholder="CRM username" value={f.username} onChange={e => set('username', e.target.value)} onBlur={() => blurCheck('username')} />
                </StaffFld>
                {errMsg('username')}
              </div>
              <div className="wide">
                <p className="att-note" style={{ marginBottom: 8 }}>Modules this employee can open:</p>
                <div className="att-chips">
                  {MODULES.map(m => (
                    <label key={m} className={f.permissions.includes(m) ? 'on' : ''}>
                      <input type="checkbox" checked={f.permissions.includes(m)} onChange={() => togglePermission(m)} />
                      {m}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {error && <div className="staff-err" role="alert">{error}</div>}
        </div>

        <div className="att-modal-foot">
          <button type="button" className="cancel" onClick={onCancel}>Cancel</button>
          <button type="button" className="primary" onClick={handleSave}>
            {initial ? 'Update Employee' : 'Save Employee'}
          </button>
        </div>
      </div>
    </div>
  );
}
