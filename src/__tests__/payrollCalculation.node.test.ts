/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { EProfile, PayrollEmployee } from '../features/staff-management/payroll/payroll.types.ts';

const {
  autoComputeAbsent,
  calcRow,
  formatBaseCalculationStep,
  getDivisorMeta,
  getStatutoryPct,
  hasAttendanceForPeriod,
  syncWorkFromAttendance,
} = await import('../features/staff-management/payroll/payrollCalc.ts');
const { seed: seedAttendance } = await import('../features/staff-management/attendance/attendanceEngine.ts');
const {
  createEmptyPayrollState,
  extractPayrollError,
  mapMonthlyRegisterRow,
  mapPayslipToRow,
} = await import('../features/staff-management/services/payrollHydrationService.ts');

const root = process.cwd();

const baseRules = {
  monthDays: 26,
  weekDays: 6,
  hoursPerDay: 8,
  otMultiplier: 1.5,
  pfPct: 12,
  esiPct: 0.75,
};

const baseProfile: EProfile = {
  mobile: '', email: '', dob: '', address: '', refName: '', refContact: '', emergencyName: '', emergencyContact: '',
  payMode: 'Bank Transfer', divisor: 26, workHistory: '',
  pfApplicable: 'Yes', pfUan: '', pfMemberId: '',
  esiApplicable: 'No', esiNumber: '',
  bankName: '', accountHolder: '', accountNo: '', ifsc: '', bankBranch: '', upiApp: '', upiId: '', upiMobile: '',
  docs: { idProof: '', addressProof: '', photo: '', resume: '' },
};

const period = { id: 'p1', start: '2027-01-01', end: '2027-01-31', status: 'Open' as const };

test('calcRow and divisor meta match Arun Kumar monthly + PF/ESI calculation', () => {
  const emp = {
    id: 'e1',
    code: 'EMP-001',
    name: 'Arun Kumar',
    branch: 'Main Branch',
    model: 'monthly' as const,
    rate: 15000,
    otRate: 180,
    allowance: 1000,
    statutory: true,
    notes: '',
  };
  const db = {
    branches: ['Main Branch'],
    employees: [emp],
    periods: [period],
    activeId: 'p1',
    work: { 'p1:e1': { present: 25, absent: 1, paid: 0, hours: 0, units: 0, src: { present: 25, absent: 1, paid: 0, hours: 0, units: 0 } } },
    adj: { 'p1:e1': { otHours: 4, bonus: 0, allowance: null, advance: 0, other: 0 } },
    payments: [],
    rules: baseRules,
    logs: [],
  };

  const div = getDivisorMeta(emp, baseRules);
  assert.equal(div.divisor, 26);
  assert.equal(div.label, '÷ 26');
  assert.equal(div.perUnit, 576.92);

  assert.equal(autoComputeAbsent('monthly', 25, 0, baseRules), 1);

  const row = calcRow(db, period, emp);
  assert.equal(row.base, 14423.08);
  assert.equal(row.ot, 720);
  assert.equal(row.gross, 16143.08);
  assert.equal(row.statutory, 1838.94);
  assert.equal(row.deductions, 1838.94);
  assert.equal(row.net, 14304.14);
});

test('calcRow uses dynamic Pay Rules divisor and employee-specific overrides', () => {
  const rules = { monthDays: 28, weekDays: 6, hoursPerDay: 8, otMultiplier: 1.5, pfPct: 12, esiPct: 0.75 };
  const monthly = {
    id: 'e1', code: 'E1', name: 'Monthly', branch: 'Main', model: 'monthly' as const,
    rate: 40000, otRate: 0, allowance: 0, statutory: false, notes: '',
  };
  const monthlyWork = { present: 23, absent: 5, paid: 0, hours: 0, units: 0, src: { present: 23, absent: 5, paid: 0, hours: 0, units: 0 } };
  const monthlyDb = {
    branches: ['Main'], employees: [monthly], periods: [period], activeId: 'p1',
    work: { 'p1:e1': monthlyWork },
    adj: { 'p1:e1': { otHours: 0, bonus: 0, allowance: null, advance: 0, other: 0 } },
    payments: [], rules, logs: [],
  };
  const monthlyRow = calcRow(monthlyDb, period, monthly);
  assert.equal(monthlyRow.base, 32857.14);
  assert.equal(getDivisorMeta(monthly, rules).label, '÷ 28');
  assert.equal(autoComputeAbsent('monthly', 23, 0, rules), 5);

  const weekly: PayrollEmployee = {
    id: 'e1', code: 'E2', name: 'Weekly', branch: 'Main', model: 'weekly',
    rate: 2000, otRate: 0, allowance: 0, statutory: false, notes: '',
    profile: { ...baseProfile, weekWorkingDaysDivisor: 6, otMultiplier: 2, pfPercent: 10, esiPercent: 1, pfApplicable: 'Yes', esiApplicable: 'Yes' },
  };
  const weeklyWork = { present: 5, absent: 1, paid: 0, hours: 0, units: 0, src: { present: 5, absent: 1, paid: 0, hours: 0, units: 0 } };
  const weeklyDb = {
    branches: ['Main'], employees: [weekly], periods: [period], activeId: 'p1',
    work: { 'p1:e1': weeklyWork },
    adj: { 'p1:e1': { otHours: 2, bonus: 0, allowance: null, advance: 0, other: 0 } },
    payments: [], rules, logs: [],
  };
  const weeklyRow = calcRow(weeklyDb, period, weekly);
  assert.equal(weeklyRow.base, 1666.67);
  assert.equal(weeklyRow.ot, 166.67);
  assert.equal(weeklyRow.statutory, 183.33);
});

test('getStatutoryPct applies PF (12%) and ESI (0.75%) individually when profile flags are set', () => {
  const baseEmp = {
    id: 'e1',
    code: 'EMP-001',
    name: 'Test',
    branch: 'Main',
    model: 'monthly' as const,
    rate: 10000,
    otRate: 0,
    allowance: 0,
    statutory: true,
    notes: '',
    profile: {
      mobile: '', email: '', dob: '', address: '', refName: '', refContact: '', emergencyName: '', emergencyContact: '',
      payMode: 'Bank Transfer', divisor: 26, workHistory: '',
      pfApplicable: 'Yes' as const, pfUan: '', pfMemberId: '',
      esiApplicable: 'No' as const, esiNumber: '',
      bankName: '', accountHolder: '', accountNo: '', ifsc: '', bankBranch: '', upiApp: '', upiId: '', upiMobile: '',
      docs: { idProof: '', addressProof: '', photo: '', resume: '' },
    },
  };
  assert.equal(getStatutoryPct(baseEmp, baseRules), 12);
  assert.equal(getStatutoryPct({ ...baseEmp, profile: { ...baseEmp.profile, pfApplicable: 'No', esiApplicable: 'Yes' } }, baseRules), 0.75);
  assert.equal(getStatutoryPct({ ...baseEmp, profile: { ...baseEmp.profile, esiApplicable: 'Yes' } }, baseRules), 12.75);
});

test('calcRow supports weekly, daily, hourly, delivery, garment, and contract models', () => {
  const mkDb = (model: 'weekly' | 'daily' | 'hourly' | 'delivery' | 'garment' | 'contract', rate: number, work: { present: number; absent: number; paid: number; hours: number; units: number }) => {
    const emp: PayrollEmployee = { id: 'e1', code: 'E1', name: 'Emp', branch: 'Main', model, rate, otRate: 0, allowance: 0, statutory: false, notes: '' };
    const db = {
      branches: ['Main'],
      employees: [emp],
      periods: [period],
      activeId: 'p1',
      work: { 'p1:e1': { ...work, src: work } },
      adj: {},
      payments: [],
      rules: baseRules,
      logs: [],
    };
    return calcRow(db, period, emp);
  };

  assert.equal(mkDb('weekly', 4200, { present: 5, absent: 1, paid: 0, hours: 0, units: 0 }).base, 3500);
  assert.equal(mkDb('daily', 650, { present: 2, absent: 24, paid: 0, hours: 0, units: 0 }).base, 1300);
  assert.equal(mkDb('hourly', 90, { present: 0, absent: 0, paid: 0, hours: 10, units: 0 }).base, 900);
  assert.equal(mkDb('delivery', 25, { present: 20, absent: 0, paid: 0, hours: 0, units: 12 }).base, 300);
  assert.equal(mkDb('garment', 12, { present: 0, absent: 0, paid: 0, hours: 0, units: 100 }).base, 1200);
  assert.equal(mkDb('contract', 14000, { present: 0, absent: 0, paid: 0, hours: 0, units: 0 }).base, 14000);
});

test('syncWorkFromAttendance calculates Present (incl. half-days), Absent, Paid Leave, Hours, and preserves manual overrides', () => {
  const att = seedAttendance();
  const ym = '2026-12';
  const curPeriod = { id: 'pc', start: `${ym}-01`, end: `${ym}-10`, status: 'Open' as const };
  // Inject deterministic records for Meena S (e4) in 2026-12-01..2026-12-10
  att.records = [
    { id: 'r1', empId: 'e4', date: '2026-12-01', in: '10:00', out: '19:00', breakMin: 60, source: 'Manual' },
    { id: 'r2', empId: 'e4', date: '2026-12-02', in: '10:00', out: '14:00', breakMin: 0, source: 'Manual', statusOverride: 'Half-day' },
  ];
  att.leaves = [
    { id: 'lv1', empId: 'e4', typeId: 'l1', from: '2026-12-03', to: '2026-12-03', reason: 'Personal', status: 'Approved' },
  ];
  assert.equal(hasAttendanceForPeriod(att, curPeriod), true);

  const meena = {
    id: 'p4',
    code: 'EMP-004',
    name: 'Meena S',
    branch: 'City Centre',
    model: 'monthly' as const,
    rate: 16000,
    otRate: 115,
    allowance: 800,
    statutory: true,
    notes: '',
  };
  const arun = {
    id: 'p1',
    code: 'EMP-001',
    name: 'Arun Kumar',
    branch: 'Main Branch',
    model: 'monthly' as const,
    rate: 15000,
    otRate: 180,
    allowance: 1000,
    statutory: true,
    notes: '',
  };
  const db = {
    branches: ['Main Branch', 'City Centre'],
    employees: [arun, meena],
    periods: [curPeriod],
    activeId: 'pc',
    work: {
      'pc:p1': { present: 25, absent: 1, paid: 0, hours: 200, units: 10, src: { present: 20, absent: 6, paid: 0, hours: 160, units: 10 } },
    },
    adj: {},
    payments: [],
    rules: baseRules,
    logs: [],
  };

  const res = syncWorkFromAttendance(db, curPeriod, att, { preserveManualOverrides: true });
  assert.equal(res.matched, 2);
  // Arun Kumar was manually overridden (present 25 !== src 20), so his work is preserved
  assert.equal(res.work['pc:p1']?.present, 25);
  // Meena S has 1 full day + 1 half-day = 1.5 present, 1 paid leave, 12 worked hours (8h + 4h)
  assert.equal(res.work['pc:p4']?.present, 1.5);
  assert.equal(res.work['pc:p4']?.paid, 1);
  assert.equal(res.work['pc:p4']?.hours, 12);
});

test('calcRow computes separate pfDeduction and esiDeduction and preserves explicit zero overrides', () => {
  const emp = {
    id: 'e-stat',
    code: 'EMP-010',
    name: 'Priya',
    branch: 'Main',
    model: 'monthly' as const,
    rate: 26000,
    otRate: 0,
    allowance: 0,
    statutory: true,
    notes: '',
    profile: {
      mobile: '', email: '', dob: '', address: '', refName: '', refContact: '', emergencyName: '', emergencyContact: '',
      payMode: 'Bank Transfer', divisor: 26, workHistory: '',
      pfApplicable: 'Yes' as const, pfUan: '', pfMemberId: '',
      esiApplicable: 'No' as const, esiNumber: '',
      bankName: '', accountHolder: '', accountNo: '', ifsc: '', bankBranch: '', upiApp: '', upiId: '', upiMobile: '',
      docs: { idProof: '', addressProof: '', photo: '', resume: '' },
    },
  };
  const baseDb = {
    branches: ['Main'],
    employees: [emp],
    periods: [period],
    activeId: 'p1',
    work: { 'p1:e-stat': { present: 26, absent: 0, paid: 0, hours: 208, units: 0, src: { present: 26, absent: 0, paid: 0, hours: 208, units: 0 } } },
    adj: {},
    payments: [],
    rules: baseRules,
    logs: [],
  };

  // PF only (12%), ESI disabled (0%)
  const pfOnlyRow = calcRow(baseDb, period, emp);
  assert.equal(pfOnlyRow.base, 26000);
  assert.equal(pfOnlyRow.pfDeduction, 3120);
  assert.equal(pfOnlyRow.esiDeduction, 0);
  assert.equal(pfOnlyRow.statutory, 3120);
  assert.equal(pfOnlyRow.net, 22880);

  // Explicit zero overrides for baseOverride, statutoryOverride, netOverride must not fall back
  const zeroOverrideDb = {
    ...baseDb,
    adj: {
      'p1:e-stat': { otHours: 0, bonus: 500, allowance: null, advance: 1000, other: 200, baseOverride: 0, statutoryOverride: 0, netOverride: 0 },
    },
  };
  const zeroRow = calcRow(zeroOverrideDb, period, emp);
  assert.equal(zeroRow.base, 0);
  assert.equal(zeroRow.gross, 500);
  assert.equal(zeroRow.statutory, 0);
  assert.equal(zeroRow.net, 0);

  // Deductions exceeding gross must clamp Net to 0
  const floorDb = {
    ...baseDb,
    adj: { 'p1:e-stat': { otHours: 0, bonus: 0, allowance: 0, advance: 30000, other: 5000 } },
  };
  assert.equal(calcRow(floorDb, period, emp).net, 0);
});

test('Payroll hydration and master data service enforce 26-day default divisor and clean error handling', () => {
  const empty = createEmptyPayrollState();
  assert.equal(empty.db.rules.monthDays, 26);

  assert.match(extractPayrollError({ status: 409 }, 'Fallback'), /Conflict/i);
  assert.equal(extractPayrollError({ userMessage: 'Period already finalized' }, 'Fallback'), 'Period already finalized');
  assert.equal(extractPayrollError({}, 'Fallback'), 'Fallback');

  const mappedReg = mapMonthlyRegisterRow({
    payPeriodId: 'p1',
    periodStartDate: '2026-12-01',
    periodEndDate: '2026-12-31',
    periodStatus: 'OPEN',
    employeeId: 'e1',
    employeeCode: 'EMP-001',
    employeeName: 'Arun Kumar',
    branchName: 'Main',
    departmentName: 'Wash',
    model: 'MONTHLY',
    paidDays: 24,
    hours: 192,
    units: 0,
    otHours: 2,
    basePay: 24000,
    otPay: 300,
    allowance: 500,
    bonus: 0,
    grossPay: 24800,
    pfDeduction: 2880,
    esiDeduction: 180,
    advance: 2000,
    otherDeduction: 100,
    totalDeduction: 5160,
    netPay: 19640,
    paidAmount: 10000,
    outstandingAmount: 9640,
  });
  assert.equal(mappedReg.statutory, 3060);
  assert.equal(mappedReg.net, 19640);
  assert.equal(mappedReg.outstanding, 9640);

  const mappedSlip = mapPayslipToRow({
    id: 'ps-2',
    payPeriodId: 'p1',
    employeeId: 'e1',
    employeeCode: 'EMP-001',
    employeeName: 'Arun Kumar',
    branchName: 'Main',
    departmentName: 'Wash',
    model: 'MONTHLY',
    rate: 26000,
    presentDays: 24,
    absentDays: 2,
    paidDays: 0,
    hours: 192,
    units: 0,
    otHours: 0,
    basePay: 24000,
    otPay: 0,
    allowance: 0,
    bonus: 0,
    grossPay: 24000,
    pfDeduction: 2880,
    esiDeduction: 0,
    statutoryTotal: 2880,
    advance: 0,
    otherDeduction: 0,
    totalDeduction: 2880,
    netPay: 21120,
    status: 'OPEN',
  });
  assert.equal(mappedSlip.payslipId, 'ps-2');
  assert.equal(mappedSlip.outstanding, 21120);
});

test('Payroll module source guards prevent Escape blur commit bug, duplicate IDs, and mobile layout regressions', () => {
  const payrollPageSrc = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'payroll', 'PayrollPage.tsx'), 'utf8');
  const financeTabsSrc = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'payroll', 'PayrollFinanceTabs.tsx'), 'utf8');
  const masterSrc = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'services', 'hrMasterDataService.ts'), 'utf8');
  const payrollCss = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'payroll', 'payroll.css'), 'utf8');
  const financeCss = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'payroll', 'payrollFinance.css'), 'utf8');

  // hrMasterDataService fallback divisor 26
  assert.match(masterSrc, /divisor:\s*comp\?\.workingDaysDivisor\s*\?\?\s*26/);

  // PayrollPage Escape key guard + NaN-safe Pay Rules + Advance Repayments & Deduction Ledger removal
  assert.match(payrollPageSrc, /skipCommitRef\.current\s*=\s*true/);
  assert.match(payrollPageSrc, /Number\(r\.monthDays\)\s*\|\|\s*26/);
  assert.doesNotMatch(payrollPageSrc, /AdvanceRepaymentsPanel|getEmployeeAdvanceInfo|getEmployeeOtherDeductions/);
  assert.doesNotMatch(financeTabsSrc, /id:\s*'(?:advances|repayments|deductions|advlogs)'/);
  assert.match(financeTabsSrc, /id:\s*'sheet'/);
  assert.match(financeTabsSrc, /id:\s*'pfesi'/);

  // PayrollFinanceTabs ID uniqueness + async empId sync + statutory zero guard + Cash ref preservation
  assert.match(financeTabsSrc, /function nextSeqId\(/);
  assert.match(financeTabsSrc, /nextSeqId\('ADV'/);
  assert.match(financeTabsSrc, /nextSeqId\('REP'/);
  assert.match(financeTabsSrc, /nextSeqId\('DED'/);
  assert.match(financeTabsSrc, /ref\.trim\(\)\s*\|\|\s*\(mode\s*===\s*'Cash'/);
  assert.match(financeTabsSrc, /splitZeroWithTotal/);
  assert.match(financeTabsSrc, /value="Advance Deleted"/);

  // Responsive & Print CSS guards
  assert.match(payrollCss, /@media screen and \(max-width:\s*1000px\)/);
  assert.match(payrollCss, /body:has\(\.pay-print\)\s*\*/);
  assert.match(financeCss, /@media screen and \(max-width:\s*1280px\)/);
  assert.match(financeCss, /@media screen and \(max-width:\s*375px\)/);

  // Paid absence UI and hydration restricted to monthly model only, Base & Gross read-only, numeric input guards
  assert.match(payrollPageSrc, /r\.model === 'monthly'\s*\?\s*ed\(`\$\{p\.id\}-\$\{r\.empId\}-paid-/);
  assert.match(payrollPageSrc, /clearNonMonthlyPaidWork/);
  assert.doesNotMatch(payrollPageSrc, /-base-\$\{r\.base\}/);
  assert.doesNotMatch(payrollPageSrc, /-gross-\$\{r\.gross\}/);
  assert.match(payrollPageSrc, /title=\{baseStepTip\}[\s\S]*?\{num\(r\.base\)\}/);
  assert.match(payrollPageSrc, /title=\{grossStepTip\}[\s\S]*?\{num\(r\.gross\)\}/);
  assert.match(payrollPageSrc, /guardDecimalKeyDown/);
  assert.match(payrollPageSrc, /sanitizePayrollNumericInput/);
  assert.match(payrollPageSrc, /clearStaleBaseOverride/);
  assert.match(payrollPageSrc, /attemptedBaseClearRef/);
  assert.match(payrollPageSrc, /totCount\(/);
  assert.doesNotMatch(payrollPageSrc, /Math\.round\(n\)\.toLocaleString\('en-IN'\)/);
  assert.doesNotMatch(payrollPageSrc, /Calculation steps/);
  assert.match(payrollPageSrc, /className="pay-ro is-rate"/);
  assert.match(payrollPageSrc, /className="pay-ro is-divisor"/);
  assert.match(payrollPageSrc, /className="pay-ro is-amt"/);
  assert.match(payrollPageSrc, /Manual base override is active/);
  assert.match(payrollPageSrc, /\{!embedded && \(\s*<header className="pay-head">/);
  const hydrationSrc = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'services', 'payrollHydrationService.ts'), 'utf8');
  assert.match(hydrationSrc, /hasNonMonthlyPaidDays/);
  assert.match(hydrationSrc, /hasWeeklyDivisorMismatch/);
  assert.match(hydrationSrc, /hasMonthlyDivisorMismatch/);
  assert.match(hydrationSrc, /hasDailyRateMismatch/);

  const staffPageSrc = fs.readFileSync(path.join(root, 'src', 'features', 'staff-management', 'StaffManagementPage.tsx'), 'utf8');
  assert.match(staffPageSrc, /pay_periods:\s*<PayrollPage key="payroll-embedded" embedded="periods" \/>/);
  assert.match(staffPageSrc, /pay_salary:\s*<PayrollPage key="payroll-embedded" embedded="structure" \/>/);
});

test('Recalculates Jeeva G, Pavan M, MS Dhoni, and exact Present (55.5) and Paid absence (3.5) sheet totals', () => {
  const noStat = { ...baseProfile, pfApplicable: 'No' as const, esiApplicable: 'No' as const };
  const emps: PayrollEmployee[] = [
    { id: 'e1', code: 'E1', name: 'Jeeva G', branch: 'velachery', model: 'monthly', rate: 100000, otRate: 0, allowance: 0, statutory: false, notes: '', profile: noStat },
    { id: 'e2', code: 'E2', name: 'Pavan M', branch: 'Ranipet', model: 'weekly', rate: 15000, otRate: 0, allowance: 0, statutory: false, notes: '', profile: { ...noStat, weekWorkingDaysDivisor: 6 } },
    { id: 'e3', code: 'E3', name: 'MS dhoni', branch: 'Main Branch', model: 'daily', rate: 5000, otRate: 0, allowance: 0, statutory: false, notes: '', profile: noStat },
    { id: 'e4', code: 'E4', name: 'Vijay', branch: 'Ranipet', model: 'monthly', rate: 70000, otRate: 0, allowance: 0, statutory: false, notes: '', profile: noStat },
    { id: 'e5', code: 'E5', name: 'Test Light', branch: 'Ranipet', model: 'monthly', rate: 40000, otRate: 0, allowance: 0, statutory: false, notes: '', profile: noStat },
    { id: 'e6', code: 'E6', name: 'test', branch: 'Ranipet', model: 'monthly', rate: 43252, otRate: 0, allowance: 0, statutory: false, notes: '', profile: noStat },
  ];
  const sheetDb = {
    branches: ['velachery', 'Ranipet', 'Main Branch'],
    employees: emps,
    periods: [period],
    activeId: 'p1',
    work: {
      'p1:e1': { present: 20.5, absent: 6.5, paid: 1, hours: 0, units: 0, src: { present: 20.5, absent: 6.5, paid: 1, hours: 0, units: 0 } },
      'p1:e2': { present: 6, absent: 0, paid: 0, hours: 0, units: 0, src: { present: 6, absent: 0, paid: 0, hours: 0, units: 0 } },
      'p1:e3': { present: 25, absent: 0, paid: 0, hours: 0, units: 0, src: { present: 25, absent: 0, paid: 0, hours: 0, units: 0 } },
      'p1:e4': { present: 2, absent: 0, paid: 1, hours: 0, units: 0, src: { present: 2, absent: 0, paid: 1, hours: 0, units: 0 } },
      'p1:e5': { present: 1.5, absent: 0, paid: 0.5, hours: 0, units: 0, src: { present: 1.5, absent: 0, paid: 0.5, hours: 0, units: 0 } },
      'p1:e6': { present: 0.5, absent: 1.5, paid: 1, hours: 0, units: 0, src: { present: 0.5, absent: 1.5, paid: 1, hours: 0, units: 0 } },
    },
    adj: {},
    payments: [],
    rules: baseRules,
    logs: [],
  };
  const rows = emps.map(e => calcRow(sheetDb, period, e));
  assert.equal(rows[0]?.base, 82692.31);
  assert.equal(rows[1]?.base, 15000);
  assert.equal(rows[2]?.base, 125000);
  assert.equal(rows[3]?.base, 8076.92);
  assert.equal(rows[4]?.base, 3076.92);
  assert.equal(rows[5]?.base, 2495.31);

  const presentTotal = Math.round(rows.reduce((s, r) => s + r.work.present, 0) * 100) / 100;
  const paidTotal = Math.round(rows.reduce((s, r) => s + (r.model === 'monthly' ? r.work.paid : 0), 0) * 100) / 100;
  const baseTotal = Math.round(rows.reduce((s, r) => s + r.base, 0) * 100) / 100;
  assert.equal(presentTotal, 55.5);
  assert.equal(paidTotal, 3.5);
  assert.equal(baseTotal, 236341.46);
});

test('Weekly 15000/week with 6 days divisor and 6 present days calculates 15000 (not 90000)', () => {
  const jeva: PayrollEmployee = {
    id: 'e-jeva',
    code: 'EMP-JEVA',
    name: 'jeva',
    branch: 'Main',
    model: 'weekly',
    rate: 15000,
    otRate: 0,
    allowance: 0,
    statutory: false,
    notes: '',
    profile: { ...baseProfile, weekWorkingDaysDivisor: 6, pfApplicable: 'No', esiApplicable: 'No' },
  };
  const row = calcRow(
    {
      branches: ['Main'],
      employees: [jeva],
      periods: [period],
      activeId: 'p1',
      work: { 'p1:e-jeva': { present: 6, absent: 0, paid: 0, hours: 0, units: 0, src: { present: 6, absent: 0, paid: 0, hours: 0, units: 0 } } },
      adj: {},
      payments: [],
      rules: baseRules,
      logs: [],
    },
    period,
    jeva,
  );
  assert.equal(row.base, 15000);
  assert.equal(row.gross, 15000);
  assert.equal(row.statutory, 0);
  assert.equal(row.net, 15000);
});

test('Paid absence applies only to Monthly model; Daily, Weekly, and other models exclude paid absence and show calculation steps', () => {
  const mkDb = (
    model: 'monthly' | 'weekly' | 'daily' | 'hourly' | 'delivery' | 'garment' | 'contract',
    rate: number,
    work: { present: number; absent: number; paid: number; hours: number; units: number },
  ) => {
    const emp: PayrollEmployee = { id: 'e1', code: 'E1', name: 'Emp', branch: 'Main', model, rate, otRate: 0, allowance: 0, statutory: false, notes: '' };
    const db = {
      branches: ['Main'],
      employees: [emp],
      periods: [period],
      activeId: 'p1',
      work: { 'p1:e1': { ...work, src: work } },
      adj: {},
      payments: [],
      rules: baseRules,
      logs: [],
    };
    return { emp, row: calcRow(db, period, emp) };
  };

  // Monthly uses Present + Paid abs. capped at monthDays (26)
  const vijay = mkDb('monthly', 70000, { present: 2, absent: 0, paid: 1, hours: 0, units: 0 });
  assert.equal(vijay.row.work.paid, 1);
  assert.equal(vijay.row.base, 8076.92);

  const testLight = mkDb('monthly', 40000, { present: 1.5, absent: 0, paid: 0.5, hours: 0, units: 0 });
  assert.equal(testLight.row.base, 3076.92);

  const cappedMonthly = mkDb('monthly', 26000, { present: 25, absent: 0, paid: 3, hours: 0, units: 0 });
  assert.equal(cappedMonthly.row.base, 26000);

  // Daily ignores Paid abs. (MS dhoni: 5000 * 25 = 125000, not 130000)
  const msDhoni = mkDb('daily', 5000, { present: 25, absent: 0, paid: 1, hours: 0, units: 0 });
  assert.equal(msDhoni.row.work.paid, 0);
  assert.equal(msDhoni.row.base, 125000);

  // Weekly ignores Paid abs. and supports full-month day counts (> weekDays)
  const pavan = mkDb('weekly', 15000, { present: 22.5, absent: 3.5, paid: 1, hours: 0, units: 0 });
  assert.equal(pavan.row.work.paid, 0);
  assert.equal(pavan.row.base, 56250);

  // Hourly, Garment, Delivery, Contract ignore Paid abs.
  assert.equal(mkDb('hourly', 100, { present: 2, absent: 0, paid: 1, hours: 0, units: 0 }).row.base, 1600);
  assert.equal(mkDb('hourly', 100, { present: 2, absent: 0, paid: 1, hours: 10, units: 0 }).row.work.paid, 0);
  assert.equal(mkDb('garment', 12, { present: 0, absent: 0, paid: 1, hours: 0, units: 100 }).row.base, 1200);
  assert.equal(mkDb('delivery', 25, { present: 0, absent: 0, paid: 1, hours: 0, units: 40 }).row.base, 1000);
  assert.equal(mkDb('contract', 14000, { present: 0, absent: 0, paid: 1, hours: 0, units: 0 }).row.base, 14000);

  // autoComputeAbsent uses paid only for monthly, ignores paid for weekly, leaves daily independent
  assert.equal(autoComputeAbsent('monthly', 23, 1, baseRules, 0), 2);
  assert.equal(autoComputeAbsent('weekly', 5, 1, baseRules, 0, 6), 1);
  assert.equal(autoComputeAbsent('daily', 25, 1, baseRules, 0), 0);

  // syncWorkFromAttendance sets paid = 0 for non-monthly employees
  const att = seedAttendance();
  att.records = [
    { id: 'r1', empId: 'e4', date: '2026-12-01', in: '10:00', out: '19:00', breakMin: 60, source: 'Manual' },
  ];
  att.leaves = [
    { id: 'lv1', empId: 'e4', typeId: 'l1', from: '2026-12-02', to: '2026-12-02', reason: 'Leave', status: 'Approved' },
  ];
  const dailyEmp = {
    id: 'p4',
    code: 'EMP-004',
    name: 'Meena S',
    branch: 'City Centre',
    model: 'daily' as const,
    rate: 1000,
    otRate: 0,
    allowance: 0,
    statutory: false,
    notes: '',
  };
  const synced = syncWorkFromAttendance(
    {
      branches: ['City Centre'],
      employees: [dailyEmp],
      periods: [{ id: 'pc', start: '2026-12-01', end: '2026-12-10', status: 'Open' as const }],
      activeId: 'pc',
      work: {},
      adj: {},
      payments: [],
      rules: baseRules,
      logs: [],
    },
    { id: 'pc', start: '2026-12-01', end: '2026-12-10', status: 'Open' as const },
    att,
  );
  assert.equal(synced.work['pc:p4']?.present, 1);
  assert.equal(synced.work['pc:p4']?.paid, 0);

  // Calculation step descriptions cover all 7 models
  assert.match(formatBaseCalculationStep(vijay.row, baseRules, vijay.emp), /Monthly:.*2 present \+ 1 paid abs.*8,076\.92/);
  assert.match(formatBaseCalculationStep(msDhoni.row, baseRules, msDhoni.emp), /Daily:.*5,000\/day × 25 present = .*1,25,000/);
  assert.match(formatBaseCalculationStep(pavan.row, baseRules, pavan.emp), /Weekly:.*15,000 ÷ 6.*22\.5 present = .*56,250/);
  assert.match(formatBaseCalculationStep(mkDb('hourly', 100, { present: 2, absent: 0, paid: 0, hours: 10, units: 0 }).row, baseRules), /Hourly:.*100\/hr × \(10 hrs\) = .*1,000/);
  assert.match(formatBaseCalculationStep(mkDb('garment', 12, { present: 0, absent: 0, paid: 0, hours: 0, units: 100 }).row, baseRules), /Garment-based:.*12\/garment × 100 pcs = .*1,200/);
  assert.match(formatBaseCalculationStep(mkDb('delivery', 25, { present: 0, absent: 0, paid: 0, hours: 0, units: 40 }).row, baseRules), /Delivery-based:.*25\/delivery × 40 del = .*1,000/);
  assert.match(formatBaseCalculationStep(mkDb('contract', 14000, { present: 0, absent: 0, paid: 0, hours: 0, units: 0 }).row, baseRules), /Contract: Fixed .*14,000/);
});
