import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { MAX_DOC_BYTES } from './docUtils';
import { uploadFile } from '@/services/fileService';
import { getPayRuleDefaults } from '@/features/staff-management/services/payrollApiService';
import { StoreRefreshError } from '@/services/storeService';
import { staffErrorMessage } from '@/features/staff-management/hooks/staffHookUtils';
import { Fld, Icon } from './attendance/attendanceUi';
import { useAttendanceDb } from './attendance/attendanceEngine';
import { useOrg } from './orgStore';
import StaffSelect from './StaffSelect';
import { showMessage } from './confirmDialog';
import { useStaffPrefs } from './staffPrefs';
import {
  cleanPhoneInput,
  isValidMobile10,
  validateBankAccountNo,
  validateEmailAddress,
  validateEsiNumber,
  validateIfscCode,
  validateIfscBank,
  validateUanNumber,
  validateUpiAddress,
} from './staffValidation';
import type { CrmLevel } from './orgStore';
import type { EmploymentType, SalaryType, StaffDocument, StaffMember, StaffStatus } from './staff.types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (value: string): boolean => UUID_RE.test(value.trim());

function formatLocalIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function localToday(): string {
  return formatLocalIsoDate(new Date());
}

function yearsAgoIso(years: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
  if (d.getMonth() !== now.getMonth()) d.setDate(0);
  return formatLocalIsoDate(d);
}

function maxDob(): string {
  return yearsAgoIso(18);
}

function minDob(): string {
  return yearsAgoIso(100);
}

function isValidIsoDate(raw: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

const isMaskedAcc = (value: string | undefined | null): boolean =>
  typeof value === 'string' && (value.includes('*') || value.includes('•'));

export type StaffFormData = Omit<StaffMember, 'id'>;

const MODULES = ['Dashboard', 'Orders & POS', 'Customers', 'Attendance', 'Payroll', 'Staff Management', 'Reports', 'Audit Log', 'Account'];
const EMPLOYMENT_TYPES: EmploymentType[] = ['Full-time', 'Part-time', 'Contract', 'Intern', 'Temporary'];
const SALARY_TYPES: SalaryType[] = ['Monthly', 'Weekly', 'Daily', 'Hourly', 'Garment-based', 'Delivery-based', 'Contract'];
const PAY_MODES = ['Bank Transfer', 'UPI', 'Cash', 'Cheque'];
const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'Other UPI App'];

const DOC_TYPES: { type: string; required: boolean }[] = [
  { type: 'Aadhaar', required: false },
  { type: 'PAN', required: false },
  { type: 'Address proof', required: false },
  { type: 'Bank Passbook', required: false },
  { type: 'UPI QR Code', required: false },
  { type: 'Employee Photo', required: false },
  { type: 'Resume', required: false },
  { type: 'Educational certificate', required: false },
  { type: 'Employment agreement', required: false },
];

type DocFieldKey = 'doc:Aadhaar' | 'doc:PAN' | 'doc:Address proof';

type FieldKey =
  | 'code'
  | 'name'
  | 'phone'
  | 'email'
  | 'dob'
  | 'refPhone'
  | 'emergencyName'
  | 'emergencyPhone'
  | 'dept'
  | 'role'
  | 'branchId'
  | 'baseSalary'
  | 'divisor'
  | 'weekWorkingDaysDivisor'
  | 'otRate'
  | 'otMultiplier'
  | 'allowance'
  | 'pfPercent'
  | 'esiPercent'
  | 'pfUan'
  | 'esiNumber'
  | 'bankName'
  | 'accountNo'
  | 'ifsc'
  | 'upiId'
  | 'upiMobile'
  | 'username'
  | DocFieldKey;

const docFieldKey = (docType: string): DocFieldKey => `doc:${docType}` as DocFieldKey;
const REQUIRED_DOC_KEYS: DocFieldKey[] = DOC_TYPES.filter(d => d.required).map(d => docFieldKey(d.type));

const makeEmpty = (defaultCode: string): StaffFormData => ({
  code: defaultCode,
  name: '', phone: '', email: '', dob: '', gender: '', address: '',
  refName: '', refPhone: '',
  emergencyName: '', emergencyPhone: '',
  dept: '', role: '', branchId: '', shiftId: '',
  joinDate: new Date().toISOString().slice(0, 10),
  employmentType: 'Full-time', status: 'Active', workHistory: '',
  salaryType: 'Monthly', baseSalary: 0, payMode: 'Bank Transfer', divisor: 30, weekWorkingDaysDivisor: 6, otRate: 0, otMultiplier: 1.5, allowance: 0, pfPercent: 12, esiPercent: 0.75,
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
  existingUsernames?: string[];
  existingPhones?: string[];
  existingEmails?: string[];
  onSave: (data: StaffFormData) => void | Promise<void>;
  onCancel: () => void;
}

export default function EmployeeForm({ initial, defaultCode, existingCodes, existingUsernames = [], existingPhones = [], existingEmails = [], onSave, onCancel }: Props): ReactNode {
  const { db } = useAttendanceDb();
  const { departments, roles, stores, reloadStores, createBranch, saveDepartment, saveRole } = useOrg();
  const { currencySymbol, t } = useStaffPrefs();
  const [f, setF] = useState<StaffFormData>(() => {
    const seed = makeEmpty(initial?.code ?? defaultCode);
    if (!initial) return seed;
    const merged = { ...seed, ...initial };
    return {
      code: merged.code ?? seed.code,
      name: merged.name ?? seed.name,
      phone: merged.phone ?? seed.phone,
      email: merged.email ?? seed.email,
      dob: merged.dob ?? seed.dob,
      gender: merged.gender ?? seed.gender,
      address: merged.address ?? seed.address,
      refName: merged.refName ?? seed.refName,
      refPhone: merged.refPhone ?? seed.refPhone,
      emergencyName: merged.emergencyName ?? seed.emergencyName,
      emergencyPhone: merged.emergencyPhone ?? seed.emergencyPhone,
      dept: merged.dept ?? seed.dept,
      role: merged.role ?? seed.role,
      branchId: merged.branchId ?? seed.branchId,
      shiftId: merged.shiftId ?? seed.shiftId,
      joinDate: merged.joinDate ?? seed.joinDate,
      employmentType: merged.employmentType ?? seed.employmentType,
      status: merged.status ?? seed.status,
      workHistory: merged.workHistory ?? seed.workHistory,
      salaryType: merged.salaryType ?? seed.salaryType,
      baseSalary: merged.baseSalary ?? seed.baseSalary,
      payMode: merged.payMode ?? seed.payMode,
      divisor: merged.divisor ?? seed.divisor,
      weekWorkingDaysDivisor: merged.weekWorkingDaysDivisor ?? seed.weekWorkingDaysDivisor,
      otRate: merged.otRate ?? seed.otRate,
      otMultiplier: merged.otMultiplier ?? seed.otMultiplier,
      allowance: merged.allowance ?? seed.allowance,
      pfPercent: merged.pfPercent ?? seed.pfPercent,
      esiPercent: merged.esiPercent ?? seed.esiPercent,
      pfApplicable: merged.pfApplicable ?? seed.pfApplicable,
      pfUan: merged.pfUan ?? seed.pfUan,
      pfMemberId: merged.pfMemberId ?? seed.pfMemberId,
      esiApplicable: merged.esiApplicable ?? seed.esiApplicable,
      esiNumber: merged.esiNumber ?? seed.esiNumber,
      bankName: merged.bankName ?? seed.bankName,
      accountHolder: merged.accountHolder ?? seed.accountHolder,
      accountNo: merged.accountNo ?? seed.accountNo,
      ifsc: merged.ifsc ?? seed.ifsc,
      bankBranch: merged.bankBranch ?? seed.bankBranch,
      upiApp: merged.upiApp ?? seed.upiApp,
      upiId: merged.upiId ?? seed.upiId,
      upiMobile: merged.upiMobile ?? seed.upiMobile,
      username: merged.username ?? seed.username,
      permissions: merged.permissions ?? seed.permissions,
      documents: merged.documents ?? seed.documents,
    };
  });
  const [salaryInput, setSalaryInput] = useState<string>(() => (initial ? String(initial.baseSalary) : ''));
  const [allowanceInput, setAllowanceInput] = useState<string>(() => (initial?.allowance ? String(initial.allowance) : ''));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [inlineErr, setInlineErr] = useState<{ dept?: string; role?: string; branch?: string }>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [newDept, setNewDept] = useState('');
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [newRole, setNewRole] = useState('');
  const [newRoleCrm, setNewRoleCrm] = useState<CrmLevel>('None');
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [newBranch, setNewBranch] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);
  const [branchRefreshRetryOnly, setBranchRefreshRetryOnly] = useState(false);
  const [editingMaskedAcc, setEditingMaskedAcc] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  useEffect(() => {
    const seed = makeEmpty(initial?.code ?? defaultCode);
    let cancelled = false;
    void getPayRuleDefaults().then(defaults => {
      if (cancelled) return;
      setF(prev => ({
        ...prev,
        divisor: (initial?.divisor !== undefined && initial.divisor !== null) || prev.divisor !== seed.divisor
          ? prev.divisor
          : (Number.isFinite(defaults.monthDays) && defaults.monthDays >= 1 ? defaults.monthDays : prev.divisor),
        weekWorkingDaysDivisor: (initial?.weekWorkingDaysDivisor !== undefined && initial.weekWorkingDaysDivisor !== null) || prev.weekWorkingDaysDivisor !== seed.weekWorkingDaysDivisor
          ? prev.weekWorkingDaysDivisor
          : (Number.isFinite(defaults.weekWorkingDaysDivisor) && defaults.weekWorkingDaysDivisor >= 1 ? defaults.weekWorkingDaysDivisor : prev.weekWorkingDaysDivisor),
        otMultiplier: (initial?.otMultiplier !== undefined && initial.otMultiplier !== null) || prev.otMultiplier !== seed.otMultiplier
          ? prev.otMultiplier
          : (Number.isFinite(defaults.otMultiplier) && defaults.otMultiplier >= 0 ? defaults.otMultiplier : prev.otMultiplier),
        pfPercent: (initial?.pfPercent !== undefined && initial.pfPercent !== null) || prev.pfPercent !== seed.pfPercent
          ? prev.pfPercent
          : (Number.isFinite(defaults.pfPercent) && defaults.pfPercent >= 0 ? defaults.pfPercent : prev.pfPercent),
        esiPercent: (initial?.esiPercent !== undefined && initial.esiPercent !== null) || prev.esiPercent !== seed.esiPercent
          ? prev.esiPercent
          : (Number.isFinite(defaults.esiPercent) && defaults.esiPercent >= 0 ? defaults.esiPercent : prev.esiPercent),
      }));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [initial, defaultCode]);

  function validateField(key: FieldKey, data: StaffFormData, salStr = salaryInput): string {
    if (key === 'code') {
      const code = data.code.trim().toUpperCase();
      if (!code) return 'Employee ID is required.';
      if (!initial && existingCodes.some(c => c.toUpperCase() === code)) return `Employee ID ${code} is already in use.`;
    }
    if (key === 'name' && !data.name.trim()) return 'Full name is required.';
    if (key === 'phone') {
      const digits = cleanPhoneInput(data.phone);
      if (!digits) return 'Mobile number is required.';
      if (!isValidMobile10(digits)) return 'Enter a valid 10-digit mobile number (starting with 6–9).';
      if (existingPhones.some(p => cleanPhoneInput(p ?? '') === digits)) return 'This mobile number is already used by another employee.';
    }
    if (key === 'email' && data.email.trim() && existingEmails.some(e => (e ?? '').trim().toLowerCase() === data.email.trim().toLowerCase())) {
      return 'This email ID is already used by another employee.';
    }
    if (key === 'email') return validateEmailAddress(data.email);
    if (key === 'dob' && data.dob) {
      const dob = data.dob.trim();
      if (!isValidIsoDate(dob)) return 'Enter a valid date of birth.';
      const today = localToday();
      if (dob > today) return 'Date of birth cannot be in the future.';
      if (dob < minDob()) return 'Enter a valid date of birth (employee age cannot exceed 100 years).'; if (dob > maxDob()) return 'Employee must be at least 18 years old.';
    }
    if (key === 'refPhone' && data.refPhone?.trim() && !isValidMobile10(data.refPhone)) {
      return 'Enter a valid 10-digit referral mobile number.';
    }
    if (key === 'emergencyName' && data.emergencyName.trim() && !/^\p{L}[\p{L}\p{M} .'-]{1,59}$/u.test(data.emergencyName.trim())) {
      return 'Enter a valid name (letters only, 2 to 60 characters).';
    }
    if (key === 'emergencyPhone' && data.emergencyPhone.trim() && !isValidMobile10(data.emergencyPhone)) {
      return 'Enter a valid 10-digit emergency mobile number.';
    }
    if (key === 'dept' && !data.dept) return 'Please select a department.';
    if (key === 'role' && !data.role) return 'Please select a role.';
    if (key === 'branchId' && !data.branchId) return 'Please select a branch.'
    if (key === 'branchId' && data.branchId && !isUuid(data.branchId)) {
      return 'Selected branch is not a valid backend store. Select a store from the list.';
    };
    if (key === 'baseSalary') {
      if (salStr.trim() === '') return 'Salary amount is required.';
      if (!Number.isFinite(data.baseSalary) || data.baseSalary < 0) return 'Salary amount must be 0 or greater.';
    }
    if (key === 'divisor' && (!Number.isFinite(data.divisor ?? 30) || (data.divisor ?? 30) < 1)) {
      return 'Month working days divisor must be at least 1.';
    }
    if (key === 'weekWorkingDaysDivisor' && (!Number.isFinite(data.weekWorkingDaysDivisor ?? 6) || (data.weekWorkingDaysDivisor ?? 6) < 1)) {
      return 'Week working days divisor must be at least 1.';
    }
    if (key === 'otRate' && (!Number.isFinite(data.otRate ?? 0) || (data.otRate ?? 0) < 0)) {
      return 'Overtime rate cannot be negative.';
    }
    if (key === 'otMultiplier' && (!Number.isFinite(data.otMultiplier ?? 1.5) || (data.otMultiplier ?? 1.5) < 0)) {
      return 'Overtime multiplier cannot be negative.';
    }
    if (key === 'allowance' && (!Number.isFinite(data.allowance ?? 0) || (data.allowance ?? 0) < 0)) {
      return 'Allowance cannot be negative.';
    }
    if (key === 'pfPercent' && (!Number.isFinite(data.pfPercent ?? 12) || (data.pfPercent ?? 12) < 0 || (data.pfPercent ?? 12) > 100)) {
      return 'Default PF % must be between 0 and 100.';
    }
    if (key === 'esiPercent' && (!Number.isFinite(data.esiPercent ?? 0.75) || (data.esiPercent ?? 0.75) < 0 || (data.esiPercent ?? 0.75) > 100)) {
      return 'Default ESI % must be between 0 and 100.';
    }
    if (key === 'pfUan') return validateUanNumber(data.pfUan ?? '', data.pfApplicable);
    if (key === 'esiNumber') return validateEsiNumber(data.esiNumber ?? '', data.esiApplicable);
    const isCash = (data.payMode ?? '').trim().toLowerCase() === 'cash';
    if (isCash && (key === 'bankName' || key === 'accountNo' || key === 'ifsc')) return '';
    if (key === 'bankName') return '';
    if (key === 'accountNo') {
      const v = data.accountNo.trim();
      const unchangedMasked = Boolean(initial?.accountNo) && isMaskedAcc(v) && v === initial?.accountNo?.trim();
      if (!v) return '';
      if (!unchangedMasked) {
        if (isMaskedAcc(v)) return 'Enter the full bank account number (masked value cannot be saved).';
        const fmt = validateBankAccountNo(v);
        if (fmt) return fmt;
      }
    }
    if (key === 'ifsc') {
      const v = data.ifsc.trim();
      if (!v) return '';
      const fmt = validateIfscCode(v) || validateIfscBank(data.bankName, v);
      if (fmt) return fmt;
    }
    if (key === 'upiId') {
      const fmt = validateUpiAddress(data.upiId ?? '');
      if (fmt) return fmt;
    }
    if (key === 'upiMobile' && data.upiMobile?.trim() && !isValidMobile10(data.upiMobile)) {
      return 'Enter a valid 10-digit UPI mobile number.';
    }
    if (key === 'username' && data.crmAccess) {
      const u = data.username.trim();
      if (!u) return 'Username is required when CRM access is enabled.';
      if (existingUsernames.includes(u.toLowerCase())) return `Username "${u}" is already in use.`;
    }
    if (key.startsWith('doc:')) {
      const docType = key.slice(4);
      const isReq = DOC_TYPES.some(d => d.type === docType && d.required);
      const doc = data.documents.find(d => d.type === docType);
      if (isReq && !doc?.fileName?.trim()) {
        return `${docType} document is required.`;
      }
    }
    return '';
  }

  function validateAll(data: StaffFormData, salStr = salaryInput): Partial<Record<FieldKey, string>> {
    const keys: FieldKey[] = [
      'code', 'name', 'phone', 'email', 'dob', 'refPhone', 'emergencyName', 'emergencyPhone',
      'dept', 'role', 'branchId', 'baseSalary', 'divisor', 'weekWorkingDaysDivisor', 'otRate', 'otMultiplier', 'allowance', 'pfPercent', 'esiPercent',
      'pfUan', 'esiNumber', 'bankName', 'accountNo', 'ifsc', 'upiId', 'upiMobile', 'username',
      ...REQUIRED_DOC_KEYS,
    ];
    const next: Partial<Record<FieldKey, string>> = {};
    keys.forEach(k => {
      const msg = validateField(k, data, salStr);
      if (msg) next[k] = msg;
    });
    return next;
  }

  function set<K extends keyof StaffFormData>(key: K, value: StaffFormData[K], salStr = salaryInput): void {
    const nextData = { ...f, [key]: value };
    setF(nextData);
    if (key in fieldErrors) {
      const msg = validateField(key as FieldKey, nextData, salStr);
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
    if (key === 'pfApplicable' && value === 'No') {
      setFieldErrors(prev => {
        const copy = { ...prev };
        delete copy.pfUan;
        return copy;
      });
    }
    if (key === 'esiApplicable' && value === 'No') {
      setFieldErrors(prev => {
        const copy = { ...prev };
        delete copy.esiNumber;
        return copy;
      });
    }
    if (key === 'joinDate' && nextData.dob) {
      const dobMsg = validateField('dob', nextData, salStr);
      setFieldErrors(prev => {
        const copy = { ...prev };
        if (dobMsg) copy.dob = dobMsg;
        else delete copy.dob;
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
    const nextDocs = [...others, { ...current, ...patch }];
    const nextData = { ...f, documents: nextDocs };
    setF(nextData);
    const dKey = docFieldKey(type);
    if (dKey in fieldErrors) {
      const msg = validateField(dKey, nextData);
      setFieldErrors(prev => {
        const copy = { ...prev };
        if (msg) copy[dKey] = msg;
        else delete copy[dKey];
        return copy;
      });
    }
  }

  async function pickFile(type: string, file?: File): Promise<void> {
    if (!file) { setDoc(type, { fileName: '', dataUrl: '', storedFileId: undefined }); return; }
    if (file.size > MAX_DOC_BYTES) {
      setError('File is larger than 800 KB. Choose a smaller file or photo.');
      void showMessage('File is larger than 800 KB. Choose a smaller file.');
      return;
    }
    try {
      const stored = await uploadFile(file);
      setError('');
      setDoc(type, {
        fileName: stored.fileName || file.name,
        dataUrl: '',
        storedFileId: stored.id,
        contentType: stored.contentType ?? file.type,
        fileSize: stored.size ?? file.size,
      });
    } catch (caught) {
      setError(staffErrorMessage(caught));
    }
  }

  function togglePermission(m: string): void {
    set('permissions', f.permissions.includes(m) ? f.permissions.filter(p => p !== m) : [...f.permissions, m]);
  }

  async function retryBranchRefresh(): Promise<void> {
    if (savingBranch) return;
    try {
      setSavingBranch(true);
      await reloadStores();
      setBranchRefreshRetryOnly(false);
      setNewBranch('');
      setAddBranchOpen(false);
      setInlineErr(p => ({ ...p, branch: undefined }));
    } catch (caught) {
      setInlineErr(p => ({ ...p, branch: staffErrorMessage(caught) }));
    } finally {
      setSavingBranch(false);
    }
  }

  async function handleAddBranch(): Promise<void> {
    if (savingBranch) return;
    if (branchRefreshRetryOnly) {
      await retryBranchRefresh();
      return;
    }
    const name = newBranch.trim();
    if (!name) { setInlineErr(p => ({ ...p, branch: 'Enter a branch name.' })); return; }
    if (stores.some(s => s.name.trim().toLowerCase() === name.toLowerCase())) {
      setInlineErr(p => ({ ...p, branch: `"${name}" already exists.` }));
      return;
    }
    try {
      setSavingBranch(true);
      const created = await createBranch({ name });
      set('branchId', created.id);
      setNewBranch('');
      setAddBranchOpen(false);
      setBranchRefreshRetryOnly(false);
      setInlineErr(p => ({ ...p, branch: undefined }));
    } catch (caught) {
      if (caught instanceof StoreRefreshError) {
        set('branchId', caught.createdStore.id);
        setBranchRefreshRetryOnly(true);
      }
      setInlineErr(p => ({ ...p, branch: staffErrorMessage(caught) }));
    } finally {
      setSavingBranch(false);
    }
  }
  async function handleAddDept(): Promise<void> {
    const name = newDept.trim();
    if (!name) { setInlineErr(p => ({ ...p, dept: 'Enter a department name.' })); return; }
    if (departments.some(d => d.name.toLowerCase() === name.toLowerCase())) {
      setInlineErr(p => ({ ...p, dept: `"${name}" already exists.` }));
      return;
    }
    try {
      await saveDepartment({ id: 'd' + Date.now().toString(36), name, headId: '', active: true });
      set('dept', name);
      setNewDept('');
      setInlineErr(p => ({ ...p, dept: undefined }));
      setAddDeptOpen(false);
    } catch (caught) {
      setInlineErr(p => ({ ...p, dept: staffErrorMessage(caught) }));
    }
  }

  async function handleAddRole(): Promise<void> {
    const name = newRole.trim();
    if (!name) { setInlineErr(p => ({ ...p, role: 'Enter a role name.' })); return; }
    if (roles.some(r => r.name.toLowerCase() === name.toLowerCase())) {
      setInlineErr(p => ({ ...p, role: `"${name}" already exists.` }));
      return;
    }
    try {
      await saveRole({ id: 'r' + Date.now().toString(36), name, crmAccess: newRoleCrm, active: true });
      set('role', name);
      setNewRole('');
      setInlineErr(p => ({ ...p, role: undefined }));
      setAddRoleOpen(false);
    } catch (caught) {
      setInlineErr(p => ({ ...p, role: staffErrorMessage(caught) }));
    }
  }

  async function handleSave(): Promise<void> {
    if (saving) return;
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
    setSaving(true);
    try {
      await onSave({ ...f, code: f.code.trim().toUpperCase(), ifsc: f.ifsc.trim().toUpperCase() });
    } catch (caught) {
      setError(staffErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  const errMsg = (k: FieldKey): ReactNode =>
    fieldErrors[k] ? <span className="staff-fld-err" role="alert">{fieldErrors[k]}</span> : null;
  const cls = (k: FieldKey): string => (fieldErrors[k] ? 'is-invalid' : '');

  return (
    <div
      className="att-modal-overlay att-view-modal-overlay"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label={initial ? `Edit ${initial.name}` : 'Add Employee'}
    >
      <div className="att-modal staff-emp-modal staff-emp-dialog" onClick={e => e.stopPropagation()}>
        <div className="att-modal-head">
          <h3>{initial ? `${t('staff_edit_employee', 'Edit Employee')} · ${initial.name}` : t('staff_add_employee', 'Add Employee')}</h3>
          <button type="button" className="att-modal-close" onClick={onCancel} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="att-modal-body" ref={bodyRef}>
          <div className="staff-modal-banner">
            Personal details, job assignment, documents, salary, PF/ESI, bank &amp; UPI details, and CRM access.{' '}
            <strong>Fields in bold with <span className="staff-req-mark">*</span> are required.</strong>
          </div>

          <h4 className="staff-sec-head first">{t('staff_sec_personal', '01 · Personal Details')}</h4>
          <div className="staff-modal-grid">
            <div className="staff-field-wrap" data-field="code">
              <StaffFld label="Employee ID" required>
                <input className={cls('code')} value={f.code} readOnly={!!initial} onChange={e => set('code', e.target.value)} onBlur={() => blurCheck('code')} placeholder="EMP-001" />
              </StaffFld>
              {errMsg('code')}
            </div>
            <div className="staff-field-wrap" data-field="name">
              <StaffFld label="Full Name" required>
                <input autoFocus={typeof window !== 'undefined' && window.innerWidth > 768} className={cls('name')} placeholder="Full name" value={f.name} onChange={e => set('name', e.target.value)} onBlur={() => blurCheck('name')} />
              </StaffFld>
              {errMsg('name')}
            </div>
            <div className="staff-field-wrap" data-field="phone">
              <StaffFld label="Mobile Number" required>
                <input className={cls('phone')} maxLength={16} inputMode="numeric" placeholder="10-digit mobile number" value={f.phone} onChange={e => set('phone', cleanPhoneInput(e.target.value))} onBlur={() => blurCheck('phone')} />
              </StaffFld>
              {errMsg('phone')}
            </div>
            <div className="staff-field-wrap" data-field="email">
              <StaffFld label="Email ID">
                <input className={cls('email')} type="email" placeholder="name@example.com" value={f.email} onChange={e => set('email', e.target.value)} onBlur={() => blurCheck('email')} />
              </StaffFld>
              {errMsg('email')}
            </div>
            <div className="staff-field-wrap" data-field="dob">
              <StaffFld label="Date of Birth">
                <input
                  className={cls('dob')}
                  type="date"
                  value={f.dob} min={minDob()} max={maxDob()}
                  onChange={e => set('dob', e.target.value)}
                  onBlur={() => blurCheck('dob')}
                />
              </StaffFld>
              {errMsg('dob')}
            </div>
            <StaffFld label="Gender">
              <StaffSelect
                value={f.gender}
                onChange={v => set('gender', v)}
                placeholder="Select gender"
                options={['Male', 'Female', 'Other']}
                aria-label="Gender"
              />
            </StaffFld>
            <StaffFld label="Address">
              <input placeholder="Residential address" value={f.address} onChange={e => set('address', e.target.value)} />
            </StaffFld>
            <StaffFld label="Referred Person Name">
              <input placeholder="Referral name" value={f.refName ?? ''} onChange={e => set('refName', e.target.value)} />
            </StaffFld>
            <div className="staff-field-wrap" data-field="refPhone">
              <StaffFld label="Referred Person Contact Number">
                <input className={cls('refPhone')} maxLength={16} inputMode="numeric" placeholder="10-digit contact number" value={f.refPhone ?? ''} onChange={e => set('refPhone', cleanPhoneInput(e.target.value))} onBlur={() => blurCheck('refPhone')} />
              </StaffFld>
              {errMsg('refPhone')}
            </div>
            <div className="staff-field-wrap" data-field="emergencyName">
              <StaffFld label="Emergency Contact Person">
                <input className={cls('emergencyName')} maxLength={60} placeholder="Contact person's name" value={f.emergencyName} onChange={e => set('emergencyName', e.target.value)} onBlur={() => blurCheck('emergencyName')} />
              </StaffFld>
              {errMsg('emergencyName')}
            </div>
            <div className="staff-field-wrap" data-field="emergencyPhone">
              <StaffFld label="Emergency Contact Number">
                <input className={cls('emergencyPhone')} maxLength={16} inputMode="numeric" placeholder="10-digit contact number" value={f.emergencyPhone} onChange={e => set('emergencyPhone', cleanPhoneInput(e.target.value))} onBlur={() => blurCheck('emergencyPhone')} />
              </StaffFld>
              {errMsg('emergencyPhone')}
            </div>
          </div>

          <h4 className="staff-sec-head">{t('staff_sec_job', '02 · Job Details')}</h4>
          <div className="staff-modal-grid">
            <div className="staff-field-wrap" data-field="dept">
              <StaffFld label="Department" required>
                <StaffSelect
                  className={cls('dept')}
                  value={f.dept}
                  onChange={v => set('dept', v)}
                  onBlur={() => blurCheck('dept')}
                  placeholder="Select department"
                  options={[...new Set([...departments.map(d => d.name), ...(f.dept ? [f.dept] : [])])]}
                  aria-label="Department"
                />
              </StaffFld>
              {errMsg('dept')}
              {addDeptOpen ? (
                <>
                  <div className="staff-inline-add">
                    <input className={inlineErr.dept ? 'is-invalid' : ''} value={newDept} onChange={e => { setNewDept(e.target.value); setInlineErr(p => ({ ...p, dept: undefined })); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void handleAddDept(); } }} placeholder="New department" />
                    <button type="button" className="mini on" onClick={() => { void handleAddDept(); }}>Add</button>
                    <button type="button" className="mini cancel" onClick={() => { setAddDeptOpen(false); setInlineErr(p => ({ ...p, dept: undefined })); }}>Cancel</button>
                  </div>
                  {inlineErr.dept && <span className="staff-fld-err" role="alert">{inlineErr.dept}</span>}
                </>
              ) : (
                <button type="button" className="mini" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setAddDeptOpen(true)}>+ Add Department</button>
              )}
            </div>

            <div className="staff-field-wrap" data-field="role">
              <StaffFld label="Role" required>
                <StaffSelect
                  className={cls('role')}
                  value={f.role}
                  onChange={v => set('role', v)}
                  onBlur={() => blurCheck('role')}
                  placeholder="Select role"
                  options={[...new Set([...roles.filter(r => r.active).map(r => r.name), ...(f.role ? [f.role] : [])])]}
                  aria-label="Role"
                />
              </StaffFld>
              {errMsg('role')}
              {addRoleOpen ? (
                <>
                  <div className="staff-inline-add">
                    <input className={inlineErr.role ? 'is-invalid' : ''} value={newRole} onChange={e => { setNewRole(e.target.value); setInlineErr(p => ({ ...p, role: undefined })); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void handleAddRole(); } }} placeholder="New role" />
                    <StaffSelect
                      size="sm"
                      value={newRoleCrm}
                      onChange={v => setNewRoleCrm(v as CrmLevel)}
                      options={[
                        { value: 'None', label: 'CRM: None' },
                        { value: 'Limited', label: 'CRM: Limited' },
                        { value: 'Full', label: 'CRM: Full' },
                      ]}
                      aria-label="Default CRM access"
                    />
                    <button type="button" className="mini on" onClick={() => { void handleAddRole(); }}>Add</button>
                    <button type="button" className="mini cancel" onClick={() => { setAddRoleOpen(false); setInlineErr(p => ({ ...p, role: undefined })); }}>Cancel</button>
                  </div>
                  {inlineErr.role && <span className="staff-fld-err" role="alert">{inlineErr.role}</span>}
                </>
              ) : (
                <button type="button" className="mini" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setAddRoleOpen(true)}>+ Add Role</button>
              )}
            </div>

            <div className="staff-field-wrap" data-field="branchId">
              <StaffFld label="Branch" required>
                <StaffSelect
                  className={cls('branchId')}
                  value={f.branchId}
                  onChange={v => set('branchId', v)}
                  onBlur={() => blurCheck('branchId')}
                  placeholder="Select branch"
                  options={stores.map(store => ({ value: store.id, label: store.name }))}
                  aria-label="Branch"
                />
              </StaffFld>
              {errMsg('branchId')}
              {f.branchId && !isUuid(f.branchId) && (
                <span className="staff-fld-err" role="alert">Current branch is not a valid backend store. Select a store.</span>
              )}
              {addBranchOpen ? (
                <div className="staff-addrow" style={{ flexWrap: 'wrap' }}>
                  <input placeholder="Branch name *" value={newBranch} disabled={branchRefreshRetryOnly} onChange={e => { setNewBranch(e.target.value); setInlineErr(p => ({ ...p, branch: undefined })); }} aria-label="New branch name" />
                  <button type="button" className="mini on" disabled={savingBranch} onClick={() => { void handleAddBranch(); }}>{savingBranch ? 'Saving...' : branchRefreshRetryOnly ? 'Retry Refresh' : 'Save Branch'}</button>
                  <button type="button" className="mini cancel" disabled={savingBranch} onClick={() => { setAddBranchOpen(false); setNewBranch(''); setBranchRefreshRetryOnly(false); setInlineErr(p => ({ ...p, branch: undefined })); }}>Cancel</button>
                  {inlineErr.branch && <span className="staff-fld-err" role="alert" style={{ width: '100%' }}>{inlineErr.branch}</span>}
                </div>
              ) : (
                <button type="button" className="mini" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => { setNewBranch(''); setBranchRefreshRetryOnly(false); setInlineErr(p => ({ ...p, branch: undefined })); setAddBranchOpen(true); }}>+ Add Branch</button>
              )}
            </div>

            <StaffFld label="Shift">
              <StaffSelect
                value={f.shiftId ?? ''}
                onChange={v => set('shiftId', v)}
                placeholder="Not assigned"
                options={db.shifts.map(s => ({ value: s.id, label: `${s.name} (${s.start}-${s.end})` }))}
                aria-label="Shift"
              />
            </StaffFld>

            <StaffFld label="Joining Date">
              <input type="date" value={f.joinDate} onChange={e => set('joinDate', e.target.value)} />
            </StaffFld>
            <StaffFld label="Employment Type">
              <StaffSelect
                value={f.employmentType}
                onChange={v => set('employmentType', v as EmploymentType)}
                options={EMPLOYMENT_TYPES}
                aria-label="Employment Type"
              />
            </StaffFld>
            <StaffFld label="Employee Status" required>
              <StaffSelect
                value={f.status}
                onChange={v => set('status', v as StaffStatus)}
                options={['Active', 'Probation', 'On Leave', 'Inactive']}
                aria-label="Employee Status"
              />
            </StaffFld>

            <div className="wide">
              <StaffFld label="Working Experience / Previous Work History">
                <textarea rows={2} placeholder="Previous company, role and experience" value={f.workHistory ?? ''} onChange={e => set('workHistory', e.target.value)} />
              </StaffFld>
            </div>
          </div>

          <h4 className="staff-sec-head">{t('staff_sec_docs', '03 · Documents')}</h4>
          <div className="staff-doc-grid">
            {DOC_TYPES.map(d => {
              const doc = f.documents.find(x => x.type === d.type);
              const hasFile = Boolean(doc?.fileName);
              const dKey = docFieldKey(d.type);
              const docErr = d.required ? fieldErrors[dKey] : undefined;
              return (
                <div
                  key={d.type}
                  data-field={d.required ? dKey : undefined}
                  className={`staff-doc-card${docErr ? ' is-invalid' : ''}`}
                >
                  <div className="staff-doc-card-head">
                    <b>{d.type}</b>
                    <div className="att-inline">
                      <span className={`att-badge ${d.required ? 't-pending' : ''}`}>{d.required ? 'Required' : 'Optional'}</span>
                      <span className={`att-badge ${hasFile ? 't-present' : ''}`}>{hasFile ? 'Uploaded' : 'Empty'}</span>
                    </div>
                  </div>
                  <div className="staff-doc-upload">
                    <label className="mini">
                      <Icon name="upload" size={13} />
                      {hasFile ? 'Replace' : 'Upload'}
                      <input type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={e => { void pickFile(d.type, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                    <span className={`staff-doc-name${hasFile ? ' has' : ''}`} title={doc?.fileName || 'No file chosen'}>
                      {doc?.fileName || 'No file chosen'}
                    </span>
                    {hasFile && (
                      <button type="button" className="mini no" onClick={() => setDoc(d.type, { fileName: '', dataUrl: '', storedFileId: undefined })} title="Remove file" aria-label={`Remove ${d.type}`}>
                        <Icon name="close" size={12} />
                      </button>
                    )}
                  </div>
                  {docErr && <span className="staff-fld-err" role="alert">{docErr}</span>}
                  <Fld label="Expiry date (if any)">
                    <div className="staff-doc-expiry-wrap">
                      <input type="date" value={doc?.expiry ?? ''} onChange={e => setDoc(d.type, { expiry: e.target.value })} />
                      {doc?.expiry && (
                        <button
                          type="button"
                          className="mini cancel staff-doc-expiry-clear"
                          onClick={() => setDoc(d.type, { expiry: '' })}
                          title={`Clear ${d.type} expiry date`}
                          aria-label={`Clear ${d.type} expiry date`}
                        >
                          <Icon name="close" size={12} />
                        </button>
                      )}
                    </div>
                  </Fld>
                </div>
              );
            })}
          </div>
          <p className="att-note" style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>
            Files are uploaded to the Staff API and linked to this employee (up to 800 KB per file).
            {(() => {
              const missingReq = DOC_TYPES.filter(d => d.required && !f.documents.find(x => x.type === d.type)?.fileName).map(d => d.type);
              return missingReq.length > 0 ? ` Pending required: ${missingReq.join(', ')}.` : '';
            })()}
          </p>

          <h4 className="staff-sec-head">{t('staff_sec_salary', '04 · Salary & Bank Details')}</h4>
          <div className="staff-subsec">Salary Settings</div>
          <div className="staff-modal-grid">
            <StaffFld label="Salary Type" required>
              <StaffSelect
                value={f.salaryType}
                onChange={v => set('salaryType', v as SalaryType)}
                options={SALARY_TYPES}
                aria-label="Salary Type"
              />
            </StaffFld>
            <div className="staff-field-wrap" data-field="baseSalary">
              <StaffFld label={`Salary Amount (${currencySymbol})`} required>
                <input
                  className={cls('baseSalary')}
                  type="number"
                  min={0}
                  placeholder="Enter salary amount"
                  value={salaryInput}
                  onChange={e => {
                    const raw = e.target.value;
                    setSalaryInput(raw);
                    set('baseSalary', raw.trim() === '' ? 0 : Number(raw), raw);
                  }}
                  onBlur={() => blurCheck('baseSalary')}
                />
              </StaffFld>
              {errMsg('baseSalary')}
            </div>
<StaffFld label="Pay Mode">
                <StaffSelect
                  value={f.payMode ?? 'Bank Transfer'}
                  onChange={v => set('payMode', v)}
                  options={PAY_MODES}
                  aria-label="Pay Mode"
                />
              </StaffFld>
                        <div className="staff-field-wrap" data-field="weekWorkingDaysDivisor">
              <StaffFld label="Week Working Days Divisor">
                <input className={cls('weekWorkingDaysDivisor')} type="number" min={1} value={f.weekWorkingDaysDivisor ?? 6} onChange={e => set('weekWorkingDaysDivisor', Number(e.target.value))} onBlur={() => blurCheck('weekWorkingDaysDivisor')} />
              </StaffFld>
              {errMsg('weekWorkingDaysDivisor')}
            </div>
            <div className="staff-field-wrap" data-field="otRate">
              <StaffFld label={`Overtime Rate (per hour ${currencySymbol})`}>
                <input className={cls('otRate')} type="number" min={0} value={f.otRate ?? 0} onChange={e => set('otRate', Number(e.target.value))} onBlur={() => blurCheck('otRate')} />
              </StaffFld>
              {errMsg('otRate')}
            </div>
            <div className="staff-field-wrap" data-field="otMultiplier">
              <StaffFld label="Overtime Multiplier">
                <input className={cls('otMultiplier')} type="number" min={0} step="0.01" value={f.otMultiplier ?? 1.5} onChange={e => set('otMultiplier', Number(e.target.value))} onBlur={() => blurCheck('otMultiplier')} />
              </StaffFld>
              {errMsg('otMultiplier')}
            </div>
            <div className="staff-field-wrap" data-field="allowance">
              <StaffFld label={`Default Allowance (${currencySymbol})`}>
                <input
                  className={cls('allowance')}
                  type="text"
                  inputMode="decimal"
                  placeholder="Enter allowance amount"
                  value={allowanceInput}
                  onChange={e => {
                    const raw = e.target.value.replace(/,/g, '');
                    if (!/^\d*\.?\d{0,2}$/.test(raw)) return;
                    setAllowanceInput(raw);
                    set('allowance', Number(raw) || 0);
                  }}
                  onBlur={() => blurCheck('allowance')}
                />
              </StaffFld>
              {errMsg('allowance')}
            </div>
            <div className="staff-field-wrap" data-field="pfPercent">
              <StaffFld label="Default PF (%)">
                <input className={cls('pfPercent')} type="number" min={0} max={100} step="0.01" value={f.pfPercent ?? 12} onChange={e => set('pfPercent', Number(e.target.value))} onBlur={() => blurCheck('pfPercent')} />
              </StaffFld>
              {errMsg('pfPercent')}
            </div>
            <div className="staff-field-wrap" data-field="esiPercent">
              <StaffFld label="Default ESI (%)">
                <input className={cls('esiPercent')} type="number" min={0} max={100} step="0.01" value={f.esiPercent ?? 0.75} onChange={e => set('esiPercent', Number(e.target.value))} onBlur={() => blurCheck('esiPercent')} />
              </StaffFld>
              {errMsg('esiPercent')}
            </div>
          </div>

<div className="staff-subsec">PF &amp; ESI Details</div>
          <div className="staff-modal-grid">
            <StaffFld label="PF Applicable">
              <StaffSelect
                value={f.pfApplicable ?? 'No'}
                onChange={v => set('pfApplicable', v as 'Yes' | 'No')}
                options={['No', 'Yes']}
                aria-label="PF Applicable"
              />
            </StaffFld>
            <div className="staff-field-wrap" data-field="pfUan">
              <StaffFld label="UAN Number" required={f.pfApplicable === 'Yes'}>
                <input className={cls('pfUan')} maxLength={12} inputMode="numeric" placeholder="12-digit UAN number" value={f.pfUan ?? ''} onChange={e => set('pfUan', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('pfUan')} />
              </StaffFld>
              {errMsg('pfUan')}
            </div>
            <StaffFld label="PF Member / Account ID">
              <input placeholder="PF member ID" value={f.pfMemberId ?? ''} onChange={e => set('pfMemberId', e.target.value)} />
            </StaffFld>
            <StaffFld label="ESI Applicable">
              <StaffSelect
                value={f.esiApplicable ?? 'No'}
                onChange={v => set('esiApplicable', v as 'Yes' | 'No')}
                options={['No', 'Yes']}
                aria-label="ESI Applicable"
              />
            </StaffFld>
            <div className="staff-field-wrap" data-field="esiNumber">
              <StaffFld label="ESI Number" required={f.esiApplicable === 'Yes'}>
                <input className={cls('esiNumber')} maxLength={17} inputMode="numeric" placeholder="10–17 digit ESI number" value={f.esiNumber ?? ''} onChange={e => set('esiNumber', e.target.value.replace(/\D/g, ''))} onBlur={() => blurCheck('esiNumber')} />
              </StaffFld>
              {errMsg('esiNumber')}
            </div>
          </div>

          <div className="staff-subsec">Bank &amp; UPI Payment Details</div>
          <div className="staff-modal-grid">
            <div className="staff-field-wrap" data-field="bankName">
              <StaffFld label="Bank Name">
                <input className={cls('bankName')} placeholder="Bank name" value={f.bankName} onChange={e => set('bankName', e.target.value)} onBlur={() => blurCheck('bankName')} />
              </StaffFld>
              {errMsg('bankName')}
            </div>
            <StaffFld label="Account Holder Name">
              <input placeholder="Name as per bank account" value={f.accountHolder ?? ''} onChange={e => set('accountHolder', e.target.value)} />
            </StaffFld>
            <div className="staff-field-wrap" data-field="accountNo">
              <StaffFld label="Bank Account Number">
                <div className="staff-secret-row">
                  <input
                    className={cls('accountNo')}
                    inputMode="numeric"
                    autoComplete="off"
                    readOnly={Boolean(initial?.accountNo) && isMaskedAcc(f.accountNo) && !editingMaskedAcc}
                    placeholder={editingMaskedAcc && initial?.accountNo ? `New account no. (saved: ${initial.accountNo})` : 'Enter full account number'}
                    value={f.accountNo}
                    onKeyDown={e => {
                      if (initial?.accountNo && isMaskedAcc(f.accountNo) && !editingMaskedAcc) {
                        if (/^\d$/.test(e.key)) {
                          e.preventDefault();
                          setEditingMaskedAcc(true);
                          set('accountNo', e.key);
                        } else if (e.key === 'Backspace' || e.key === 'Delete') {
                          e.preventDefault();
                          setEditingMaskedAcc(true);
                          set('accountNo', '');
                        }
                      }
                    }}
                    onChange={e => set('accountNo', e.target.value.replace(/\D/g, ''))}
                    onBlur={() => {
                      if (editingMaskedAcc && !f.accountNo && initial?.accountNo && isMaskedAcc(initial.accountNo)) {
                        setEditingMaskedAcc(false);
                        set('accountNo', initial.accountNo);
                      } else {
                        blurCheck('accountNo');
                      }
                    }}
                  />
                  {Boolean(initial?.accountNo) && isMaskedAcc(initial?.accountNo) && (
                    <button
                      type="button"
                      className="mini cancel staff-secret-toggle"
                      onClick={() => {
                        if (editingMaskedAcc) {
                          setEditingMaskedAcc(false);
                          set('accountNo', initial?.accountNo ?? '');
                          setFieldErrors(prev => {
                            const copy = { ...prev };
                            delete copy.accountNo;
                            return copy;
                          });
                        } else {
                          setEditingMaskedAcc(true);
                          set('accountNo', '');
                        }
                      }}
                    >
                      {editingMaskedAcc ? 'Keep saved' : 'Change'}
                    </button>
                  )}
                </div>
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
              <StaffSelect
                value={f.upiApp ?? ''}
                onChange={v => set('upiApp', v)}
                placeholder="Select UPI app"
                options={UPI_APPS}
                aria-label="UPI App"
              />
            </StaffFld>
            <div className="staff-field-wrap" data-field="upiId">
              <StaffFld label="UPI ID">
                <input className={cls('upiId')} placeholder="name@upi" value={f.upiId ?? ''} onChange={e => set('upiId', e.target.value)} onBlur={() => blurCheck('upiId')} />
              </StaffFld>
              {errMsg('upiId')}
            </div>
            <div className="staff-field-wrap" data-field="upiMobile">
              <StaffFld label="UPI Registered Mobile Number">
                <input className={cls('upiMobile')} maxLength={16} inputMode="numeric" placeholder="10-digit mobile number" value={f.upiMobile ?? ''} onChange={e => set('upiMobile', cleanPhoneInput(e.target.value))} onBlur={() => blurCheck('upiMobile')} />
              </StaffFld>
              {errMsg('upiMobile')}
            </div>
          </div>

          <h4 className="staff-sec-head">{t('staff_sec_crm', '05 · CRM Access')}</h4>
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
          <button type="button" className="cancel" onClick={onCancel}>{t('staff_cancel', 'Cancel')}</button>
          <button type="button" className="primary" disabled={saving} onClick={() => { void handleSave(); }}>
            {saving ? 'Saving...' : (initial ? t('staff_update_employee', 'Update Employee') : t('staff_save_employee', 'Save Employee'))}
          </button>
        </div>
      </div>
    </div>
  );
}

