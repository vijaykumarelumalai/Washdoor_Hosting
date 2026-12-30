/// <reference types="node" />

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const {
  computeVisibleIndices,
  dayStatus,
  dedupeOtRequests,
  formatDateDDMMYYYY,
  formatMatrixDateHeader,
  formatMinutesToHHMM,
  getMatrixCellStatus,
  monthRange,
  parseOtHours,
  range,
  removeOvertimeRequest,
  resolveEmployeeDateOvertime,
  resolveRegisterRowStatus,
  sortRegisterEntries,
  seed,
  summary,
  upsertOvertimeRequest,
  calc,
  computeHoverCardPosition,
  performanceFor,
  requiredShiftMinutes,
  dayClosureKey,
  isDayClosed,
  getDayClosure,
  shiftOf,
  validateAttendanceMarkDate,
} = await import('../features/staff-management/attendance/attendanceEngine.ts');

test('formatDateDDMMYYYY converts ISO YYYY-MM-DD to DD-MM-YYYY', () => {
  assert.equal(formatDateDDMMYYYY('2026-12-08'), '08-12-2026');
  assert.equal(formatDateDDMMYYYY('2026-01-03'), '03-01-2026');
});

test('getMatrixCellStatus maps Present (X), Absent (A), Half-day (/), and No Entry (-) only for explicit records', () => {
  const db = seed();
  const emp = db.employees[0];
  const other = db.employees[1];
  const today = '2026-12-08';

  const withRecDb = {
    ...db,
    records: [
      { id: 'r1', empId: emp.id, date: '2026-12-01', in: '09:00', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const },
      { id: 'r2', empId: emp.id, date: '2026-12-02', in: '', out: '', breakMin: 0, source: 'Manual' as const, statusOverride: 'Absent' as const },
      { id: 'r3', empId: emp.id, date: '2026-12-03', in: '09:00', out: '13:30', breakMin: 0, source: 'Manual' as const, statusOverride: 'Half-day' as const, halfDayPart: 'First-half' as const },
    ],
  };

  const p = getMatrixCellStatus(withRecDb, emp, '2026-12-01', today);
  const a = getMatrixCellStatus(withRecDb, emp, '2026-12-02', today);
  const h = getMatrixCellStatus(withRecDb, emp, '2026-12-03', today);
  const emptyFuture = getMatrixCellStatus(withRecDb, emp, '2026-12-25', today);
  const emptyUnrecordedPast = getMatrixCellStatus(withRecDb, emp, '2026-11-15', today);
  // Another employee has no record for a date where emp DOES have a record: must remain No Entry (never auto-Absent).
  const otherSameDateAsPresent = getMatrixCellStatus(withRecDb, other, '2026-12-01', today);
  const otherSameDateAsAbsent = getMatrixCellStatus(withRecDb, other, '2026-12-02', today);
  const otherPastUnmarked = getMatrixCellStatus(withRecDb, other, '2026-05-10', '2026-12-08');

  assert.equal(p.symbol, 'X');
  assert.equal(p.status, 'Present');
  assert.equal(a.symbol, 'A');
  assert.equal(a.status, 'Absent');
  assert.equal(h.symbol, '/');
  assert.equal(h.status, 'Half-day');
  assert.equal(emptyFuture.symbol, '—');
  assert.equal(emptyFuture.status, 'No Entry');
  assert.equal(emptyUnrecordedPast.symbol, '—');
  assert.equal(emptyUnrecordedPast.status, 'No Entry');
  assert.equal(otherSameDateAsPresent.symbol, '—');
  assert.equal(otherSameDateAsPresent.status, 'No Entry');
  assert.equal(otherSameDateAsAbsent.symbol, '—');
  assert.equal(otherSameDateAsAbsent.status, 'No Entry');
  assert.equal(otherPastUnmarked.symbol, '—');
  assert.equal(otherPastUnmarked.status, 'No Entry');
});

test('monthRange and range generate full month date columns dynamically', () => {
  const [from, to] = monthRange('2026-02-15');
  assert.equal(from, '2026-02-01');
  assert.equal(to, '2026-02-28');
  assert.equal(range(from, to).length, 28);
});


test('computeVisibleIndices excludes dynamic date columns from column filter while keeping them visible', () => {
  const meta = ['Employee ID', 'Employee Name', 'Branch', 'Department', 'Shift', 'Attendance Status', 'Working Hours'];
  const dates = ['01-12-2026', '02-12-2026'];
  const head = ['', ...meta, ...dates];

  const manageable = head.filter(h => h.trim() !== '' && !dates.includes(h));
  assert.deepEqual(manageable, meta);
  assert.equal(manageable.length, 7);

  const visibleOnlyRequired = computeVisibleIndices(head, ['Employee ID', 'Employee Name'], dates);
  assert.deepEqual(
    visibleOnlyRequired.map(i => head[i]),
    ['', 'Employee ID', 'Employee Name', '01-12-2026', '02-12-2026']
  );
});


test('parseOtHours and formatMinutesToHHMM validate HH:mm and minimum OT rules', () => {
  assert.equal(formatMinutesToHHMM(0), '00:00');
  assert.equal(formatMinutesToHHMM(90), '01:30');
  assert.deepEqual(parseOtHours('00:00', 15), { valid: true, minutes: 0 });
  assert.deepEqual(parseOtHours('01:45', 15), { valid: true, minutes: 105 });
  assert.equal(parseOtHours('00:10', 15).valid, false);
  assert.equal(parseOtHours('01:75', 15).valid, false);
  assert.equal(parseOtHours('25:00', 15).valid, false);
  assert.equal(parseOtHours('-01:00', 15).valid, false);
});

test('upsertOvertimeRequest updates existing employee+date request without duplicates and avoids double-counting', () => {
  const base = seed();
  const emp = base.employees[0];
  const date = '2026-12-08';

  const cleanBase = {
    ...base,
    records: [
      { id: 'rec-1', empId: emp.id, date, in: '09:00', out: '19:00', breakMin: 60, source: 'Manual' as const },
    ],
    otRequests: [],
    otStatus: { 'rec-1': 'Approved' as const },
  };

  const created = upsertOvertimeRequest(cleanBase, { empId: emp.id, date, minutes: 90, reason: 'Batch finish' });
  assert.equal(created.otRequests.length, 1);
  assert.equal(created.otRequests[0].minutes, 90);
  assert.equal(created.otRequests[0].status, 'Pending');

  const updated = upsertOvertimeRequest(created, { empId: emp.id, date, minutes: 120, reason: 'Night wash' });
  assert.equal(updated.otRequests.length, 1);
  assert.equal(updated.otRequests[0].minutes, 120);
  assert.equal(updated.otRequests[0].reason, 'Night wash');
  assert.equal(dedupeOtRequests(updated.otRequests).length, 1);

  const approvedDb = {
    ...updated,
    otRequests: updated.otRequests.map(r => ({ ...r, status: 'Approved' as const })),
  };
  const empSum = summary(approvedDb, emp, date, date);
  assert.equal(empSum.ot, 120);
  assert.equal(empSum.otApproved, 120);
});

test('resolveEmployeeDateOvertime synchronizes manual & shift OT and preserves unchanged approvals', () => {
  const base = seed();
  const emp = base.employees[0];
  const date = '2026-12-08';

  const shiftOnlyDb = {
    ...base,
    records: [
      { id: 'rec-ot-1', empId: emp.id, date, in: '09:00', out: '19:00', breakMin: 60, source: 'Manual' as const },
    ],
    otRequests: [],
    otStatus: {},
    otReasons: {},
  };

  const autoOt = resolveEmployeeDateOvertime(shiftOnlyDb, emp, date);
  assert.ok(autoOt);
  assert.equal(autoOt.kind, 'rec');
  assert.equal(autoOt.minutes, 60);
  assert.equal(autoOt.status, 'Pending');
  assert.ok(autoOt.amount > 0);

  const reqCreated = upsertOvertimeRequest(shiftOnlyDb, { empId: emp.id, date, minutes: 90, reason: 'Urgent order' });
  const reqApproved = {
    ...reqCreated,
    otRequests: reqCreated.otRequests.map(r => ({ ...r, status: 'Approved' as const, decisionReason: 'Approved by manager' })),
  };
  const sameReSaved = upsertOvertimeRequest(reqApproved, { empId: emp.id, date, minutes: 90, reason: 'Urgent order' });
  const resolved = resolveEmployeeDateOvertime(sameReSaved, emp, date);
  assert.ok(resolved);
  assert.equal(resolved.kind, 'req');
  assert.equal(resolved.minutes, 90);
  assert.equal(resolved.status, 'Approved');
  assert.equal(resolved.decisionNote, 'Approved by manager');

  const explicitRejected = upsertOvertimeRequest(sameReSaved, {
    empId: emp.id,
    date,
    minutes: 90,
    reason: 'Urgent order',
    status: 'Rejected',
  });
  const rejectedResolved = resolveEmployeeDateOvertime(explicitRejected, emp, date);
  assert.ok(rejectedResolved);
  assert.equal(rejectedResolved.status, 'Rejected');

  const cleared = removeOvertimeRequest(explicitRejected, emp.id, date);
  const backToAuto = resolveEmployeeDateOvertime(cleared, emp, date);
  assert.ok(backToAuto);
  assert.equal(backToAuto.kind, 'rec');
});

test('resolveRegisterRowStatus distinguishes Present, Late, Absent, Half-day, and Unmarked without treating unmarked as Absent', () => {
  const base = seed();
  const emp = base.employees[0];
  const date = '2026-12-09';

  const unmarkedDb = { ...base, records: [], leaves: [], holidays: [] };
  assert.equal(resolveRegisterRowStatus(dayStatus(unmarkedDb, emp, date)), 'Unmarked');

  const presentDb = {
    ...unmarkedDb,
    records: [{ id: 'p1', empId: emp.id, date, in: '09:00', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const }],
  };
  assert.equal(resolveRegisterRowStatus(dayStatus(presentDb, emp, date)), 'Present');

  const lateDb = {
    ...unmarkedDb,
    records: [{ id: 'l1', empId: emp.id, date, in: '09:45', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const }],
  };
  assert.equal(resolveRegisterRowStatus(dayStatus(lateDb, emp, date)), 'Late');

  const absentDb = {
    ...unmarkedDb,
    records: [{ id: 'a1', empId: emp.id, date, in: '', out: '', breakMin: 0, source: 'Manual' as const, statusOverride: 'Absent' as const }],
  };
  assert.equal(resolveRegisterRowStatus(dayStatus(absentDb, emp, date)), 'Absent');

  const halfDb = {
    ...unmarkedDb,
    records: [{ id: 'h1', empId: emp.id, date, in: '09:00', out: '13:00', breakMin: 0, source: 'Manual' as const, statusOverride: 'Half-day' as const, halfDayPart: 'First-half' as const }],
  };
  assert.equal(resolveRegisterRowStatus(dayStatus(halfDb, emp, date)), 'Half-day');
});

test('quick-mark Late stays Late (not Half-day) when late arrival reduces worked hours into half-day range', () => {
  const base = seed();
  const emp = base.employees[0];
  const date = '2026-12-10';
  // fullDayHours=8 makes a late arrival (09:25) yield 455 worked mins (< 480 full-day but >= 240 half-day).
  // An explicit Present override (used by Quick Mark Late/Present) must NOT be downgraded to Half-day.
  const db = {
    ...base,
    settings: { ...base.settings, fullDayHours: 8, halfDayHours: 4, graceMin: 10, workHours: 8 },
    records: [
      { id: 'late-1', empId: emp.id, date, in: '09:25', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const },
    ],
    leaves: [],
    holidays: [],
  };
  const st = dayStatus(db, emp, date);
  assert.equal(st.label, 'Late');
  assert.equal(resolveRegisterRowStatus(st), 'Late');

  // Same scenario but on-time should remain Present.
  const presentDb = {
    ...db,
    records: [{ ...db.records[0], id: 'p-1', in: '09:00' }],
  };
  const pst = dayStatus(presentDb, emp, date);
  assert.equal(pst.label, 'Present');
  assert.equal(resolveRegisterRowStatus(pst), 'Present');
});


test('performanceFor applies shift-based thresholds (below/complete/overtime) and handles no punch', () => {
  const req = 8 * 60;
  assert.equal(performanceFor(0, req, false).status, 'none');
  const below = performanceFor(7 * 60 + 30, req, true);
  assert.equal(below.status, 'below');
  assert.equal(below.shortMin, 30);
  const complete = performanceFor(8 * 60, req, true);
  assert.equal(complete.status, 'complete');
  assert.equal(complete.extraMin, 0);
  const ot = performanceFor(8 * 60 + 30, req, true);
  assert.equal(ot.status, 'overtime');
  assert.equal(ot.extraMin, 30);
  const otLong = performanceFor(9 * 60, req, true);
  assert.equal(otLong.status, 'overtime');
  assert.equal(otLong.extraMin, 60);
});

test('requiredShiftMinutes uses shift span minus break (falls back to workHours)', () => {
  const db = seed();
  const emp = db.employees[0];
  const sh = shiftOf(db, emp);
  const expected = (((Number(sh.end.split(':')[0]) * 60 + Number(sh.end.split(':')[1])) - (Number(sh.start.split(':')[0]) * 60 + Number(sh.start.split(':')[1]))) - (sh.breakMin || 0));
  assert.equal(requiredShiftMinutes(db, emp), expected);
  const noShiftEmp = { ...emp, shiftId: 'missing' };
  const db2 = { ...db, shifts: [] , settings: { ...db.settings, workHours: 8 } };
  assert.equal(requiredShiftMinutes(db2, noShiftEmp), 480);
});

test('inline edit recalculation: calc() derives worked hours and OT from actual check-in/out', () => {
  const db = seed();
  const emp = db.employees[0];
  const sh = shiftOf(db, emp);
  // 09:00-17:30 with 60 break = 7h30m worked
  const r1 = { id:'x', empId: emp.id, date:'2026-12-10', in:'09:00', out:'17:30', breakMin:60, source:'Manual' as const, statusOverride:'Present' as const };
  const c1 = calc(r1, sh, db.settings);
  assert.equal(c1.worked, 450);
  assert.equal(c1.ot, 0);
  // edit checkout to 18:30 => 8h30m worked, 30m OT (raw 30 >= minOtMin default 15)
  const r2 = { ...r1, out:'18:30' };
  const c2 = calc(r2, sh, db.settings);
  assert.equal(c2.worked, 510);
  assert.equal(c2.ot, 30);
  // status reflects actual times
  const db1 = { ...db, records: [r1], leaves: [], holidays: [] };
  const db2 = { ...db, records: [r2], leaves: [], holidays: [] };
  assert.equal(resolveRegisterRowStatus(dayStatus(db1, emp, '2026-12-10')), 'Present');
  assert.equal(resolveRegisterRowStatus(dayStatus(db2, emp, '2026-12-10')), 'Present');
  const perf = performanceFor(c2.worked, requiredShiftMinutes(db, emp), true);
  assert.equal(perf.status, 'overtime');
  assert.equal(perf.extraMin, 30);
});

test('day closure keying/isDayClosed/getDayClosure supports branch scope and global close', () => {
  const date = '2026-12-10';
  assert.equal(dayClosureKey(date, 'b1'), '2026-12-10__b1');
  assert.equal(dayClosureKey(date, ''), '2026-12-10__all');
  const base = seed();
  const open = { ...base, dayClosures: {} };
  assert.equal(isDayClosed(open, date, 'b1'), false);
  assert.equal(getDayClosure(open, date, 'b1').closed, false);

  const closedBranch = { ...base, dayClosures: { [dayClosureKey(date,'b1')]: { closed: true, closedAt: 'now', closedBy: 'Admin', branchId: 'b1', date } } };
  assert.equal(isDayClosed(closedBranch, date, 'b1'), true);
  assert.equal(isDayClosed(closedBranch, date, 'b2'), false);
  assert.equal(getDayClosure(closedBranch, date, 'b1').closedBy, 'Admin');

  const closedAll = { ...base, dayClosures: { [dayClosureKey(date,'')]: { closed: true, closedAt: 't', closedBy: 'Owner', branchId: '', date } } };
  assert.equal(isDayClosed(closedAll, date, 'b1'), true);
  assert.equal(isDayClosed(closedAll, date, 'b2'), true);
  // reopen (closed false) should not lock
  const reopened = { ...base, dayClosures: { [dayClosureKey(date,'b1')]: { closed: false, closedAt: '', closedBy: 'Admin', branchId: 'b1', date } } };
  assert.equal(isDayClosed(reopened, date, 'b1'), false);
});

test('attendance.css enforces single non-repeating dropdown chevron in Light and Dark themes', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');

  assert.doesNotMatch(css, /\.att input,\s*\.att select\s*\{[^}]*\bbackground:\s*var\(--card\)/);
  assert.match(css, /\.att select\s*\{[^}]*appearance:\s*none\s*!important;/);
  assert.match(css, /\.att select\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
  assert.match(css, /:is\(\.dark,\s*\.dark-theme,\s*\[data-theme='dark'\],\s*\[data-mode='dark'\]\)\s*\.att select\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
  assert.match(css, /:is\(\.dark,\s*\.dark-theme,\s*\[data-theme='dark'\],\s*\[data-mode='dark'\]\)\s*\.att select:focus\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
  assert.match(css, /:is\(\.light-theme,\s*\[data-theme='light'\]\)\s*\.att select\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
});

test('formatMatrixDateHeader and monthRange handle 28, 29 (leap), 30, and 31-day months with exact weekdays', () => {
  const [feb26Start, feb26End] = monthRange('2026-02-10');
  assert.equal(range(feb26Start, feb26End).length, 28);

  const [feb24Start, feb24End] = monthRange('2024-02-10');
  assert.equal(range(feb24Start, feb24End).length, 29);
  assert.deepEqual(formatMatrixDateHeader('2024-02-29'), { day: '29', weekday: 'Thu' });

  const [feb28Start, feb28End] = monthRange('2028-02-10');
  assert.equal(range(feb28Start, feb28End).length, 29);

  const [apr26Start, apr26End] = monthRange('2026-04-10');
  assert.equal(range(apr26Start, apr26End).length, 30);

  const [dec26Start, dec26End] = monthRange('2026-12-10');
  const decDates = range(dec26Start, dec26End);
  assert.equal(decDates.length, 31);
  assert.deepEqual(formatMatrixDateHeader(decDates[0]), { day: '01', weekday: 'Tue' });
  assert.deepEqual(formatMatrixDateHeader(decDates[30]), { day: '31', weekday: 'Thu' });
});

test('attendance.css configures single-screen equal-width matrix columns and two-line date headers', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');

  assert.match(css, /\.att-matrix table\s*\{[^}]*table-layout:\s*fixed;/);
  assert.match(css, /\.att-matrix table\s*\{[^}]*width:\s*100%;/);
  assert.match(css, /\.att-matrix \.att-mdate-col\s*\{[^}]*min-width:\s*23px;/);
  assert.match(css, /\.att-mdate-hdr\s*\{[^}]*flex-direction:\s*column;/);
  assert.match(css, /\.att-matrix thead th\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;/);
  assert.match(css, /\.att-matrix\s*\{[^}]*--att-grid-border:/);
  assert.match(css, /\.att-matrix thead th\.att-mdate-col\s*\{[^}]*background:\s*var\(--att-matrix-date-head-bg\);/);
  assert.match(css, /\.att-matrix \.att-emp-cell strong\s*\{[^}]*font-weight:\s*700;/);
});

test('Employee Attendance tab uses mandatory Employee column with department sublabel and preserves Employee ID internally', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const opsSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceOpsViews.tsx'), 'utf8');

  assert.match(opsSource, /const metaColumns = \['Employee', 'Branch', 'Shift', 'Attendance Status', 'Working Hours'\];/);
  assert.match(opsSource, /required:\s*\['Employee'\]/);
  assert.match(opsSource, /defaultVisible:\s*\['Employee'\]/);
  assert.match(opsSource, /className="att-emp-cell"\s+data-emp-id=\{e\.code\?\.trim\(\) \|\| e\.id\}/);
  assert.match(opsSource, /\(e\.code \|\| ''\)\.toLowerCase\(\)\.includes\(needle\)/);
  assert.doesNotMatch(opsSource, /<Card title="Mark Attendance"/);
  assert.doesNotMatch(opsSource, /<Card title="Manual attendance entry"/);
  assert.match(opsSource, /handleBulkMark/);
  assert.match(opsSource, /att-matrix-sheet/);
  assert.match(opsSource, /att-matrix-sheet-head/);
  assert.match(opsSource, /disabled=\{!activeSelected\.length \|\| isBulkLocked \|\| bulkSaving\}/);
  assert.match(opsSource, /saveCellCorrection/);
});

test('AttendancePage hides Attendance Tracking and Attendance Regularization from sidebar navigation while preserving views', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendancePage.tsx'), 'utf8');

  assert.match(pageSource, /HIDDEN_NAV_TABS\s*=\s*new Set<TabKey>\(\[[\s\S]*'tracking'[\s\S]*'regularize'[\s\S]*\]\)/);
  assert.match(pageSource, /tracking:\s*<Tracking/);
  assert.match(pageSource, /regularize:\s*<Regularize/);
});

test('Employee Attendance tab reuses performanceFor and defines Light/Dark progressive green cell styles', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const opsSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceOpsViews.tsx'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');

  assert.match(opsSource, /performanceFor\(calc\(rec,\s*empShift,\s*db\.settings\)\.worked,\s*empReqMin,\s*true\)/);
  assert.match(opsSource, /att-mcell t-\$\{cell\.tone\}\$\{perfCls\}/);

  ['below', 'complete', 'overtime30', 'overtime60'].forEach(tier => {
    assert.match(css, new RegExp(`\\.att-mcell\\.t-present\\.att-perf-${tier}\\s*\\{`));
    assert.match(css, new RegExp(`:is\\(\\.dark,\\s*\\.dark-theme,\\s*\\[data-theme='dark'\\],\\s*\\[data-mode='dark'\\]\\)\\s*\\.att-mcell\\.t-present\\.att-perf-${tier}\\s*\\{`));
  });
});

test('computeHoverCardPosition keeps matrix hover card within viewport boundaries and flips above bottom edges', () => {
  const topLeft = computeHoverCardPosition(
    { left: 4, right: 28, top: 80, bottom: 120, width: 24, height: 40 },
    { width: 1366, height: 768 }
  );
  assert.equal(topLeft.left, 12);
  assert.equal(topLeft.top, 128);

  const bottomRight = computeHoverCardPosition(
    { left: 1320, right: 1344, top: 690, bottom: 730, width: 24, height: 40 },
    { width: 1366, height: 768 }
  );
  assert.equal(bottomRight.left, 1366 - 296 - 12);
  assert.equal(bottomRight.top, 690 - 276 - 8);
});

test('Employee Attendance hover card uses structured .att-mhover without plain browser title tooltip on cells', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const opsSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceOpsViews.tsx'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');

  assert.match(opsSource, /className=\{`att-mhover/);
  assert.match(opsSource, /className="att-mhover-shift"/);
  assert.match(opsSource, /Shift:\s*<\/span>/);
  assert.match(opsSource, /<span>Check-in<\/span>/);
  assert.match(opsSource, /<span>Check-out<\/span>/);
  assert.match(opsSource, /att-work-bar-fill \$\{hoverPerf\.status\}/);
  assert.match(opsSource, /Target Hours/);
  assert.match(opsSource, /Actual Hours/);
  assert.doesNotMatch(opsSource, /className=\{`att-mcell[^`]*`\}(?:(?!<\/button>)[\s\S])*\btitle=/);

  assert.match(css, /\.att-mhover-shift strong\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/);
  assert.doesNotMatch(css, /\.att-mhover-grid strong\s*\{[^}]*text-overflow:\s*ellipsis;/);
});

test('Employee Attendance filter toolbar omits search icon on Apply button, aligns search icon, and keeps action row inline', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const opsSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceOpsViews.tsx'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');

  assert.match(opsSource, /<button type="submit" className="primary">\s*Apply\s*<\/button>/);
  assert.doesNotMatch(opsSource, /<button type="submit" className="primary">[\s\S]*?<Icon name="search"[\s\S]*?Apply/);
  assert.match(css, /\.att-matrix-search svg\s*\{[^}]*top:\s*50%;[^}]*transform:\s*translateY\(-50%\);/);
  assert.doesNotMatch(css, /\.att:not\(\.is-side-collapsed\)\s*\.att-matrix-action-row\s*\{[^}]*flex:\s*1\s+0\s+100%;/);
});

test('Attendance print CSS resets app/main scroll containers and ExportBar uses aligned report buttons', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');
  const uiSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendanceUi.tsx'), 'utf8');
  const adminSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceAdminViews.tsx'), 'utf8');
  const engineSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendanceEngine.ts'), 'utf8');

  assert.match(css, /body:has\(\.att\)\s*\.topbar/);
  assert.match(css, /body:has\(\.att\)\s*\.main\s*\{[^}]*overflow:\s*visible\s*!important;/);
  assert.match(css, /body:has\(\.att\)\s*\.att-card\s*\{[^}]*break-inside:\s*auto\s*!important;/);
  assert.match(css, /\.att button\.mini\.att-export-btn\s*\{[^}]*height:\s*36px;/);
  assert.match(uiSource, /className="att-export-bar no-print"/);
  assert.match(uiSource, /className="mini att-export-btn"/);
  assert.match(adminSource, /filenameBase=\{`branch-attendance-\$\{date\}`\}/);
  assert.match(adminSource, /filenameBase=\{`department-attendance-\$\{date\}`\}/);
  assert.match(engineSource, /ws\['!cols'\]/);
  assert.match(engineSource, /splitTextToSize/);
});

test('attendance.css styles Dark Theme checkboxes to match dark surface tokens instead of white background', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');

  assert.match(css, /:is\(\.dark,\s*\.dark-theme,\s*\[data-theme='dark'\],\s*\[data-mode='dark'\]\)\s*\.att\s*\{[^}]*color-scheme:\s*dark;/);
  assert.match(css, /\.att input\[type='checkbox'\]\s*\{[^}]*appearance:\s*none;/);
  assert.match(css, /:is\(\.dark,\s*\.dark-theme,\s*\[data-theme='dark'\],\s*\[data-mode='dark'\]\)\s*\.att input\[type='checkbox'\]\s*\{[^}]*background-color:\s*var\(--soft\);/);
});

test('AttendancePage removes Shifts, Holidays, Branches, and Activity History from navigation and views', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pageSource = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendancePage.tsx'), 'utf8');
  const navGroupsBlock = pageSource.match(/const\s+NAV_GROUPS[\s\S]*?\];/)?.[0] ?? '';

  assert.ok(navGroupsBlock.length > 0, 'Expected NAV_GROUPS declaration in AttendancePage.tsx');
  for (const removedKey of ['shifts', 'holidays', 'branches', 'activity']) {
    assert.doesNotMatch(
      navGroupsBlock,
      new RegExp(`['"]${removedKey}['"]`),
      `NAV_GROUPS should not expose removed Attendance sub-module '${removedKey}'`
    );
  }
  assert.doesNotMatch(pageSource, /<(?:Shifts|Holidays|Branches|Activity)\s/);
});

test('Daily Attendance Register uses exact highlight hex colors, auto-sorts Unmarked first, and omits top Mark Attendance button', () => {
  const db = seed();
  const date = '2026-12-26';
  const emps = [
    { ...db.employees[0], id: 'e-abs', name: 'Vijay', code: 'E01' },
    { ...db.employees[0], id: 'e-pre-b', name: 'Pavan', code: 'E02' },
    { ...db.employees[0], id: 'e-half', name: 'Jeeva', code: 'E03' },
    { ...db.employees[0], id: 'e-unm', name: 'Test Light', code: 'E04' },
    { ...db.employees[0], id: 'e-pre-a', name: 'Arun', code: 'E05' },
    { ...db.employees[0], id: 'e-late', name: 'Kumar', code: 'E06' },
  ];
  const testDb = {
    ...db,
    employees: emps,
    leaves: [],
    holidays: [],
    records: [
      { id: 'r1', empId: 'e-abs', date, in: '', out: '', breakMin: 0, source: 'Manual' as const, statusOverride: 'Absent' as const },
      { id: 'r2', empId: 'e-pre-b', date, in: '09:00', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const },
      { id: 'r3', empId: 'e-half', date, in: '09:00', out: '13:00', breakMin: 0, source: 'Manual' as const, statusOverride: 'Half-day' as const, halfDayPart: 'First-half' as const },
      { id: 'r4', empId: 'e-pre-a', date, in: '09:00', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const },
      { id: 'r5', empId: 'e-late', date, in: '09:45', out: '18:00', breakMin: 60, source: 'Manual' as const, statusOverride: 'Present' as const },
    ],
  };

  const sorted = sortRegisterEntries(
    testDb.employees.map(e => ({ e, s: dayStatus(testDb, e, date) })),
  );
  assert.deepEqual(
    sorted.map(x => `${resolveRegisterRowStatus(x.s)}:${x.e.name}`),
    [
      'Unmarked:Test Light',
      'Present:Arun',
      'Present:Pavan',
      'Half-day:Jeeva',
      'Late:Kumar',
      'Absent:Vijay',
    ],
  );

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/attendance.css'), 'utf8');
  const regSrc = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceDailyRegister.tsx'), 'utf8');

  assert.match(css, /--row-present-bg:\s*#abced5;/i);
  assert.match(css, /--row-late-bg:\s*#fff8e2;/i);
  assert.match(css, /--row-absent-bg:\s*#edcec8;/i);
  assert.match(css, /--row-halfday-bg:\s*#d4fcca;/i);
  assert.match(css, /--row-unmarked-bg:\s*#d5e3dc;/i);

  assert.match(regSrc, /sortRegisterEntries\(/);
  assert.doesNotMatch(regSrc, />\s*(?:<Icon[^>]*\/>\s*)?Mark Attendance\s*<\/button>/);
  assert.doesNotMatch(regSrc, /att-perf-\$\{perf\.status\}/);
  assert.match(regSrc, /att-reg-swatch halfday/);
  assert.match(regSrc, /att-reg-swatch unmarked/);
  assert.doesNotMatch(regSrc, /att-reg-swatch leave/);
  assert.doesNotMatch(regSrc, /att-reg-swatch perf-/);
  assert.ok(
    regSrc.indexOf('className="att-register-filters"') < regSrc.indexOf('className="att-reg-legend"'),
    'Filters bar must render before color legend bar',
  );
  assert.match(regSrc, /onChange=\{v => updateFilter\(\{ branch: v \}\)\}/);
  assert.match(regSrc, /onChange=\{v => updateFilter\(\{ dept: v \}\)\}/);
  assert.match(regSrc, /onChange=\{v => updateFilter\(\{ status: v \}\)\}/);
  assert.match(regSrc, /onChange=\{v => updateFilter\(\{ date: v \}\)\}/);
  assert.match(regSrc, /<StaffDatePicker/);

  const staffCss = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/staff.css'), 'utf8');
  assert.match(css, /\.att-register-table tbody tr\.att-row-present[\s\S]*?background-color:\s*var\(--row-present-bg\)\s*!important;/);
  assert.match(staffCss, /\.att-register-table \.att-tbl-wrap tbody tr\.att-row-present[\s\S]*?background-color:\s*var\(--row-present-bg\)\s*!important;/);
  assert.match(staffCss, /\.att-register-table \.att-tbl-wrap tbody tr\.att-row-absent[\s\S]*?background-color:\s*var\(--row-absent-bg\)\s*!important;/);
});

test('validateAttendanceMarkDate blocks before joining date and advance/future dates across Attendance views', () => {
  const today = '2026-12-29';
  const emp = { name: 'Test Emp', joinDate: '2026-12-20' };

  assert.equal(
    validateAttendanceMarkDate(emp, '2026-12-19', today),
    'Cannot mark attendance before joining date (20-12-2026).',
  );
  assert.equal(
    validateAttendanceMarkDate(emp, '2026-12-30', today),
    'Cannot mark attendance for advance/future date (30-12-2026). Allowed only on or before 29-12-2026.',
  );
  assert.equal(validateAttendanceMarkDate(emp, '2026-12-20', today), null);
  assert.equal(validateAttendanceMarkDate(emp, '2026-12-29', today), null);
  assert.equal(validateAttendanceMarkDate({ name: 'NoJoin' }, '2026-12-19', today), null);
  assert.match(
    validateAttendanceMarkDate({ name: 'NoJoin' }, '2026-12-30', today) ?? '',
    /^Cannot mark attendance for advance\/future date \(30-12-2026\)/,
  );

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const masterSrc = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/services/hrMasterDataService.ts'), 'utf8');
  const opsSrc = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceOpsViews.tsx'), 'utf8');
  const regSrc = fs.readFileSync(path.resolve(__dirname, '../features/staff-management/attendance/AttendanceDailyRegister.tsx'), 'utf8');

  assert.match(masterSrc, /joinDate,/);
  assert.match(opsSrc, /validateAttendanceMarkDate\(emp,\s*activeCell\.date,\s*today\)/);
  assert.match(opsSrc, /validateAttendanceMarkDate\(undefined,\s*bulkDate,\s*today\)/);
  assert.match(opsSrc, /<StaffDatePicker[\s\S]*?aria-label="Bulk attendance date"/);
  assert.match(opsSrc, /<StaffDatePicker[\s\S]*?mode="month"[\s\S]*?aria-label="Filter by month"/);
  assert.doesNotMatch(opsSrc, /<input[\s\S]*?type="month"/);
  assert.match(opsSrc, /<StaffDatePicker[\s\S]*?aria-label="From date"/);
  assert.match(opsSrc, /<StaffDatePicker[\s\S]*?aria-label="To date"/);
  assert.match(opsSrc, /updateMatrixFilter\(\{/);
  assert.match(regSrc, /validateAttendanceMarkDate\(emp,\s*date\)/);
  assert.match(regSrc, /validateAttendanceMarkDate\(emp,\s*markForm\.date\)/);
  assert.match(regSrc, /validateAttendanceMarkDate\(emp,\s*applied\.date\)/);
});
