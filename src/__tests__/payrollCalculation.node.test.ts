/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const {
  autoComputeAbsent,
  calcRow,
  getDivisorMeta,
  getStatutoryPct,
  hasAttendanceForPeriod,
  syncWorkFromAttendance,
} = await import('../features/payroll/payrollCalc.ts');
const { seed: seedAttendance } = await import('../features/attendance/attendanceEngine.ts');
const {
  createEmptyPayrollState,
  extractPayrollError,
  mapMonthlyRegisterRow,
  mapPayslipToRow,
} = await import('../services/payrollHydrationService.ts');

const root = process.cwd();

const baseRules = {
  monthDays: 26,
  weekDays: 6,
  hoursPerDay: 8,
  otMultiplier: 1.5,
  pfPct: 12,
  esiPct: 0.75,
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

  const weekly = {
    id: 'e1', code: 'E2', name: 'Weekly', branch: 'Main', model: 'weekly' as const,
    rate: 2000, otRate: 0, allowance: 0, statutory: false, notes: '',
    profile: { weekWorkingDaysDivisor: 6, otMultiplier: 2, pfPercent: 10, esiPercent: 1, pfApplicable: 'Yes' as const, esiApplicable: 'Yes' as const },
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
    const emp = { id: 'e1', code: 'E1', name: 'Emp', branch: 'Main', model, rate, otRate: 0, allowance: 0, statutory: false, notes: '' };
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
  const payrollPageSrc = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'PayrollPage.tsx'), 'utf8');
  const financeTabsSrc = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'PayrollFinanceTabs.tsx'), 'utf8');
  const masterSrc = fs.readFileSync(path.join(root, 'src', 'services', 'hrMasterDataService.ts'), 'utf8');
  const payrollCss = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'payroll.css'), 'utf8');
  const financeCss = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'payrollFinance.css'), 'utf8');

  // hrMasterDataService fallback divisor 26
  assert.match(masterSrc, /divisor:\s*comp\?\.workingDaysDivisor\s*\?\?\s*26/);

  // PayrollPage Escape key guard + NaN-safe Pay Rules + extraOther adjustment
  assert.match(payrollPageSrc, /skipCommitRef\.current\s*=\s*true/);
  assert.match(payrollPageSrc, /Number\(r\.monthDays\)\s*\|\|\s*26/);
  assert.match(payrollPageSrc, /r2\(n\s*-\s*d\.extraOther\)/);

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
});
