import { readDoc } from './docUtils';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Fld, Icon } from '../attendance/attendanceUi';
import { useAttendanceDb } from '../attendance/attendanceEngine';
import { useOrg } from './orgStore';
import type { EmploymentType, SalaryType, StaffDocument, StaffMember, StaffStatus } from './staff.types';

export type StaffFormData = Omit<StaffMember, 'id' | 'code'>;

const TABS = ['Personal', 'Job', 'Documents', 'Salary & Bank', 'CRM Access'];

const MODULES = ['Orders', 'Customers', 'Billing', 'Delivery', 'Staff', 'Reports'];

// Documents collected while adding an employee
const DOC_TYPES: { type: string; required: boolean }[] = [
  { type: 'Aadhaar', required: true },
  { type: 'PAN', required: true },
  { type: 'Address proof', required: true },
  { type: 'Educational certificate', required: false },
  { type: 'Employment agreement', required: false },
];

const EMPTY: StaffFormData = {
  name: '', phone: '', email: '', dob: '', gender: '', address: '',
  emergencyName: '', emergencyPhone: '',
  dept: '', role: '', branchId: '', joinDate: new Date().toISOString().slice(0, 10),
  employmentType: 'Full-time', status: 'Active',
  salaryType: 'Monthly', baseSalary: 0, bankName: '', accountNo: '', ifsc: '',
  crmAccess: false, username: '', permissions: [],
  documents: [],
};

interface Props {
  initial?: StaffMember;                       // present when editing
  onSave: (data: StaffFormData) => void;
  onCancel: () => void;
}

export default function EmployeeForm({ initial, onSave, onCancel }: Props): ReactNode {
  const { db } = useAttendanceDb();
  const { departments, roles } = useOrg();
  const [tab, setTab] = useState(0);
  const [f, setF] = useState<StaffFormData>(initial ? { ...initial } : EMPTY);
  const [error, setError] = useState('');

  // Update one field:  set('name', 'Arun')
  function set<K extends keyof StaffFormData>(key: K, value: StaffFormData[K]): void {
    setF(prev => ({ ...prev, [key]: value }));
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

  function handleSave(): void {
    if (!f.name.trim()) { setError('Enter the employee name (Personal tab).'); setTab(0); return; }
    if (!f.dept || !f.role || !f.branchId) { setError('Choose department, role and branch (Job tab).'); setTab(1); return; }
    if (f.crmAccess && !f.username.trim()) { setError('Enter a username for CRM access (CRM Access tab).'); setTab(4); return; }
    setError('');
    onSave(f);
  }

  return (
    <Card title={initial ? `Edit ${initial.name}` : 'Add Employee'} icon={<Icon name="daily" size={16} />}>
      {/* Tab buttons */}
      <div className="att-inline" style={{ marginBottom: 16 }}>
        {TABS.map((t, i) => (
          <button key={t} type="button" className={i === tab ? 'primary' : 'mini'} onClick={() => setTab(i)}>
            {i + 1}. {t}
          </button>
        ))}
      </div>

      {/* 1. Personal */}
      {tab === 0 && (
        <div className="att-form">
          <Fld label="Full name *"><input value={f.name} onChange={e => set('name', e.target.value)} /></Fld>
          <Fld label="Phone"><input value={f.phone} onChange={e => set('phone', e.target.value)} /></Fld>
          <Fld label="Email"><input type="email" value={f.email} onChange={e => set('email', e.target.value)} /></Fld>
          <Fld label="Date of birth"><input type="date" value={f.dob} onChange={e => set('dob', e.target.value)} /></Fld>
          <Fld label="Gender">
            <select value={f.gender} onChange={e => set('gender', e.target.value)}>
              <option value="">Select</option><option>Male</option><option>Female</option><option>Other</option>
            </select>
          </Fld>
          <Fld label="Address"><input value={f.address} onChange={e => set('address', e.target.value)} /></Fld>
          <Fld label="Emergency contact name"><input value={f.emergencyName} onChange={e => set('emergencyName', e.target.value)} /></Fld>
          <Fld label="Emergency contact phone"><input value={f.emergencyPhone} onChange={e => set('emergencyPhone', e.target.value)} /></Fld>
        </div>
      )}

      {/* 2. Job */}
      {tab === 1 && (
        <div className="att-form">
          <Fld label="Department *">
            <select value={f.dept} onChange={e => set('dept', e.target.value)}>
              <option value="">Select</option>
              {[...new Set([...departments.filter(d => d.active).map(d => d.name), ...(f.dept ? [f.dept] : [])])].map(d => <option key={d}>{d}</option>)}
            </select>
          </Fld>
          <Fld label="Role *">
            <select value={f.role} onChange={e => set('role', e.target.value)}>
              <option value="">Select</option>
              {[...new Set([...roles.filter(r => r.active).map(r => r.name), ...(f.role ? [f.role] : [])])].map(r => <option key={r}>{r}</option>)}
            </select>
          </Fld>
          <Fld label="Branch *">
            <select value={f.branchId} onChange={e => set('branchId', e.target.value)}>
              <option value="">Select</option>
              {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Fld>
          <Fld label="Joining date"><input type="date" value={f.joinDate} onChange={e => set('joinDate', e.target.value)} /></Fld>
          <Fld label="Employment type">
            <select value={f.employmentType} onChange={e => set('employmentType', e.target.value as EmploymentType)}>
              <option>Full-time</option><option>Part-time</option><option>Contract</option>
            </select>
          </Fld>
          <Fld label="Status">
            <select value={f.status} onChange={e => set('status', e.target.value as StaffStatus)}>
              <option>Active</option><option>Probation</option><option>On Leave</option><option>Inactive</option>
            </select>
          </Fld>
        </div>
      )}

      {/* 3. Documents */}
      {tab === 2 && (
        <div>
          {DOC_TYPES.map(d => {
            const doc = f.documents.find(x => x.type === d.type);
            return (
              <div key={d.type} className="att-form" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
                <div style={{ minWidth: 190 }}>
                  <b>{d.type}</b>
                  <div style={{ color: 'var(--mut)', fontSize: 12 }}>{d.required ? 'Required' : 'Optional'}</div>
                </div>
                <Fld label={doc?.fileName ? `Attached: ${doc.fileName}` : 'Choose file'}>
                  <input
                    type="file"
                    onChange={e => { void pickFile(d.type, e.target.files?.[0]); }}
                  />
                </Fld>
                <Fld label="Expiry date (if any)">
                  <input type="date" value={doc?.expiry ?? ''} onChange={e => setDoc(d.type, { expiry: e.target.value })} />
                </Fld>
              </div>
            );
          })}
          <p style={{ color: 'var(--mut)', fontSize: 12.5 }}>
            For now only the file name is saved. Real file upload to storage is added in a later step.
          </p>
        </div>
      )}

      {/* 4. Salary & Bank */}
      {tab === 3 && (
        <div className="att-form">
          <Fld label="Salary type">
            <select value={f.salaryType} onChange={e => set('salaryType', e.target.value as SalaryType)}>
              <option>Monthly</option><option>Daily</option><option>Hourly</option>
            </select>
          </Fld>
          <Fld label="Base amount (Rs)">
            <input type="number" min={0} value={f.baseSalary} onChange={e => set('baseSalary', Number(e.target.value))} />
          </Fld>
          <Fld label="Bank name"><input value={f.bankName} onChange={e => set('bankName', e.target.value)} /></Fld>
          <Fld label="Account number"><input value={f.accountNo} onChange={e => set('accountNo', e.target.value)} /></Fld>
          <Fld label="IFSC code"><input value={f.ifsc} onChange={e => set('ifsc', e.target.value)} /></Fld>
        </div>
      )}

      {/* 5. CRM access */}
      {tab === 4 && (
        <div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
            <input type="checkbox" checked={f.crmAccess} onChange={e => set('crmAccess', e.target.checked)} />
            <b>Allow this employee to log in to the CRM</b>
          </label>
          {f.crmAccess && (
            <>
              <div className="att-form">
                <Fld label="Username *"><input value={f.username} onChange={e => set('username', e.target.value)} /></Fld>
              </div>
              <p style={{ margin: '0 0 8px', color: 'var(--mut)' }}>Modules this employee can open:</p>
              <div className="att-inline">
                {MODULES.map(m => (
                  <label key={m} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input type="checkbox" checked={f.permissions.includes(m)} onChange={() => togglePermission(m)} />
                    {m}
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {error && <p style={{ color: 'var(--bad)', marginTop: 14 }}>{error}</p>}

      {/* Bottom buttons */}
      <div className="att-inline" style={{ marginTop: 18, justifyContent: 'space-between' }}>
        <button type="button" onClick={onCancel}>Cancel</button>
        <div className="att-inline">
          {tab > 0 && <button type="button" onClick={() => setTab(tab - 1)}>Back</button>}
          {tab < TABS.length - 1 && <button type="button" onClick={() => setTab(tab + 1)}>Next</button>}
          <button type="button" className="primary" onClick={handleSave}>Save employee</button>
        </div>
      </div>
    </Card>
  );
}
