/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const {
  formatActivityTimestamp,
  formatWeeklyOffSetting,
  mapRecordDtoToRecord,
  mapSettingDtoToSettings,
  mapShiftDtoToAttendanceShift,
  normalizeActivityCategory,
  normalizeIsoDate,
  parseWeeklyOffSetting,
  resolveEmployeeNamesInText,
} = await import('../features/staff-management/services/attendanceApiService.ts');

const {
  createEmptyPayrollState,
  extractPayrollError,
  mapMonthlyRegisterRow,
  mapPayslipToRow,
} = await import('../features/staff-management/services/payrollHydrationService.ts');

const root = process.cwd();

test('attendanceApiService maps backend Shift, Record, Settings, and WeeklyOff DTOs cleanly', () => {
  const shift = mapShiftDtoToAttendanceShift({
    id: 'sh-1',
    name: 'Morning',
    startTime: '09:00:00',
    endTime: '18:00:00',
    breakMinutes: 60,
  });
  assert.equal(shift.id, 'sh-1');
  assert.equal(shift.start, '09:00');
  assert.equal(shift.end, '18:00');
  assert.equal(shift.breakMin, 60);

  const rec = mapRecordDtoToRecord({
    id: 'rec-1',
    employeeId: 'emp-uuid-1',
    workDate: '2026-12-18',
    status: 'Half-day',
    halfDayPart: 'First-half',
    checkIn: '09:05:00',
    checkOut: '13:30:00',
    breakMin: 0,
    source: 'Manual',
  });
  assert.equal(rec.empId, 'emp-uuid-1');
  assert.equal(rec.statusOverride, 'Half-day');
  assert.equal(rec.halfDayPart, 'First-half');
  assert.equal(rec.in, '09:05');
  assert.equal(rec.out, '13:30');

  assert.deepEqual(parseWeeklyOffSetting('Sun, Sat'), [0, 6]);
  assert.equal(formatWeeklyOffSetting([6, 0]), 'Sun,Sat');

  const settings = mapSettingDtoToSettings({
    workHours: 8,
    graceMin: 15,
    fullDayHours: 8,
    halfDayHours: 4,
    otMultiplier: 1.5,
    minOtMin: 15,
    weeklyOff: 'Sun',
    defaultExport: 'csv',
    printHeader: 'Washdoor Register',
  });
  assert.deepEqual(settings.weeklyOff, [0]);
  assert.equal(settings.graceMin, 15);
  assert.equal(settings.otRate, 1.5);

  assert.equal(normalizeActivityCategory('MANUAL_ENTRY'), 'Manual Entry');
  assert.equal(normalizeActivityCategory('CORRECTION'), 'Correction');
  assert.equal(normalizeActivityCategory('BULK_MARK'), 'Attendance Change');
  assert.equal(normalizeActivityCategory('LEAVE_DECISION'), 'Leave');
  assert.equal(normalizeActivityCategory('OVERTIME_DECISION'), 'Overtime');
  assert.equal(formatActivityTimestamp('2026-12-18T10:15:30Z'), '18-12-2026 15:45 IST');
  assert.equal(formatActivityTimestamp(null), '-');
  assert.equal(normalizeIsoDate('2026-12-17T00:00:00Z'), '2026-12-17');
  assert.equal(normalizeIsoDate([2026, 12, 11]), '2026-12-11');

  const uuidMap = new Map([['ac6ca0cb-3907-4a04-857c-6e519072a222', 'Venkatesa Ram S']]);
  assert.equal(
    resolveEmployeeNamesInText('Updated attendance for ac6ca0cb-3907-4a04-857c-6e519072a222 on 2026-12-15', uuidMap),
    'Updated attendance for Venkatesa Ram S on 2026-12-15',
  );

  const lateRec = mapRecordDtoToRecord({
    id: 'rec-late',
    employeeId: 'emp-uuid-2',
    workDate: '2026-12-17',
    status: 'Late',
    source: 'Manual',
  });
  assert.equal(lateRec.statusOverride, 'Late');
});

test('payrollHydrationService maps backend Payslip, MonthlyRegister, and 409 Conflict errors accurately', () => {
  const empty = createEmptyPayrollState();
  assert.equal(empty.db.employees.length, 0);
  assert.equal(empty.db.periods.length, 0);

  const conflictMsg = extractPayrollError({ status: 409 }, 'Fallback');
  assert.match(conflictMsg, /Conflict/i);

  const row = mapPayslipToRow(
    {
      id: 'ps-1',
      payPeriodId: 'per-1',
      employeeId: 'emp-1',
      employeeCode: 'EMP-001',
      employeeName: 'Arun Kumar',
      branchName: 'Main Branch',
      departmentName: 'Counter',
      model: 'MONTHLY',
      rate: 15000,
      presentDays: 25,
      absentDays: 1,
      paidDays: 0,
      hours: 200,
      units: 0,
      otHours: 4,
      basePay: 14423.08,
      otPay: 720,
      allowance: 1000,
      bonus: 0,
      grossPay: 16143.08,
      pfDeduction: 1730.77,
      esiDeduction: 108.17,
      statutoryTotal: 1838.94,
      advance: 0,
      otherDeduction: 0,
      totalDeduction: 1838.94,
      netPay: 14304.14,
      status: 'OPEN',
    },
    {
      payslipId: 'ps-1',
      employeeId: 'emp-1',
      employeeCode: 'EMP-001',
      employeeName: 'Arun Kumar',
      netPay: 14304.14,
      paidAmount: 5000,
      outstandingAmount: 9304.14,
      paymentStatus: 'PARTIAL',
    },
  );
  assert.equal(row.payslipId, 'ps-1');
  assert.equal(row.net, 14304.14);
  assert.equal(row.paid, 5000);
  assert.equal(row.outstanding, 9304.14);
  assert.equal(row.pfDeduction, 1730.77);
  assert.equal(row.esiDeduction, 108.17);

  const regRow = mapMonthlyRegisterRow({
    payPeriodId: 'per-1',
    periodStartDate: '2026-12-01',
    periodEndDate: '2026-12-31',
    periodStatus: 'FINALIZED',
    employeeId: 'emp-1',
    employeeCode: 'EMP-001',
    employeeName: 'Arun Kumar',
    branchName: 'Main Branch',
    departmentName: 'Counter',
    model: 'MONTHLY',
    paidDays: 25,
    hours: 200,
    units: 0,
    otHours: 4,
    basePay: 14423.08,
    otPay: 720,
    allowance: 1000,
    bonus: 0,
    grossPay: 16143.08,
    pfDeduction: 1730.77,
    esiDeduction: 108.17,
    advance: 0,
    otherDeduction: 0,
    totalDeduction: 1838.94,
    netPay: 14304.14,
    paidAmount: 14304.14,
    outstandingAmount: 0,
  });
  assert.equal(regRow.model, 'monthly');
  assert.equal(regRow.statutory, 1838.94);
  assert.equal(regRow.outstanding, 0);
});

test('Attendance and Payroll integration excludes duplicate master APIs and localStorage/Supabase fallbacks', () => {
  const checkedFiles = [
    'src/features/staff-management/services/attendanceApiService.ts',
    'src/features/staff-management/services/payrollApiService.ts',
    'src/features/staff-management/services/payrollHydrationService.ts',
    'src/features/staff-management/services/hrMasterDataService.ts',
    'src/features/staff-management/attendance/AttendancePage.tsx',
    'src/features/staff-management/attendance/AttendanceOpsViews.tsx',
    'src/features/staff-management/attendance/AttendanceDailyRegister.tsx',
    'src/features/staff-management/attendance/AttendanceAdminViews.tsx',
    'src/features/staff-management/payroll/PayrollPage.tsx',
  ];

  for (const rel of checkedFiles) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.doesNotMatch(src, /\/payroll\/employees/, `${rel} must not call /payroll/employees`);
    assert.doesNotMatch(src, /\/payroll\/branches/, `${rel} must not call /payroll/branches`);
    assert.doesNotMatch(src, /\/payroll\/departments/, `${rel} must not call /payroll/departments`);
    assert.doesNotMatch(src, /hrAttendancePayrollService/, `${rel} must not import Supabase attendance/payroll sync`);
  }

  const adminSrc = fs.readFileSync(path.join(root, 'src/features/staff-management/attendance/AttendanceAdminViews.tsx'), 'utf8');
  assert.doesNotMatch(adminSrc, /title="Add branch"/, 'Attendance must not allow duplicate branch creation');
  assert.doesNotMatch(adminSrc, /Transfer Employee/, 'Attendance must not duplicate branch transfer workflow');
  assert.doesNotMatch(adminSrc, /Reset sample data/, 'Attendance settings must not reset live data to sample seed');

  const payrollSrc = fs.readFileSync(path.join(root, 'src/features/staff-management/payroll/PayrollPage.tsx'), 'utf8');
  assert.doesNotMatch(payrollSrc, /readStaffLite/, 'Payroll must read employees from Staff Management API');
  assert.doesNotMatch(payrollSrc, /function seed\(/, 'Payroll runtime must not embed demo seed fallback');
  const payrollHydrationSrc = fs.readFileSync(path.join(root, 'src/features/staff-management/services/payrollHydrationService.ts'), 'utf8');
  assert.match(payrollSrc, /getCachedPayrollState/, 'PayrollPage should read cached hydrated state across tab switches');
  assert.match(payrollHydrationSrc, /cachedPayrollState/, 'payrollHydrationService should cache hydrated state');
  assert.match(payrollHydrationSrc, /inFlightPayrollLoads/, 'payrollHydrationService should coalesce concurrent fetches');
});
