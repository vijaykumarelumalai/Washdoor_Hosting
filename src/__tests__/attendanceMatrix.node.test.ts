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
  formatMinutesToHHMM,
  getMatrixCellStatus,
  monthRange,
  parseOtHours,
  range,
  removeOvertimeRequest,
  resolveEmployeeDateOvertime,
  resolveRegisterRowStatus,
  seed,
  summary,
  upsertOvertimeRequest,
  calc,
  performanceFor,
  requiredShiftMinutes,
  dayClosureKey,
  isDayClosed,
  getDayClosure,
  empOf,
  shiftOf,
} = await import('../features/attendance/attendanceEngine.ts');

test('formatDateDDMMYYYY converts ISO YYYY-MM-DD to DD-MM-YYYY', () => {
  assert.equal(formatDateDDMMYYYY('2026-12-08'), '08-12-2026');
  assert.equal(formatDateDDMMYYYY('2026-01-03'), '03-01-2026');
});

test('getMatrixCellStatus maps Present (X), Absent (A), Half-day (/), and No Entry (—)', () => {
  const db = seed();
  const emp = db.employees[0];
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


test('performanceFor applies 8-hour thresholds (below/complete/+30m/+1h) and handles no punch', () => {
  const req = 8 * 60;
  assert.equal(performanceFor(0, req, false).status, 'none');
  const below = performanceFor(7 * 60 + 30, req, true);
  assert.equal(below.status, 'below');
  assert.equal(below.shortMin, 30);
  const complete = performanceFor(8 * 60, req, true);
  assert.equal(complete.status, 'complete');
  assert.equal(complete.extraMin, 0);
  const ot30 = performanceFor(8 * 60 + 30, req, true);
  assert.equal(ot30.status, 'overtime30');
  assert.equal(ot30.extraMin, 30);
  const ot60 = performanceFor(9 * 60, req, true);
  assert.equal(ot60.status, 'overtime60');
  assert.equal(ot60.extraMin, 60);
});

test('requiredShiftMinutes uses shift span minus break (falls back to workHours)', () => {
  const db = seed();
  const emp = db.employees[0];
  const sh = shiftOf(db, emp);
  const expected = ( ( (sh.end.split(':')[0]*60 + +sh.end.split(':')[1]) - (sh.start.split(':')[0]*60 + +sh.start.split(':')[1]) ) - (sh.breakMin||0) );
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
  assert.equal(perf.status, 'overtime30');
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
  const css = fs.readFileSync(path.resolve(__dirname, '../features/attendance/attendance.css'), 'utf8');

  assert.doesNotMatch(css, /\.att input,\s*\.att select\s*\{[^}]*\bbackground:\s*var\(--card\)/);
  assert.match(css, /\.att select\s*\{[^}]*appearance:\s*none\s*!important;/);
  assert.match(css, /\.att select\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
  assert.match(css, /:is\(\.dark,\s*\.dark-theme,\s*\[data-theme='dark'\],\s*\[data-mode='dark'\]\)\s*\.att select\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
  assert.match(css, /:is\(\.dark,\s*\.dark-theme,\s*\[data-theme='dark'\],\s*\[data-mode='dark'\]\)\s*\.att select:focus\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
  assert.match(css, /:is\(\.light-theme,\s*\[data-theme='light'\]\)\s*\.att select\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;/);
});
