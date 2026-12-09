/// <reference types="node" />

import test from 'node:test';
import assert from 'node:assert/strict';

const {
  computeVisibleIndices,
  dedupeOtRequests,
  formatDateDDMMYYYY,
  formatMinutesToHHMM,
  getMatrixCellStatus,
  monthRange,
  parseOtHours,
  range,
  seed,
  summary,
  upsertOvertimeRequest,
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
