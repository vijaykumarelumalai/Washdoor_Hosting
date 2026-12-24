import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { SALARY_UNIT, monthlyEstimate, useStaff } from './staffStore';
import StaffSelect from './StaffSelect';
import { matchesSearch } from './tableSearch';
import { useStaffPrefs } from './staffPrefs';
import {
  cleanPhoneInput,
  isValidMobile10,
  sanitizeNumericAmountInput,
  validateBankAccountNo,
  validateEsiNumber,
  validateIfscCode,
  validateIfscBank,
  validateUanNumber,
  validateUpiAddress,
} from './staffValidation';
import type { SalaryType, StaffMember } from './staff.types';
import { useEmployeeSalaryRevisions } from '@/hooks/staff/useEmployeeSalaryRevisions';
import { useSalaryPreview } from '@/hooks/staff/useSalaryPreview';
import { useStatutoryRules } from '@/hooks/staff/useStatutoryRules';
import { toSalaryRevisionRequest } from './staffApiAdapter';
import { getPayRuleDefaults } from '@/services/payrollApiService';
import { staffErrorMessage } from '@/hooks/staff/staffHookUtils';

interface Revision {
  name: string;
  oldText: string;
  newText: string;
  at: string;
}
interface Draft {
  salaryType: SalaryType;
  amount: string;
  payMode: string;
  divisor: string;
  weekWorkingDaysDivisor: string;
  otRate: string;
  otMultiplier: string;
  allowance: string;
  pfPercent: string;
  esiPercent: string;
  pfApplicable: 'Yes' | 'No';
  pfUan: string;
  pfMemberId: string;
  esiApplicable: 'Yes' | 'No';
  esiNumber: string;
  bankName: string;
  accountHolder: string;
  accountNo: string;
  ifsc: string;
  bankBranch: string;
  upiApp: string;
  upiId: string;
  upiMobile: string;
}

const displayAccountNo = (a: string): string => a || '-';
const hasBank = (s: StaffMember): boolean =>
  Boolean((s.bankName && s.accountNo && s.ifsc) || s.upiId);
const initials = (name: string): string =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function SalaryFld({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <label className={`att-fld${required ? ' is-req' : ''}`}>
      <span>
        {label}
        {required && (
          <em className="staff-req-mark" aria-hidden="true">
            {' '}
            *
          </em>
        )}
      </span>
      {children}
    </label>
  );
}

export default function SalaryPage({ onNotify }: { onNotify?: (msg: string) => void }): ReactNode {
  const { staff, loading, error, updateStaff } = useStaff();
  const { currencySymbol, formatMoney, t } = useStaffPrefs();
  const inr = (n: number): string => formatMoney(n);
  const money = (amt: number, st: SalaryType): string => inr(amt) + ' / ' + SALARY_UNIT[st];
  const [q, setQ] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [editId, setEditId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingMaskedAcc, setEditingMaskedAcc] = useState(false);
  const [fieldErrs, setFieldErrs] = useState<{
    amount?: string;
    payMode?: string;
    divisor?: string;
    weekWorkingDaysDivisor?: string;
    otRate?: string;
    otMultiplier?: string;
    allowance?: string;
    pfPercent?: string;
    esiPercent?: string;
    pfUan?: string;
    esiNumber?: string;
    bankName?: string;
    accountNo?: string;
    ifsc?: string;
    upiId?: string;
    upiMobile?: string;
  }>({});
  const [err, setErr] = useState('');
  const revisionsHook = useEmployeeSalaryRevisions(editId);
  const previewHook = useSalaryPreview(editId);
  const rulesHook = useStatutoryRules();
  const revs: Revision[] = revisionsHook.revisions.map((revision) => ({
    name: staff.find((s) => s.id === revision.employeeId)?.name ?? revision.employeeId,
    oldText: '',
    newText: `${formatMoney(revision.baseSalary)} / ${revision.salaryType ?? 'Monthly'}`,
    at: revision.effectiveFrom,
  }));

  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setDraft(null);
        setEditId('');
        setErr('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft]);

  const payable = staff.filter((s) => s.status !== 'Inactive');
  const total = payable.reduce((sum, s) => sum + monthlyEstimate(s), 0);
  const bankOk = staff.filter(hasBank).length;
  const bankMiss = staff.length - bankOk;
  const shown = staff.filter(
    (s) =>
      (!onlyMissing || !hasBank(s)) &&
      matchesSearch(q, [
        s.name,
        s.code,
        s.salaryType,
        s.baseSalary,
        money(s.baseSalary, s.salaryType),
        s.pfApplicable === 'Yes' ? 'PF' : '',
        s.esiApplicable === 'Yes' ? 'ESI' : '',
        s.bankName || 'Not added',
        displayAccountNo(s.accountNo),
        s.ifsc,
        s.upiId,
      ])
  );
  const editing = staff.find((s) => s.id === editId);

  async function startEdit(s: StaffMember): Promise<void> {
    const defaults = await getPayRuleDefaults().catch(() => undefined);
    setErr('');
    setFieldErrs({});
    setEditId(s.id);
    setEditingMaskedAcc(false);
    setDraft({
      salaryType: s.salaryType,
      amount: String(s.baseSalary),
      payMode: s.payMode ?? 'Bank Transfer',
      divisor: String(s.divisor ?? defaults?.monthDays ?? ''),
      weekWorkingDaysDivisor: String(
        s.weekWorkingDaysDivisor ?? defaults?.weekWorkingDaysDivisor ?? ''
      ),
      otRate: String(s.otRate ?? 0),
      otMultiplier: String(s.otMultiplier ?? defaults?.otMultiplier ?? ''),
      allowance: String(s.allowance ?? 0),
      pfPercent: String(s.pfPercent ?? defaults?.pfPercent ?? ''),
      esiPercent: String(s.esiPercent ?? defaults?.esiPercent ?? ''),
      pfApplicable: s.pfApplicable ?? 'No',
      pfUan: s.pfUan ?? '',
      pfMemberId: s.pfMemberId ?? '',
      esiApplicable: s.esiApplicable ?? 'No',
      esiNumber: s.esiNumber ?? '',
      bankName: s.bankName,
      accountHolder: s.accountHolder ?? '',
      accountNo: s.accountNo,
      ifsc: s.ifsc,
      bankBranch: s.bankBranch ?? '',
      upiApp: s.upiApp ?? '',
      upiId: s.upiId ?? '',
      upiMobile: s.upiMobile ? cleanPhoneInput(s.upiMobile) : '',
    });
  }

  async function save(): Promise<void> {
    if (!draft || !editing) return;
    const amt = Number(draft.amount);
    const divisor = Number(draft.divisor);
    const weekWorkingDaysDivisor = Number(draft.weekWorkingDaysDivisor);
    const otRate = Number(draft.otRate);
    const otMultiplier = Number(draft.otMultiplier);
    const allowance = Number(draft.allowance);
    const pfPercent = Number(draft.pfPercent);
    const esiPercent = Number(draft.esiPercent);
    const acc = draft.accountNo.trim();
    const ifsc = draft.ifsc.trim().toUpperCase();
    const bankName = draft.bankName.trim();
    const upiId = draft.upiId.trim();
    const upiMob = cleanPhoneInput(draft.upiMobile);
    const nextErrs: typeof fieldErrs = {};
    if (!Number.isFinite(amt) || amt < 0 || draft.amount.trim() === '')
      nextErrs.amount = 'Enter a valid salary amount (0 or more).';
    if (!draft.payMode.trim()) nextErrs.payMode = 'Pay mode is required.';
    if (!Number.isFinite(divisor) || divisor < 1 || draft.divisor.trim() === '')
      nextErrs.divisor = 'Month working days divisor must be at least 1.';
    if (
      !Number.isFinite(weekWorkingDaysDivisor) ||
      weekWorkingDaysDivisor < 1 ||
      draft.weekWorkingDaysDivisor.trim() === ''
    )
      nextErrs.weekWorkingDaysDivisor = 'Week working days divisor must be at least 1.';
    if (!Number.isFinite(otRate) || otRate < 0)
      nextErrs.otRate = 'Overtime rate cannot be negative.';
    if (!Number.isFinite(otMultiplier) || otMultiplier < 0)
      nextErrs.otMultiplier = 'Overtime multiplier cannot be negative.';
    if (!Number.isFinite(allowance) || allowance < 0)
      nextErrs.allowance = 'Allowance cannot be negative.';
    if (!Number.isFinite(pfPercent) || pfPercent < 0 || pfPercent > 100)
      nextErrs.pfPercent = 'Default PF % must be between 0 and 100.';
    if (!Number.isFinite(esiPercent) || esiPercent < 0 || esiPercent > 100)
      nextErrs.esiPercent = 'Default ESI % must be between 0 and 100.';
    const uanErr = validateUanNumber(draft.pfUan, draft.pfApplicable);
    if (uanErr) nextErrs.pfUan = uanErr;
    const esiErr = validateEsiNumber(draft.esiNumber, draft.esiApplicable);
    if (esiErr) nextErrs.esiNumber = esiErr;
    const isCash = draft.payMode.trim().toLowerCase() === 'cash';
    const unchangedMaskedAcc =
      Boolean(editing.accountNo) &&
      (acc.includes('*') || acc.includes('•')) &&
      acc === editing.accountNo.trim();
    if (!isCash) {
      if (!acc) {
        const accErr = validateBankAccountNo(acc);
        if (accErr) nextErrs.accountNo = accErr;
      } else if (!unchangedMaskedAcc) {
        const accErr = validateBankAccountNo(acc);
        if (accErr) nextErrs.accountNo = accErr;
      }
      const ifscErr = validateIfscCode(ifsc);
      if (ifscErr) nextErrs.ifsc = ifscErr;
      else if (ifsc) {
        const bankMatchErr = validateIfscBank(bankName, ifsc);
        if (bankMatchErr) nextErrs.ifsc = bankMatchErr;
      }
    }
    const upiErr = validateUpiAddress(upiId);
    if (upiErr) nextErrs.upiId = upiErr;
    else if ((draft.upiApp.trim() || upiMob) && !upiId)
      nextErrs.upiId = 'UPI ID is required when UPI app or mobile is provided.';
    if (draft.upiMobile.trim() && !isValidMobile10(draft.upiMobile))
      nextErrs.upiMobile = 'Enter a valid 10-digit UPI mobile number.';
    setFieldErrs(nextErrs);
    if (Object.keys(nextErrs).length > 0) {
      setErr('Please fix the highlighted salary / PF / ESI / bank / UPI fields.');
      return;
    }
    const changes: Partial<StaffMember> = {
      salaryType: draft.salaryType,
      baseSalary: amt,
      payMode: draft.payMode,
      divisor: Math.max(1, Number(draft.divisor) || 30),
      weekWorkingDaysDivisor: Math.max(1, Number(draft.weekWorkingDaysDivisor) || 6),
      otRate: Math.max(0, Number(draft.otRate) || 0),
      otMultiplier: Math.max(0, Number(draft.otMultiplier) || 0),
      allowance: Math.max(0, Number(draft.allowance) || 0),
      pfPercent: Math.max(0, Number(draft.pfPercent) || 0),
      esiPercent: Math.max(0, Number(draft.esiPercent) || 0),
      pfApplicable: draft.pfApplicable,
      pfUan: draft.pfUan.trim(),
      pfMemberId: draft.pfMemberId.trim(),
      esiApplicable: draft.esiApplicable,
      esiNumber: draft.esiNumber.trim(),
      bankName: draft.bankName.trim(),
      accountHolder: draft.accountHolder.trim(),
      accountNo: acc,
      ifsc,
      bankBranch: draft.bankBranch.trim(),
      upiApp: draft.upiApp,
      upiId: draft.upiId.trim(),
      upiMobile: upiMob,
    };
    try {
      await updateStaff(editing.id, changes);
      if (amt !== editing.baseSalary || draft.salaryType !== editing.salaryType) {
        await revisionsHook.create(toSalaryRevisionRequest({ ...editing, ...changes }));
      }
      onNotify?.(`${editing.name} salary, PF/ESI, bank and UPI details saved.`);
      setErr('');
      setDraft(null);
      setEditId('');
    } catch (caught) {
      setErr(staffErrorMessage(caught));
      onNotify?.(staffErrorMessage(caught));
    }
  }

  async function calculatePreview(): Promise<void> {
    if (!draft) return;
    const approvedPf = rulesHook.pfRules.some((rule) => rule.approvalStatus === 'Approved');
    const approvedEsi = rulesHook.esiRules.some((rule) => rule.approvalStatus === 'Approved');
    if (draft.pfApplicable === 'Yes' && !approvedPf) {
      setErr('An approved PF contribution rule is required before PF can be calculated.');
      return;
    }
    if (draft.esiApplicable === 'Yes' && !approvedEsi) {
      setErr('An approved ESI contribution rule is required before ESI can be calculated.');
      return;
    }
    setErr('');
    try {
      await previewHook.calculate({
        grossSalary: Number(draft.amount) || 0,
        wageDate: new Date().toISOString().slice(0, 10),
        basicWage: Number(draft.amount) || 0,
        pfEligibleWage: Number(draft.amount) || 0,
        esiEligibleWage: draft.esiApplicable === 'Yes' ? Number(draft.amount) || 0 : 0,
        overtimeWage: Math.max(0, Number(draft.otRate) || 0),
        salaryAdvance: 0,
        otherDeductions: 0,
        payableDays: Math.max(1, Number(draft.divisor) || 30),
      });
    } catch (caught) {
      setErr(staffErrorMessage(caught));
    }
  }

  const exportHead = [
    'Code',
    'Name',
    'Salary type',
    'Salary',
    'PF / ESI',
    'Bank',
    'Account ending',
    'IFSC',
    'UPI ID',
  ];
  const exportRows: (string | number)[][] = shown.map((s) => [
    s.code,
    s.name,
    s.salaryType,
    s.baseSalary,
    [s.pfApplicable === 'Yes' ? 'PF' : '', s.esiApplicable === 'Yes' ? 'ESI' : '']
      .filter(Boolean)
      .join(' + ') || 'None',
    s.bankName || '-',
    s.accountNo ? s.accountNo.slice(-4) : '-',
    s.ifsc || '-',
    s.upiId || '-',
  ]);

  const hasFilters = Boolean(q.trim() || onlyMissing);

  return (
    <>
      {error && !loading && (
        <div className="staff-err" role="alert">
          {error}
        </div>
      )}
      <div className="staff-sensitive-banner" role="note">
        <div className="staff-sensitive-banner-body">
          <Icon name="lock" size={18} />
          <div>
            <b>{t('staff_sal_banner_title', 'Sensitive Payroll & Banking Information')}</b>
            <span>
              {t(
                'staff_sal_banner_desc',
                'Salary figures, PF/ESI identifiers, bank account numbers, and UPI details are confidential. Account numbers are masked in the register and every change is recorded in the audit log.'
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="att-stats">
        <Stat
          label={t('staff_employees_lbl', 'Employees')}
          value={staff.length}
          icon={<Icon name="daily" size={18} />}
        />
        <Stat
          label={t('staff_sal_monthly_active', 'Monthly payroll (active)')}
          value={inr(total)}
          icon={<Icon name="payroll" size={18} />}
        />
        <Stat
          label={t('staff_sal_bank_ok', 'Bank details complete')}
          value={`${bankOk} ${t('staff_of', 'of')} ${staff.length}`}
          tone="ok"
          icon={<Icon name="check" size={18} />}
        />
        <Stat
          label={t('staff_sal_bank_miss', 'Bank details missing')}
          value={bankMiss}
          tone={bankMiss ? 'bad' : 'ok'}
          icon={<Icon name="close" size={18} />}
        />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <Fld label={t('staff_search', 'Search')}>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t('staff_ph_search_id', 'Name or employee ID...')}
                  aria-label="Search employee"
                />
              </div>
            </Fld>
            <label className="staff-check" style={{ paddingBottom: 7 }}>
              <input
                type="checkbox"
                checked={onlyMissing}
                onChange={(e) => setOnlyMissing(e.target.checked)}
              />
              {t('staff_sal_only_missing', 'Only missing bank / UPI')}
            </label>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">
              {t('staff_showing', 'Showing')}
              <strong>{shown.length}</strong>
              {t('staff_of', 'of')}
              <strong>{staff.length}</strong>
            </span>
            {hasFilters && (
              <button
                type="button"
                className="mini cancel"
                onClick={() => {
                  setQ('');
                  setOnlyMissing(false);
                }}
              >
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
          </div>
        </div>
        <div className="staff-filter-foot">
          <span>
            {revs.length > 0
              ? `Last salary change: ${revs[0].name} (${revs[0].oldText} → ${revs[0].newText})`
              : 'Full account numbers are never exposed in the register.'}
          </span>
        </div>
      </div>

      <Card
        title={t('staff_sal_register', 'Salary & Bank Register')}
        icon={<Icon name="payroll" size={16} />}
        right={
          <StaffExportBar
            filenameBase="salary-register"
            title="Washdoor Staff Salary Register"
            head={exportHead}
            rows={exportRows}
          />
        }
      >
        <Tbl
          resizable
          resizeKey="washdoor_staff_salary_col_widths"
          head={[
            t('staff_col_employee', 'Employee'),
            t('staff_salary_type', 'Salary type'),
            t('staff_col_salary', 'Salary'),
            'PF / ESI',
            t('staff_col_bank', 'Bank'),
            t('staff_col_acc_end', 'Account ending'),
            'IFSC',
            'UPI ID',
            t('staff_col_action', 'Action'),
          ]}
          defaultPageSize={10}
          empty={t('staff_no_employees', 'No employees found.')}
          rows={shown.map((s) => {
            const statTag = [
              s.pfApplicable === 'Yes' ? 'PF' : '',
              s.esiApplicable === 'Yes' ? 'ESI' : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return [
              <div className="staff-emp" key={s.id}>
                <span className="staff-avatar">{initials(s.name)}</span>
                <div className="staff-emp-meta">
                  <b>{s.name}</b>
                  <small>{s.code}</small>
                </div>
              </div>,
              s.salaryType,
              money(s.baseSalary, s.salaryType),
              statTag ? (
                <span className="att-badge t-present">{statTag}</span>
              ) : (
                <span className="att-mut">-</span>
              ),
              s.bankName || (
                <span className="att-badge t-absent">{t('staff_not_added', 'Not added')}</span>
              ),
              displayAccountNo(s.accountNo),
              s.ifsc || '-',
              s.upiId || '-',
              <button
                type="button"
                className="mini"
                onClick={() => {
                  void startEdit(s);
                }}
              >
                <Icon name="edit" size={13} /> {t('staff_edit', 'Edit')}
              </button>,
            ];
          })}
        />
      </Card>

      {draft && editing && (
        <div
          className="att-modal-overlay att-view-modal-overlay"
          onClick={() => {
            setDraft(null);
            setEditId('');
            setErr('');
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Edit salary for ${editing.name}`}
        >
          <div
            className="att-modal staff-emp-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(760px, 96vw)' }}
          >
            <div className="att-modal-head">
              <h3>
                Salary, PF/ESI, Bank &amp; UPI: {editing.name} ({editing.code})
              </h3>
              <button
                type="button"
                className="att-modal-close"
                onClick={() => {
                  setDraft(null);
                  setEditId('');
                  setErr('');
                }}
                aria-label="Close"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="staff-sensitive-banner compact" role="note">
                <div className="staff-sensitive-banner-body">
                  <Icon name="lock" size={16} />
                  <span>
                    Confidential payroll update: all salary, PF/ESI, bank, and UPI edits are logged
                    in the audit trail.
                  </span>
                </div>
              </div>
              <div className="staff-subsec" style={{ marginTop: 0 }}>
                Salary Settings
              </div>
              <div className="staff-modal-grid">
                <Fld label="Salary type">
                  <StaffSelect
                    value={draft.salaryType}
                    onChange={(v) => setDraft({ ...draft, salaryType: v as SalaryType })}
                    options={[
                      'Monthly',
                      'Weekly',
                      'Daily',
                      'Hourly',
                      'Garment-based',
                      'Delivery-based',
                      'Contract',
                    ]}
                    aria-label="Salary type"
                  />
                </Fld>
                <div className="staff-field-wrap">
                  <Fld label={`Amount (${currencySymbol})`}>
                    <input
                      className={fieldErrs.amount ? 'is-invalid' : ''}
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      value={draft.amount}
                      onChange={(e) => {
                        const cleaned = sanitizeNumericAmountInput(e.target.value);
                        setDraft({ ...draft, amount: cleaned });
                        setFieldErrs((p) => ({ ...p, amount: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.amount && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.amount}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <SalaryFld label="Pay mode" required>
                    <StaffSelect
                      className={fieldErrs.payMode ? 'is-invalid' : ''}
                      value={draft.payMode}
                      onChange={(v) => {
                        setDraft({ ...draft, payMode: v });
                        setFieldErrs((p) => ({ ...p, payMode: undefined }));
                      }}
                      placeholder="Select pay mode"
                      options={['Bank Transfer', 'UPI', 'Cash', 'Cheque']}
                      aria-label="Pay mode"
                    />
                  </SalaryFld>
                  {fieldErrs.payMode && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.payMode}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label="Week working days divisor">
                    <input
                      className={fieldErrs.weekWorkingDaysDivisor ? 'is-invalid' : ''}
                      type="number"
                      min={1}
                      value={draft.weekWorkingDaysDivisor}
                      onChange={(e) => {
                        setDraft({ ...draft, weekWorkingDaysDivisor: e.target.value });
                        setFieldErrs((p) => ({ ...p, weekWorkingDaysDivisor: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.weekWorkingDaysDivisor && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.weekWorkingDaysDivisor}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label={`Overtime rate (per hr ${currencySymbol})`}>
                    <input
                      className={fieldErrs.otRate ? 'is-invalid' : ''}
                      type="number"
                      min={0}
                      value={draft.otRate}
                      onChange={(e) => {
                        setDraft({ ...draft, otRate: e.target.value });
                        setFieldErrs((p) => ({ ...p, otRate: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.otRate && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.otRate}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label="Overtime multiplier">
                    <input
                      className={fieldErrs.otMultiplier ? 'is-invalid' : ''}
                      type="number"
                      min={0}
                      step="0.01"
                      value={draft.otMultiplier}
                      onChange={(e) => {
                        setDraft({ ...draft, otMultiplier: e.target.value });
                        setFieldErrs((p) => ({ ...p, otMultiplier: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.otMultiplier && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.otMultiplier}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label={`Default allowance (${currencySymbol})`}>
                    <input
                      className={fieldErrs.allowance ? 'is-invalid' : ''}
                      type="number"
                      min={0}
                      value={draft.allowance}
                      onChange={(e) => {
                        setDraft({ ...draft, allowance: e.target.value });
                        setFieldErrs((p) => ({ ...p, allowance: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.allowance && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.allowance}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label="Default PF (%)">
                    <input
                      className={fieldErrs.pfPercent ? 'is-invalid' : ''}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={draft.pfPercent}
                      onChange={(e) => {
                        setDraft({ ...draft, pfPercent: e.target.value });
                        setFieldErrs((p) => ({ ...p, pfPercent: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.pfPercent && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.pfPercent}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label="Default ESI (%)">
                    <input
                      className={fieldErrs.esiPercent ? 'is-invalid' : ''}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={draft.esiPercent}
                      onChange={(e) => {
                        setDraft({ ...draft, esiPercent: e.target.value });
                        setFieldErrs((p) => ({ ...p, esiPercent: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.esiPercent && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.esiPercent}
                    </span>
                  )}
                </div>
              </div>

              <div className="staff-subsec">PF &amp; ESI Details</div>
              <div className="staff-modal-grid">
                <Fld label="PF Applicable">
                  <StaffSelect
                    value={draft.pfApplicable}
                    onChange={(v) => {
                      setDraft({ ...draft, pfApplicable: v as 'Yes' | 'No' });
                      if (v === 'No') setFieldErrs((p) => ({ ...p, pfUan: undefined }));
                    }}
                    options={['No', 'Yes']}
                    aria-label="PF Applicable"
                  />
                </Fld>
                <div className="staff-field-wrap">
                  <Fld label="UAN Number">
                    <input
                      className={fieldErrs.pfUan ? 'is-invalid' : ''}
                      maxLength={12}
                      inputMode="numeric"
                      value={draft.pfUan}
                      onChange={(e) => {
                        setDraft({ ...draft, pfUan: e.target.value.replace(/\D/g, '') });
                        setFieldErrs((p) => ({ ...p, pfUan: undefined }));
                      }}
                      placeholder="12-digit UAN"
                    />
                  </Fld>
                  {fieldErrs.pfUan && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.pfUan}
                    </span>
                  )}
                </div>
                <Fld label="PF Member / Account ID">
                  <input
                    value={draft.pfMemberId}
                    onChange={(e) => setDraft({ ...draft, pfMemberId: e.target.value })}
                    placeholder="PF member ID"
                  />
                </Fld>
                <Fld label="ESI Applicable">
                  <StaffSelect
                    value={draft.esiApplicable}
                    onChange={(v) => {
                      setDraft({ ...draft, esiApplicable: v as 'Yes' | 'No' });
                      if (v === 'No') setFieldErrs((p) => ({ ...p, esiNumber: undefined }));
                    }}
                    options={['No', 'Yes']}
                    aria-label="ESI Applicable"
                  />
                </Fld>
                <div className="staff-field-wrap">
                  <Fld label="ESI Number">
                    <input
                      className={fieldErrs.esiNumber ? 'is-invalid' : ''}
                      maxLength={17}
                      inputMode="numeric"
                      value={draft.esiNumber}
                      onChange={(e) => {
                        setDraft({ ...draft, esiNumber: e.target.value.replace(/\D/g, '') });
                        setFieldErrs((p) => ({ ...p, esiNumber: undefined }));
                      }}
                      placeholder="10–17 digit ESI number"
                    />
                  </Fld>
                  {fieldErrs.esiNumber && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.esiNumber}
                    </span>
                  )}
                </div>
              </div>

              <div className="staff-subsec">Bank &amp; UPI Payment Details</div>
              <div className="staff-modal-grid">
                <div className="staff-field-wrap">
                  <SalaryFld label="Bank name">
                    <input
                      className={fieldErrs.bankName ? 'is-invalid' : ''}
                      value={draft.bankName}
                      onChange={(e) => {
                        setDraft({ ...draft, bankName: e.target.value });
                        setFieldErrs((p) => ({ ...p, bankName: undefined }));
                      }}
                    />
                  </SalaryFld>
                  {fieldErrs.bankName && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.bankName}
                    </span>
                  )}
                </div>
                <Fld label="Account holder name">
                  <input
                    value={draft.accountHolder}
                    onChange={(e) => setDraft({ ...draft, accountHolder: e.target.value })}
                  />
                </Fld>
                <div className="staff-field-wrap">
                  <SalaryFld label="Account number">
                    <div className="staff-secret-row">
                      <input
                        className={fieldErrs.accountNo ? 'is-invalid' : ''}
                        inputMode="numeric"
                        autoComplete="off"
                        readOnly={
                          Boolean(editing.accountNo) &&
                          (draft.accountNo.includes('*') || draft.accountNo.includes('•')) &&
                          !editingMaskedAcc
                        }
                        placeholder={
                          editingMaskedAcc && editing.accountNo
                            ? `New account no. (saved: ${editing.accountNo})`
                            : 'Enter full account number'
                        }
                        value={draft.accountNo}
                        onKeyDown={(e) => {
                          const isMasked =
                            draft.accountNo.includes('*') || draft.accountNo.includes('•');
                          if (editing.accountNo && isMasked && !editingMaskedAcc) {
                            if (/^\d$/.test(e.key)) {
                              e.preventDefault();
                              setEditingMaskedAcc(true);
                              setDraft({ ...draft, accountNo: e.key });
                              setFieldErrs((p) => ({ ...p, accountNo: undefined }));
                            } else if (e.key === 'Backspace' || e.key === 'Delete') {
                              e.preventDefault();
                              setEditingMaskedAcc(true);
                              setDraft({ ...draft, accountNo: '' });
                              setFieldErrs((p) => ({ ...p, accountNo: undefined }));
                            }
                          }
                        }}
                        onChange={(e) => {
                          setDraft({ ...draft, accountNo: e.target.value.replace(/\D/g, '') });
                          setFieldErrs((p) => ({ ...p, accountNo: undefined }));
                        }}
                        onBlur={() => {
                          if (
                            editingMaskedAcc &&
                            !draft.accountNo &&
                            editing.accountNo &&
                            (editing.accountNo.includes('*') || editing.accountNo.includes('•'))
                          ) {
                            setEditingMaskedAcc(false);
                            setDraft({ ...draft, accountNo: editing.accountNo });
                          }
                        }}
                      />
                      {Boolean(editing.accountNo) &&
                        (editing.accountNo.includes('*') || editing.accountNo.includes('•')) && (
                          <button
                            type="button"
                            className="mini cancel staff-secret-toggle"
                            onClick={() => {
                              if (editingMaskedAcc) {
                                setEditingMaskedAcc(false);
                                setDraft({ ...draft, accountNo: editing.accountNo });
                                setFieldErrs((p) => ({ ...p, accountNo: undefined }));
                              } else {
                                setEditingMaskedAcc(true);
                                setDraft({ ...draft, accountNo: '' });
                                setFieldErrs((p) => ({ ...p, accountNo: undefined }));
                              }
                            }}
                          >
                            {editingMaskedAcc ? 'Keep saved' : 'Change'}
                          </button>
                        )}
                    </div>
                  </SalaryFld>
                  {fieldErrs.accountNo && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.accountNo}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <SalaryFld label="IFSC">
                    <input
                      className={fieldErrs.ifsc ? 'is-invalid' : ''}
                      value={draft.ifsc}
                      onChange={(e) => {
                        setDraft({ ...draft, ifsc: e.target.value.toUpperCase() });
                        setFieldErrs((p) => ({ ...p, ifsc: undefined }));
                      }}
                    />
                  </SalaryFld>
                  {fieldErrs.ifsc && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.ifsc}
                    </span>
                  )}
                </div>
                <Fld label="Bank branch">
                  <input
                    value={draft.bankBranch}
                    onChange={(e) => setDraft({ ...draft, bankBranch: e.target.value })}
                  />
                </Fld>
                <Fld label="UPI app">
                  <StaffSelect
                    value={draft.upiApp}
                    onChange={(v) => setDraft({ ...draft, upiApp: v })}
                    placeholder="Select UPI app"
                    options={['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'Other UPI App']}
                    aria-label="UPI app"
                  />
                </Fld>
                <div className="staff-field-wrap">
                  <Fld label="UPI ID">
                    <input
                      className={fieldErrs.upiId ? 'is-invalid' : ''}
                      placeholder="name@upi"
                      value={draft.upiId}
                      onChange={(e) => {
                        setDraft({ ...draft, upiId: e.target.value });
                        setFieldErrs((p) => ({ ...p, upiId: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.upiId && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.upiId}
                    </span>
                  )}
                </div>
                <div className="staff-field-wrap">
                  <Fld label="UPI registered mobile">
                    <input
                      className={fieldErrs.upiMobile ? 'is-invalid' : ''}
                      maxLength={16}
                      inputMode="numeric"
                      value={draft.upiMobile}
                      onChange={(e) => {
                        setDraft({ ...draft, upiMobile: cleanPhoneInput(e.target.value) });
                        setFieldErrs((p) => ({ ...p, upiMobile: undefined }));
                      }}
                    />
                  </Fld>
                  {fieldErrs.upiMobile && (
                    <span className="staff-fld-err" role="alert">
                      {fieldErrs.upiMobile}
                    </span>
                  )}
                </div>
              </div>

              <div className="staff-subsec">Statutory Salary Preview</div>
              <div className="staff-modal-grid">
                <div className="staff-field-wrap">
                  <button
                    type="button"
                    className="mini"
                    onClick={() => {
                      void calculatePreview();
                    }}
                    disabled={previewHook.loading}
                  >
                    {previewHook.loading ? 'Calculating...' : 'Calculate PF / ESI preview'}
                  </button>
                </div>
                {previewHook.preview && (
                  <>
                    <div className="staff-org-detail-item">
                      <span>Gross salary</span>
                      <strong>{inr(previewHook.preview.grossSalary)}</strong>
                    </div>
                    <div className="staff-org-detail-item">
                      <span>Employee PF</span>
                      <strong>{inr(previewHook.preview.employeePf)}</strong>
                    </div>
                    <div className="staff-org-detail-item">
                      <span>Employer PF</span>
                      <strong>{inr(previewHook.preview.employerEpf)}</strong>
                    </div>
                    <div className="staff-org-detail-item">
                      <span>Employee ESI</span>
                      <strong>{inr(previewHook.preview.employeeEsi)}</strong>
                    </div>
                    <div className="staff-org-detail-item">
                      <span>Employer ESI</span>
                      <strong>{inr(previewHook.preview.employerEsi)}</strong>
                    </div>
                    <div className="staff-org-detail-item">
                      <span>Estimated net salary</span>
                      <strong>{inr(previewHook.preview.estimatedNetSalary)}</strong>
                    </div>
                  </>
                )}
              </div>
              {(err || previewHook.error) && (
                <div className="staff-err" role="alert">
                  {err || previewHook.error}
                </div>
              )}
            </div>
            <div className="att-modal-foot">
              <button
                type="button"
                className="cancel"
                onClick={() => {
                  setDraft(null);
                  setEditId('');
                  setErr('');
                }}
              >
                {t('staff_cancel', 'Cancel')}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  void save();
                }}
              >
                {t('staff_sal_save_changes', 'Save changes')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
