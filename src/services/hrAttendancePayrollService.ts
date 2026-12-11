// src/services/hrAttendancePayrollService.ts
// Supabase persistence and bidirectional sync service for Attendance & Payroll modules.

import { supabase, isSupabaseConfigured } from './supabase/supabaseClient.ts';
import type {
  ActivityCategory,
  AttendanceDb,
  AttendanceRecord,
  AttendanceSettings,
  Branch,
  CompOff,
  DayClosure,
  DecisionStatus,
  Employee as AttEmployee,
  ExportFormat,
  HolidayCategory,
  MonthLock,
  NotificationChannel,
  NotificationRecipient,
  Regularization,
  RegularizationType,
  Shift,
} from '../features/attendance/attendance.types';
import type {
  Adj,
  EProfile,
  EStatus,
  Kind,
  Model,
  PayrollDb,
  PayrollEmployee,
  PayrollLog,
  Payment,
  Period,
  Row,
  Rules,
  Work,
} from '../features/payroll/payroll.types';

/* ---------- small helpers ---------- */
const hhmm = (v: unknown): string => (typeof v === 'string' && v.length >= 5 ? v.slice(0, 5) : '');
const toPgTime = (v: string | undefined): string | null => (v && v.trim() ? v.trim() : null);
const toPgDate = (v: string | undefined): string | null => (v && v.trim() ? v.trim() : null);
const num = (v: unknown, def = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};
const isMissingTableErr = (err: { code?: string; message?: string } | null | undefined): boolean => {
  if (!err) return false;
  const msg = String(err.message ?? '').toLowerCase();
  return err.code === '42P01' || err.code === 'PGRST205' || msg.includes('does not exist') || msg.includes('could not find the table');
};
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const defaultProfile = (statutory = false): EProfile => ({
  mobile: '',
  email: '',
  dob: '',
  address: '',
  refName: '',
  refContact: '',
  emergencyName: '',
  emergencyContact: '',
  payMode: 'Bank Transfer',
  divisor: 30,
  workHistory: '',
  pfApplicable: statutory ? 'Yes' : 'No',
  pfUan: '',
  pfMemberId: '',
  esiApplicable: statutory ? 'Yes' : 'No',
  esiNumber: '',
  bankName: '',
  accountHolder: '',
  accountNo: '',
  ifsc: '',
  bankBranch: '',
  upiApp: '',
  upiId: '',
  upiMobile: '',
  docs: { idProof: '', addressProof: '', photo: '', resume: '' },
});

async function syncRowsById<T extends { id: string }>(
  table: string,
  prev: T[],
  next: T[],
  toRow: (item: T) => Record<string, unknown>
): Promise<void> {
  const prevMap = new Map(prev.map(x => [x.id, x]));
  const nextIds = new Set(next.map(x => x.id));
  const removed = prev.filter(x => !nextIds.has(x.id)).map(x => x.id);
  const changed = next.filter(x => {
    const old = prevMap.get(x.id);
    return !old || !same(old, x);
  });

  if (removed.length > 0) {
    const { error } = await supabase.from(table).delete().in('id', removed);
    if (error) console.warn(`[Supabase] delete ${table} failed:`, error.message);
  }
  if (changed.length > 0) {
    const { error } = await supabase.from(table).upsert(changed.map(toRow), { onConflict: 'id' });
    if (error) console.warn(`[Supabase] upsert ${table} failed:`, error.message);
  }
}

async function syncCompositeMap<V>(
  table: string,
  prev: Record<string, V>,
  next: Record<string, V>,
  toRow: (periodId: string, empId: string, val: V) => Record<string, unknown>
): Promise<void> {
  const removedKeys = Object.keys(prev).filter(k => !(k in next));
  const changedRows: Record<string, unknown>[] = [];
  for (const [key, val] of Object.entries(next)) {
    if (!same(prev[key], val)) {
      const [periodId, empId] = key.split(':');
      if (periodId && empId) changedRows.push(toRow(periodId, empId, val));
    }
  }

  for (const key of removedKeys) {
    const [periodId, empId] = key.split(':');
    if (!periodId || !empId) continue;
    const { error } = await supabase.from(table).delete().eq('period_id', periodId).eq('emp_id', empId);
    if (error) console.warn(`[Supabase] delete ${table} failed:`, error.message);
  }
  if (changedRows.length > 0) {
    const { error } = await supabase.from(table).upsert(changedRows, { onConflict: 'period_id,emp_id' });
    if (error) console.warn(`[Supabase] upsert ${table} failed:`, error.message);
  }
}

function branchIdByName(branches: { id: string; name: string }[], name: string): string {
  const hit = branches.find(b => b.name.trim().toLowerCase() === name.trim().toLowerCase());
  return hit?.id ?? branches[0]?.id ?? 'b1';
}

/* ---------- Attendance Supabase Sync ---------- */
let attQueue: Promise<void> = Promise.resolve();
let attFetchInFlight: Promise<{ db: AttendanceDb; synced: boolean }> | null = null;

export function fetchAttendanceDbFromSupabase(
  fallback: AttendanceDb
): Promise<{ db: AttendanceDb; synced: boolean }> {
  if (attFetchInFlight) return attFetchInFlight;
  const run = fetchAttendanceDbInternal(fallback).finally(() => {
    attFetchInFlight = null;
  });
  attFetchInFlight = run;
  return run;
}

async function fetchAttendanceDbInternal(
  fallback: AttendanceDb
): Promise<{ db: AttendanceDb; synced: boolean }> {
  if (!isSupabaseConfigured()) return { db: fallback, synced: false };

  try {
    const [
      branchesRes,
      shiftsRes,
      empsRes,
      settingsRes,
      recsRes,
      regsRes,
      otRes,
      ltRes,
      leavesRes,
      holsRes,
      compRes,
      scRes,
      btRes,
      locksRes,
      syncsRes,
      tplRes,
      nlogRes,
      alogRes,
    ] = await Promise.all([
      supabase.from('washdoor_branches').select('*').order('name'),
      supabase.from('washdoor_shifts').select('*').order('name'),
      supabase.from('washdoor_employees').select('*').order('code'),
      supabase.from('washdoor_attendance_settings').select('*').eq('id', 'default').maybeSingle(),
      supabase.from('washdoor_attendance_records').select('*').order('work_date', { ascending: false }),
      supabase.from('washdoor_attendance_regularizations').select('*'),
      supabase.from('washdoor_overtime_requests').select('*'),
      supabase.from('washdoor_leave_types').select('*'),
      supabase.from('washdoor_leave_requests').select('*'),
      supabase.from('washdoor_holidays').select('*').order('holiday_date'),
      supabase.from('washdoor_comp_offs').select('*'),
      supabase.from('washdoor_shift_changes').select('*'),
      supabase.from('washdoor_branch_transfers').select('*'),
      supabase.from('washdoor_attendance_month_locks').select('*'),
      supabase.from('washdoor_attendance_payroll_syncs').select('*'),
      supabase.from('washdoor_attendance_notification_templates').select('*'),
      supabase.from('washdoor_attendance_notification_logs').select('*'),
      supabase.from('washdoor_attendance_activity_logs').select('*').order('created_at', { ascending: false }).limit(400),
    ]);
    // Day closures are optional (table may not exist yet); fetch separately to avoid breaking core hydration.
    let dayClosuresResData: Record<string, unknown>[] = [];
    try {
      const dcRes = await supabase.from('washdoor_attendance_day_closures').select('*');
      if (!dcRes.error) dayClosuresResData = (dcRes.data ?? []) as Record<string, unknown>[];
      else if (!isMissingTableErr(dcRes.error)) console.warn('[Supabase] fetch day closures failed:', dcRes.error.message);
    } catch { /* optional */ }

    const firstErr =
      branchesRes.error || shiftsRes.error || empsRes.error || recsRes.error || settingsRes.error;
    if (firstErr) {
      if (!isMissingTableErr(firstErr)) {
        console.warn('[Supabase] fetchAttendanceDb failed:', firstErr.message);
      }
      return { db: fallback, synced: false };
    }

    const dbBranches: Branch[] = (branchesRes.data ?? []).map(r => ({
      id: String(r.id),
      name: String(r.name),
    }));
    const dbShifts: Shift[] = (shiftsRes.data ?? []).map(r => ({
      id: String(r.id),
      name: String(r.name),
      start: hhmm(r.start_time),
      end: hhmm(r.end_time),
      breakMin: num(r.break_minutes, 60),
      breakStart: hhmm(r.break_start) || '13:00',
      breakEnd: hhmm(r.break_end) || '14:00',
      branchId: r.branch_id ? String(r.branch_id) : undefined,
    }));
    const dbEmps: AttEmployee[] = (empsRes.data ?? []).map(r => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      dept: String(r.department || 'General'),
      branchId: String(r.branch_id),
      shiftId: String(r.shift_id || dbShifts[0]?.id || 's1'),
      rate: num(r.daily_rate, 650),
      weeklyOff: Array.isArray(r.weekly_off_days) ? r.weekly_off_days.map(Number) : undefined,
    }));

    // First-time seed into Supabase if core employees or records are completely empty
    if (dbEmps.length === 0) {
      const emptyBase: AttendanceDb = {
        ...fallback,
        branches: dbBranches,
        shifts: dbShifts,
        employees: [],
        leaveTypes: (ltRes.data ?? []).map(r => ({
          id: String(r.id),
          name: String(r.name),
          days: num(r.annual_days, 12),
          isPaid: Boolean(r.is_paid),
          carryForward: num(r.carry_forward_days, 0),
        })),
        records: [],
        leaves: [],
        holidays: [],
        compOffs: [],
        regs: [],
        otRequests: [],
        shiftChanges: [],
        branchTransfers: [],
        monthLocks: {},
        payroll: {},
        templates: [],
        notificationLogs: [],
        logs: [],
      };
      await syncAttendanceDbInternal(emptyBase, fallback);
      return { db: fallback, synced: true };
    }

    // If employees exist (e.g. seeded by Payroll first) but attendance records/templates are empty, seed Attendance records mapped by employee name
    if ((recsRes.data?.length ?? 0) === 0 && (tplRes.data?.length ?? 0) === 0 && fallback.records.length > 0) {
      const idMap = new Map<string, string>();
      for (const fe of fallback.employees) {
        const match = dbEmps.find(de => de.name.trim().toLowerCase() === fe.name.trim().toLowerCase());
        if (match) idMap.set(fe.id, match.id);
      }
      const mapEmpId = (oldId: string) => idMap.get(oldId) ?? dbEmps[0]?.id ?? oldId;
      const mappedFallback: AttendanceDb = {
        ...fallback,
        branches: dbBranches.length ? dbBranches : fallback.branches,
        shifts: dbShifts.length ? dbShifts : fallback.shifts,
        employees: dbEmps.map(de => {
          const fe = fallback.employees.find(x => x.name.trim().toLowerCase() === de.name.trim().toLowerCase());
          return fe ? { ...de, dept: de.dept === 'General' ? fe.dept : de.dept, rate: de.rate || fe.rate } : de;
        }),
        records: fallback.records.map(r => ({ ...r, empId: mapEmpId(r.empId) })),
        leaves: fallback.leaves.map(l => ({ ...l, empId: mapEmpId(l.empId) })),
        compOffs: fallback.compOffs.map(c => ({ ...c, empId: mapEmpId(c.empId) })),
        regs: fallback.regs.map(r => ({ ...r, empId: mapEmpId(r.empId) })),
        otRequests: fallback.otRequests.map(o => ({ ...o, empId: mapEmpId(o.empId) })),
      };
      const existingBase: AttendanceDb = {
        ...mappedFallback,
        employees: dbEmps,
        records: [],
        leaves: [],
        holidays: [],
        compOffs: [],
        regs: [],
        otRequests: [],
        shiftChanges: [],
        branchTransfers: [],
        monthLocks: {},
        payroll: {},
        templates: [],
        notificationLogs: [],
        logs: [],
      };
      await syncAttendanceDbInternal(existingBase, mappedFallback);
      return { db: mappedFallback, synced: true };
    }

    const sRow = settingsRes.data;
    const settings: AttendanceSettings = sRow
      ? {
          workHours: num(sRow.work_hours, fallback.settings.workHours),
          graceMin: num(sRow.grace_min, fallback.settings.graceMin),
          fullDayHours: num(sRow.full_day_hours, fallback.settings.fullDayHours),
          halfDayHours: num(sRow.half_day_hours, fallback.settings.halfDayHours),
          otRate: num(sRow.ot_multiplier, fallback.settings.otRate),
          minOtMin: num(sRow.min_ot_min, fallback.settings.minOtMin),
          weeklyOff: Array.isArray(sRow.weekly_off_days) ? sRow.weekly_off_days.map(Number) : fallback.settings.weeklyOff,
          defaultExport: (sRow.default_export as ExportFormat) || fallback.settings.defaultExport,
          printHeader: String(sRow.print_header || fallback.settings.printHeader),
        }
      : fallback.settings;

    const otStatus: Record<string, DecisionStatus> = {};
    const otReasons: Record<string, string> = {};
    const records: AttendanceRecord[] = (recsRes.data ?? []).map(r => {
      const id = String(r.id);
      if (r.ot_status) otStatus[id] = r.ot_status as DecisionStatus;
      if (r.ot_decision_reason) otReasons[id] = String(r.ot_decision_reason);
      return {
        id,
        empId: String(r.emp_id),
        date: String(r.work_date),
        in: hhmm(r.check_in),
        out: hhmm(r.check_out),
        breakMin: num(r.break_min, 0),
        breakStart: r.break_start ? hhmm(r.break_start) : undefined,
        breakEnd: r.break_end ? hhmm(r.break_end) : undefined,
        source: (r.source as 'Device' | 'Manual') || 'Manual',
        statusOverride: (r.status_override as AttendanceRecord['statusOverride']) || undefined,
        halfDayPart: (r.half_day_part as AttendanceRecord['halfDayPart']) || undefined,
        remarks: String(r.remarks ?? ''),
        reviewed: Boolean(r.reviewed),
        supervisorApproved: Boolean(r.supervisor_approved),
        verified: Boolean(r.verified),
      };
    });

    const monthLocks: Record<string, MonthLock> = {};
    for (const r of locksRes.data ?? []) {
      monthLocks[String(r.month_key)] = {
        locked: Boolean(r.locked),
        reason: String(r.reason ?? ''),
        updatedAt: String(r.updated_at ?? ''),
        updatedBy: String(r.updated_by ?? 'Admin'),
      };
    }

    const dayClosures: Record<string, DayClosure> = {};
    for (const r of dayClosuresResData) {
      const key = String((r as Record<string, unknown>).closure_key ?? '');
      const date = String((r as Record<string, unknown>).work_date ?? '');
      const branchId = String((r as Record<string, unknown>).branch_id ?? '');
      const k = key || (date ? `${date}__${branchId || 'all'}` : '');
      if (!k) continue;
      dayClosures[k] = {
        closed: Boolean((r as Record<string, unknown>).closed),
        closedAt: String((r as Record<string, unknown>).closed_at ?? ''),
        closedBy: String((r as Record<string, unknown>).closed_by ?? ''),
        branchId,
        date,
        reason: String((r as Record<string, unknown>).reason ?? ''),
      };
    }

    const payroll: Record<string, string> = {};
    for (const r of syncsRes.data ?? []) {
      payroll[String(r.month_key)] = String(r.synced_at_label ?? r.synced_at ?? '');
    }

    const db: AttendanceDb = {
      employees: dbEmps,
      branches: dbBranches.length ? dbBranches : fallback.branches,
      shifts: dbShifts.length ? dbShifts : fallback.shifts,
      shiftChanges: (scRes.data ?? []).map(r => ({
        id: String(r.id),
        empId: String(r.emp_id),
        fromShiftId: String(r.from_shift_id ?? ''),
        toShiftId: String(r.to_shift_id),
        effectiveDate: String(r.effective_date),
        at: String(r.changed_at),
      })),
      branchTransfers: (btRes.data ?? []).map(r => ({
        id: String(r.id),
        empId: String(r.emp_id),
        fromBranchId: String(r.from_branch_id ?? ''),
        toBranchId: String(r.to_branch_id),
        effectiveDate: String(r.effective_date),
        reason: String(r.reason ?? ''),
        at: String(r.transferred_at),
      })),
      leaveTypes: (ltRes.data ?? []).length
        ? (ltRes.data ?? []).map(r => ({
            id: String(r.id),
            name: String(r.name),
            days: num(r.annual_days, 12),
            isPaid: Boolean(r.is_paid),
            carryForward: num(r.carry_forward_days, 0),
          }))
        : fallback.leaveTypes,
      leaves: (leavesRes.data ?? []).map(r => ({
        id: String(r.id),
        empId: String(r.emp_id),
        typeId: String(r.leave_type_id),
        from: String(r.from_date),
        to: String(r.to_date),
        reason: String(r.reason ?? ''),
        status: (r.status as DecisionStatus) || 'Pending',
        decisionReason: r.decision_reason ? String(r.decision_reason) : undefined,
        decidedAt: r.decided_at ? String(r.decided_at) : undefined,
      })),
      holidays: (holsRes.data ?? []).map(r => ({
        id: String(r.id),
        date: String(r.holiday_date),
        name: String(r.name),
        category: (r.category as HolidayCategory) || 'Public',
      })),
      compOffs: (compRes.data ?? []).map(r => ({
        id: String(r.id),
        empId: String(r.emp_id),
        workedDate: String(r.worked_date),
        reason: String(r.reason ?? ''),
        status: (r.status as CompOff['status']) || 'Available',
        usedDate: r.used_date ? String(r.used_date) : undefined,
      })),
      records,
      regs: (regsRes.data ?? []).map(r => ({
        id: String(r.id),
        empId: String(r.emp_id),
        type: (r.req_type as RegularizationType) || 'Missed Check-out',
        date: String(r.work_date),
        in: hhmm(r.requested_in),
        out: hhmm(r.requested_out),
        statusOverride: (r.status_override as Regularization['statusOverride']) || undefined,
        reason: String(r.reason ?? ''),
        status: (r.status as DecisionStatus) || 'Pending',
        decisionReason: r.decision_reason ? String(r.decision_reason) : undefined,
        decidedAt: r.decided_at ? String(r.decided_at) : undefined,
      })),
      otRequests: (otRes.data ?? []).map(r => ({
        id: String(r.id),
        empId: String(r.emp_id),
        date: String(r.work_date),
        minutes: num(r.minutes, 0),
        reason: String(r.reason ?? ''),
        status: (r.status as DecisionStatus) || 'Pending',
        decisionReason: r.decision_reason ? String(r.decision_reason) : undefined,
        decidedAt: r.decided_at ? String(r.decided_at) : undefined,
      })),
      otStatus,
      otReasons,
      monthLocks,
      dayClosures,
      payroll,
      templates: (tplRes.data ?? []).length
        ? (tplRes.data ?? []).map(r => ({
            id: String(r.id),
            event: String(r.event_name),
            channel: (r.channel as NotificationChannel) || 'WhatsApp',
            recipient: (r.recipient as NotificationRecipient) || 'Employee',
            subject: String(r.subject ?? ''),
            body: String(r.body ?? ''),
          }))
        : fallback.templates,
      notificationLogs: (nlogRes.data ?? []).map(r => ({
        id: String(r.id),
        at: String(r.sent_at),
        event: String(r.event_name),
        channel: (r.channel as NotificationChannel) || 'WhatsApp',
        recipient: (r.recipient as NotificationRecipient) || 'Employee',
        target: String(r.target ?? ''),
        message: String(r.message ?? ''),
        status: 'Sent',
      })),
      settings,
      logs: (alogRes.data ?? []).map(r => ({
        id: String(r.id),
        at: String(r.logged_at),
        actor: String(r.actor ?? 'Admin'),
        category: (r.category as ActivityCategory) || 'System',
        text: String(r.summary ?? ''),
        oldValue: r.old_value ? String(r.old_value) : undefined,
        newValue: r.new_value ? String(r.new_value) : undefined,
        reason: r.reason ? String(r.reason) : undefined,
      })),
    };

    return { db, synced: true };
  } catch (err) {
    console.warn('[Supabase] fetchAttendanceDb error:', err);
    return { db: fallback, synced: false };
  }
}

async function syncAttendanceDbInternal(prev: AttendanceDb, next: AttendanceDb): Promise<void> {
  if (!isSupabaseConfigured()) return;

  // 1. Masters in dependency order
  await syncRowsById('washdoor_branches', prev.branches, next.branches, b => ({
    id: b.id,
    name: b.name,
  }));

  await syncRowsById('washdoor_shifts', prev.shifts, next.shifts, s => ({
    id: s.id,
    branch_id: s.branchId ?? null,
    name: s.name,
    start_time: s.start,
    end_time: s.end,
    break_minutes: s.breakMin,
    break_start: s.breakStart,
    break_end: s.breakEnd,
  }));

  await syncRowsById('washdoor_employees', prev.employees, next.employees, e => ({
    id: e.id,
    code: e.code,
    name: e.name,
    branch_id: e.branchId,
    shift_id: e.shiftId || null,
    department: e.dept,
    daily_rate: e.rate,
    weekly_off_days: e.weeklyOff ?? null,
  }));

  if (!same(prev.settings, next.settings)) {
    const { error } = await supabase.from('washdoor_attendance_settings').upsert({
      id: 'default',
      work_hours: next.settings.workHours,
      grace_min: next.settings.graceMin,
      full_day_hours: next.settings.fullDayHours,
      half_day_hours: next.settings.halfDayHours,
      ot_multiplier: next.settings.otRate,
      min_ot_min: next.settings.minOtMin,
      weekly_off_days: next.settings.weeklyOff,
      default_export: next.settings.defaultExport,
      print_header: next.settings.printHeader,
    });
    if (error) console.warn('[Supabase] upsert attendance_settings failed:', error.message);
  }

  // 2. Attendance records (+ otStatus / otReasons mapped onto the record)
  const prevRecById = new Map(prev.records.map(r => [r.id, r]));
  const nextRecIds = new Set(next.records.map(r => r.id));
  const removedRecs = prev.records.filter(r => !nextRecIds.has(r.id)).map(r => r.id);
  const changedRecs = next.records.filter(r => {
    const old = prevRecById.get(r.id);
    return (
      !old ||
      !same(old, r) ||
      prev.otStatus[r.id] !== next.otStatus[r.id] ||
      prev.otReasons[r.id] !== next.otReasons[r.id]
    );
  });
  if (removedRecs.length > 0) {
    await supabase.from('washdoor_attendance_records').delete().in('id', removedRecs);
  }
  if (changedRecs.length > 0) {
    const { error } = await supabase.from('washdoor_attendance_records').upsert(
      changedRecs.map(r => ({
        id: r.id,
        emp_id: r.empId,
        work_date: r.date,
        check_in: toPgTime(r.in),
        check_out: toPgTime(r.out),
        break_min: r.breakMin,
        break_start: toPgTime(r.breakStart),
        break_end: toPgTime(r.breakEnd),
        source: r.source,
        status_override: r.statusOverride ?? null,
        half_day_part: r.halfDayPart ?? null,
        remarks: r.remarks ?? '',
        reviewed: Boolean(r.reviewed),
        supervisor_approved: Boolean(r.supervisorApproved),
        verified: Boolean(r.verified),
        ot_status: next.otStatus[r.id] ?? null,
        ot_decision_reason: next.otReasons[r.id] ?? '',
      })),
      { onConflict: 'id' }
    );
    if (error) console.warn('[Supabase] upsert attendance_records failed:', error.message);
  }

  await syncRowsById('washdoor_attendance_regularizations', prev.regs, next.regs, r => ({
    id: r.id,
    emp_id: r.empId,
    req_type: r.type,
    work_date: r.date,
    requested_in: toPgTime(r.in),
    requested_out: toPgTime(r.out),
    status_override: r.statusOverride ?? null,
    reason: r.reason,
    status: r.status,
    decision_reason: r.decisionReason ?? '',
    decided_at: r.decidedAt ?? null,
  }));

  await syncRowsById('washdoor_overtime_requests', prev.otRequests, next.otRequests, o => ({
    id: o.id,
    emp_id: o.empId,
    work_date: o.date,
    minutes: o.minutes,
    reason: o.reason,
    status: o.status,
    decision_reason: o.decisionReason ?? '',
    decided_at: o.decidedAt ?? null,
  }));

  await syncRowsById('washdoor_leave_types', prev.leaveTypes, next.leaveTypes, lt => ({
    id: lt.id,
    name: lt.name,
    annual_days: lt.days,
    is_paid: lt.isPaid,
    carry_forward_days: lt.carryForward,
  }));

  await syncRowsById('washdoor_leave_requests', prev.leaves, next.leaves, l => ({
    id: l.id,
    emp_id: l.empId,
    leave_type_id: l.typeId,
    from_date: l.from,
    to_date: l.to,
    reason: l.reason,
    status: l.status,
    decision_reason: l.decisionReason ?? '',
    decided_at: l.decidedAt ?? null,
  }));

  await syncRowsById('washdoor_holidays', prev.holidays, next.holidays, h => ({
    id: h.id,
    holiday_date: h.date,
    name: h.name,
    category: h.category,
  }));

  await syncRowsById('washdoor_comp_offs', prev.compOffs, next.compOffs, c => ({
    id: c.id,
    emp_id: c.empId,
    worked_date: c.workedDate,
    reason: c.reason,
    status: c.status,
    used_date: toPgDate(c.usedDate),
  }));

  await syncRowsById('washdoor_shift_changes', prev.shiftChanges, next.shiftChanges, sc => ({
    id: sc.id,
    emp_id: sc.empId,
    from_shift_id: sc.fromShiftId || null,
    to_shift_id: sc.toShiftId,
    effective_date: sc.effectiveDate,
    changed_at: sc.at,
  }));

  await syncRowsById('washdoor_branch_transfers', prev.branchTransfers, next.branchTransfers, bt => ({
    id: bt.id,
    emp_id: bt.empId,
    from_branch_id: bt.fromBranchId || null,
    to_branch_id: bt.toBranchId,
    effective_date: bt.effectiveDate,
    reason: bt.reason,
    transferred_at: bt.at,
  }));

  // Month locks
  if (!same(prev.monthLocks, next.monthLocks)) {
    const changedLocks = Object.entries(next.monthLocks).filter(([mk, ml]) => !same(prev.monthLocks[mk], ml));
    if (changedLocks.length > 0) {
      await supabase.from('washdoor_attendance_month_locks').upsert(
        changedLocks.map(([mk, ml]) => ({
          month_key: mk,
          locked: ml.locked,
          reason: ml.reason,
          updated_at: ml.updatedAt,
          updated_by: ml.updatedBy,
        })),
        { onConflict: 'month_key' }
      );
    }
  }

  // Day closures (per date+branch). Tolerant if table not yet created.
  if (!same(prev.dayClosures ?? {}, next.dayClosures ?? {})) {
    const prevDc = prev.dayClosures ?? {};
    const nextDc = next.dayClosures ?? {};
    const changed = Object.entries(nextDc).filter(([k, v]) => !same(prevDc[k], v));
    if (changed.length > 0) {
      try {
        const { error } = await supabase.from('washdoor_attendance_day_closures').upsert(
          changed.map(([k, v]) => ({
            closure_key: k,
            work_date: v.date,
            branch_id: v.branchId || '',
            closed: v.closed,
            closed_at: v.closedAt,
            closed_by: v.closedBy,
            reason: v.reason ?? '',
          })),
          { onConflict: 'closure_key' }
        );
        if (error && !isMissingTableErr(error)) console.warn('[Supabase] upsert day closures failed:', error.message);
      } catch (err) {
        console.warn('[Supabase] upsert day closures error:', err);
      }
    }
  }

  // Payroll sync markers
  if (!same(prev.payroll, next.payroll)) {
    const changedSyncs = Object.entries(next.payroll).filter(([mk, ts]) => prev.payroll[mk] !== ts);
    if (changedSyncs.length > 0) {
      await supabase.from('washdoor_attendance_payroll_syncs').upsert(
        changedSyncs.map(([mk, ts]) => ({
          month_key: mk,
          matched_employees: next.employees.length,
          synced_at_label: ts,
        })),
        { onConflict: 'month_key' }
      );
    }
  }

  await syncRowsById('washdoor_attendance_notification_templates', prev.templates, next.templates, t => ({
    id: t.id,
    event_name: t.event,
    channel: t.channel,
    recipient: t.recipient,
    subject: t.subject,
    body: t.body,
  }));

  await syncRowsById('washdoor_attendance_notification_logs', prev.notificationLogs, next.notificationLogs, n => ({
    id: n.id,
    sent_at: n.at,
    event_name: n.event,
    channel: n.channel,
    recipient: n.recipient,
    target: n.target,
    message: n.message,
    status: n.status,
  }));

  // Activity logs: insert only newly prepended entries
  const prevLogIds = new Set(prev.logs.map(l => l.id));
  const newLogs = next.logs.filter(l => !prevLogIds.has(l.id));
  if (newLogs.length > 0) {
    await supabase.from('washdoor_attendance_activity_logs').upsert(
      newLogs.map(l => ({
        id: l.id,
        logged_at: l.at,
        actor: l.actor,
        category: l.category,
        summary: l.text,
        old_value: l.oldValue ?? null,
        new_value: l.newValue ?? null,
        reason: l.reason ?? null,
      })),
      { onConflict: 'id' }
    );
  }
}

export function syncAttendanceDbToSupabase(prev: AttendanceDb, next: AttendanceDb): Promise<void> {
  attQueue = attQueue
    .then(() => syncAttendanceDbInternal(prev, next))
    .catch(err => console.warn('[Supabase] syncAttendanceDb error:', err));
  return attQueue;
}

/* ---------- Payroll Supabase Sync ---------- */
let payQueue: Promise<void> = Promise.resolve();
let payFetchInFlight: Promise<{ db: PayrollDb; synced: boolean }> | null = null;

export function fetchPayrollDbFromSupabase(
  fallback: PayrollDb
): Promise<{ db: PayrollDb; synced: boolean }> {
  if (payFetchInFlight) return payFetchInFlight;
  const run = fetchPayrollDbInternal(fallback).finally(() => {
    payFetchInFlight = null;
  });
  payFetchInFlight = run;
  return run;
}

async function fetchPayrollDbInternal(
  fallback: PayrollDb
): Promise<{ db: PayrollDb; synced: boolean }> {
  if (!isSupabaseConfigured()) return { db: fallback, synced: false };

  try {
    const [
      branchesRes,
      empsRes,
      profilesRes,
      rulesRes,
      periodsRes,
      workRes,
      adjRes,
      snapsRes,
      paymentsRes,
      logsRes,
    ] = await Promise.all([
      supabase.from('washdoor_branches').select('*').order('name'),
      supabase.from('washdoor_employees').select('*').order('code'),
      supabase.from('washdoor_employee_profiles').select('*'),
      supabase.from('washdoor_payroll_rules').select('*').eq('id', 'default').maybeSingle(),
      supabase.from('washdoor_payroll_periods').select('*').order('start_date'),
      supabase.from('washdoor_payroll_work_entries').select('*'),
      supabase.from('washdoor_payroll_adjustments').select('*'),
      supabase.from('washdoor_payroll_snapshots').select('*'),
      supabase.from('washdoor_payroll_payments').select('*').order('paid_date', { ascending: false }),
      supabase.from('washdoor_payroll_activity_logs').select('*').order('ts_ms', { ascending: false }).limit(500),
    ]);

    const firstErr =
      branchesRes.error || empsRes.error || rulesRes.error || periodsRes.error || workRes.error;
    if (firstErr) {
      if (!isMissingTableErr(firstErr)) {
        console.warn('[Supabase] fetchPayrollDb failed:', firstErr.message);
      }
      return { db: fallback, synced: false };
    }

    const dbBranches = (branchesRes.data ?? []).map(r => ({ id: String(r.id), name: String(r.name) }));
    const branchNameById = new Map(dbBranches.map(b => [b.id, b.name]));
    const profileByEmpId = new Map((profilesRes.data ?? []).map(p => [String(p.emp_id), p]));

    const dbEmps: PayrollEmployee[] = (empsRes.data ?? []).map(r => {
      const id = String(r.id);
      const p = profileByEmpId.get(id);
      const statutory = Boolean(r.statutory_enabled);
      const baseProf = defaultProfile(statutory);
      const profile: EProfile = p
        ? {
            mobile: String(p.mobile ?? ''),
            email: String(p.email ?? ''),
            dob: p.dob ? String(p.dob) : '',
            address: String(p.address ?? ''),
            refName: String(p.ref_name ?? ''),
            refContact: String(p.ref_contact ?? ''),
            emergencyName: String(p.emergency_name ?? ''),
            emergencyContact: String(p.emergency_contact ?? ''),
            payMode: String(p.pay_mode || 'Bank Transfer'),
            divisor: num(p.divisor, 30),
            workHistory: String(p.work_history ?? ''),
            pfApplicable: p.pf_applicable ? 'Yes' : 'No',
            pfUan: String(p.pf_uan ?? ''),
            pfMemberId: String(p.pf_member_id ?? ''),
            esiApplicable: p.esi_applicable ? 'Yes' : 'No',
            esiNumber: String(p.esi_number ?? ''),
            bankName: String(p.bank_name ?? ''),
            accountHolder: String(p.account_holder ?? ''),
            accountNo: String(p.account_no ?? ''),
            ifsc: String(p.ifsc ?? ''),
            bankBranch: String(p.bank_branch ?? ''),
            upiApp: String(p.upi_app ?? ''),
            upiId: String(p.upi_id ?? ''),
            upiMobile: String(p.upi_mobile ?? ''),
            docs: {
              idProof: String(p.doc_id_proof_path ?? ''),
              addressProof: String(p.doc_address_proof_path ?? ''),
              photo: String(p.doc_photo_path ?? ''),
              resume: String(p.doc_resume_path ?? ''),
            },
          }
        : baseProf;
      const status = (r.status as EStatus) || 'Active';
      return {
        id,
        code: String(r.code),
        name: String(r.name),
        branch: branchNameById.get(String(r.branch_id)) ?? dbBranches[0]?.name ?? 'Main Branch',
        department: String(r.department ?? ''),
        model: (r.pay_model as Model) || 'monthly',
        rate: num(r.salary_rate, 0),
        otRate: num(r.ot_rate, 0),
        allowance: num(r.default_allowance, 0),
        statutory,
        notes: String(r.notes ?? ''),
        shift: r.shift_id ? String(r.shift_id) : '',
        active: status === 'Active',
        joined: r.joined_date ? String(r.joined_date) : undefined,
        status,
        profile,
      };
    });

    // If Payroll periods haven't been seeded in Supabase yet, seed them now (reusing existing employees if Attendance seeded first)
    if ((periodsRes.data?.length ?? 0) === 0 && fallback.periods.length > 0) {
      let seededDb = fallback;
      if (dbEmps.length > 0) {
        const idMap = new Map<string, string>();
        for (const fe of fallback.employees) {
          const match = dbEmps.find(de => de.name.trim().toLowerCase() === fe.name.trim().toLowerCase());
          if (match) idMap.set(fe.id, match.id);
        }
        const mapEmpId = (oldId: string) => idMap.get(oldId) ?? oldId;
        const mergedEmps = dbEmps.map(de => {
          const fe = fallback.employees.find(x => x.name.trim().toLowerCase() === de.name.trim().toLowerCase());
          if (!fe) return de;
          return {
            ...de,
            model: de.rate > 0 ? de.model : fe.model,
            rate: de.rate > 0 ? de.rate : fe.rate,
            otRate: de.otRate > 0 ? de.otRate : fe.otRate,
            allowance: de.allowance > 0 ? de.allowance : fe.allowance,
            statutory: de.statutory || fe.statutory,
            department: de.department || fe.department,
            profile: de.profile?.mobile ? de.profile : fe.profile,
          };
        });
        const remapKey = (key: string) => {
          const [pid, eid] = key.split(':');
          return `${pid}:${mapEmpId(eid ?? '')}`;
        };
        seededDb = {
          ...fallback,
          branches: dbBranches.length ? dbBranches.map(b => b.name) : fallback.branches,
          employees: mergedEmps,
          work: Object.fromEntries(Object.entries(fallback.work).map(([kk, val]) => [remapKey(kk), val])),
          adj: Object.fromEntries(Object.entries(fallback.adj).map(([kk, val]) => [remapKey(kk), val])),
          payments: fallback.payments.map(pm => ({ ...pm, empId: mapEmpId(pm.empId) })),
          periods: fallback.periods.map(pr => ({
            ...pr,
            snapshot: pr.snapshot?.map(row => ({ ...row, empId: mapEmpId(row.empId) })),
          })),
        };
      }
      const emptyBase: PayrollDb = {
        branches: dbBranches.map(b => b.name),
        employees: dbEmps,
        periods: [],
        activeId: '',
        work: {},
        adj: {},
        payments: [],
        rules: fallback.rules,
        logs: [],
      };
      await syncPayrollDbInternal(emptyBase, seededDb);
      return { db: seededDb, synced: true };
    }

    const rRow = rulesRes.data;
    const rules: Rules = rRow
      ? {
          monthDays: num(rRow.month_days, fallback.rules.monthDays),
          weekDays: num(rRow.week_days, fallback.rules.weekDays),
          hoursPerDay: num(rRow.hours_per_day, fallback.rules.hoursPerDay),
          otMultiplier: num(rRow.ot_multiplier, fallback.rules.otMultiplier),
          pfPct: num(rRow.pf_pct, fallback.rules.pfPct),
          esiPct: num(rRow.esi_pct, fallback.rules.esiPct),
        }
      : fallback.rules;

    const snapsByPeriod = new Map<string, Row[]>();
    for (const s of snapsRes.data ?? []) {
      const pid = String(s.period_id);
      const list = snapsByPeriod.get(pid) ?? [];
      list.push({
        empId: String(s.emp_id),
        code: String(s.emp_code),
        name: String(s.emp_name),
        branch: String(s.branch_name),
        model: (s.pay_model as Model) || 'monthly',
        rate: num(s.rate),
        otRate: num(s.ot_rate),
        work: {
          present: num(s.present_days),
          absent: num(s.absent_days),
          paid: num(s.paid_absence_days),
          hours: num(s.hours_worked),
          units: num(s.crm_units),
        },
        base: num(s.base_pay),
        otHours: num(s.ot_hours),
        ot: num(s.ot_pay),
        bonus: num(s.bonus),
        allowance: num(s.allowance),
        gross: num(s.gross_pay),
        statutory: num(s.statutory_deduction),
        advance: num(s.advance_deduction),
        other: num(s.other_deduction),
        deductions: num(s.total_deductions),
        net: num(s.net_pay),
        paid: 0,
        outstanding: num(s.net_pay),
      });
      snapsByPeriod.set(pid, list);
    }

    const periods: Period[] = (periodsRes.data ?? []).map(p => {
      const id = String(p.id);
      const snap = snapsByPeriod.get(id);
      return {
        id,
        start: String(p.start_date),
        end: String(p.end_date),
        status: (p.status as Period['status']) || 'Open',
        finalizedAt: p.finalized_at ? String(p.finalized_at) : undefined,
        snapshot: snap && snap.length > 0 ? snap : undefined,
      };
    });

    const work: Record<string, Work> = {};
    for (const w of workRes.data ?? []) {
      work[`${w.period_id}:${w.emp_id}`] = {
        present: num(w.present_days),
        absent: num(w.absent_days),
        paid: num(w.paid_absence_days),
        hours: num(w.hours_worked),
        units: num(w.crm_units),
        src: {
          present: num(w.src_present_days),
          absent: num(w.src_absent_days),
          paid: num(w.src_paid_absence_days),
          hours: num(w.src_hours_worked),
          units: num(w.src_crm_units),
        },
      };
    }

    const adj: Record<string, Adj> = {};
    for (const a of adjRes.data ?? []) {
      adj[`${a.period_id}:${a.emp_id}`] = {
        otHours: num(a.ot_hours),
        bonus: num(a.bonus),
        allowance: a.allowance_override === null || a.allowance_override === undefined ? null : num(a.allowance_override),
        advance: num(a.advance),
        other: num(a.other_deduction),
      };
    }

    const payments: Payment[] = (paymentsRes.data ?? []).map(pm => ({
      id: String(pm.id),
      periodId: String(pm.period_id),
      empId: String(pm.emp_id),
      amount: num(pm.amount),
      method: String(pm.method),
      date: String(pm.paid_date),
      ref: String(pm.reference_no ?? ''),
    }));

    const logs: PayrollLog[] = (logsRes.data ?? []).map(l => ({
      id: String(l.id),
      ts: num(l.ts_ms, Date.now()),
      kind: (l.kind as Kind) || 'activity',
      text: String(l.summary ?? ''),
    }));

    const activeId =
      (rRow?.active_period_id && periods.some(p => p.id === String(rRow.active_period_id))
        ? String(rRow.active_period_id)
        : periods[periods.length - 1]?.id) || fallback.activeId;

    return {
      db: {
        branches: dbBranches.length ? dbBranches.map(b => b.name) : fallback.branches,
        employees: dbEmps,
        periods: periods.length ? periods : fallback.periods,
        activeId,
        work,
        adj,
        payments,
        rules,
        logs,
      },
      synced: true,
    };
  } catch (err) {
    console.warn('[Supabase] fetchPayrollDb error:', err);
    return { db: fallback, synced: false };
  }
}

async function syncPayrollDbInternal(prev: PayrollDb, next: PayrollDb): Promise<void> {
  if (!isSupabaseConfigured()) return;

  // 0. Delete removed payments first so ON DELETE RESTRICT on employees/periods never blocks cleanup
  const nextPayIds = new Set(next.payments.map(pm => pm.id));
  const removedPayments = prev.payments.filter(pm => !nextPayIds.has(pm.id)).map(pm => pm.id);
  if (removedPayments.length > 0) {
    const { error } = await supabase.from('washdoor_payroll_payments').delete().in('id', removedPayments);
    if (error) console.warn('[Supabase] delete washdoor_payroll_payments failed:', error.message);
  }

  // 1. Branches (string[] -> washdoor_branches)
  const { data: existingBranches } = await supabase.from('washdoor_branches').select('id,name');
  const knownBranches = [...(existingBranches ?? []).map(b => ({ id: String(b.id), name: String(b.name) }))];
  const newBranches = next.branches.filter(
    name => !knownBranches.some(b => b.name.trim().toLowerCase() === name.trim().toLowerCase())
  );
  if (newBranches.length > 0) {
    const toInsert = newBranches.map(name => ({ id: `b-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name }));
    const { data: inserted } = await supabase.from('washdoor_branches').upsert(toInsert, { onConflict: 'name' }).select('id,name');
    for (const row of inserted ?? toInsert) {
      knownBranches.push({ id: String(row.id), name: String(row.name) });
    }
  }

  // 2. Employees + Profiles
  const prevEmpMap = new Map(prev.employees.map(e => [e.id, e]));
  const nextEmpIds = new Set(next.employees.map(e => e.id));
  const removedEmps = prev.employees.filter(e => !nextEmpIds.has(e.id)).map(e => e.id);
  const changedEmps = next.employees.filter(e => {
    const old = prevEmpMap.get(e.id);
    return !old || !same(old, e);
  });

  if (removedEmps.length > 0) {
    await supabase.from('washdoor_employees').delete().in('id', removedEmps);
  }
  if (changedEmps.length > 0) {
    const empRows = changedEmps.map(e => ({
      id: e.id,
      code: e.code,
      name: e.name,
      branch_id: branchIdByName(knownBranches, e.branch),
      shift_id: e.shift || null,
      department: e.department ?? '',
      status: e.status ?? (e.active === false ? 'Inactive' : 'Active'),
      joined_date: toPgDate(e.joined) ?? new Date().toISOString().slice(0, 10),
      pay_model: e.model,
      salary_rate: e.rate,
      ot_rate: e.otRate,
      default_allowance: e.allowance,
      statutory_enabled: e.statutory,
      notes: e.notes ?? '',
    }));
    const { error: empErr } = await supabase.from('washdoor_employees').upsert(empRows, { onConflict: 'id' });
    if (empErr) console.warn('[Supabase] upsert employees failed:', empErr.message);

    const profileRows = changedEmps
      .filter(e => e.profile)
      .map(e => {
        const p = e.profile as EProfile;
        return {
          emp_id: e.id,
          mobile: p.mobile ?? '',
          email: p.email ?? '',
          dob: toPgDate(p.dob),
          address: p.address ?? '',
          ref_name: p.refName ?? '',
          ref_contact: p.refContact ?? '',
          emergency_name: p.emergencyName ?? '',
          emergency_contact: p.emergencyContact ?? '',
          pay_mode: p.payMode || 'Bank Transfer',
          divisor: p.divisor || 30,
          work_history: p.workHistory ?? '',
          pf_applicable: p.pfApplicable === 'Yes',
          pf_uan: p.pfUan ?? '',
          pf_member_id: p.pfMemberId ?? '',
          esi_applicable: p.esiApplicable === 'Yes',
          esi_number: p.esiNumber ?? '',
          bank_name: p.bankName ?? '',
          account_holder: p.accountHolder ?? '',
          account_no: p.accountNo ?? '',
          ifsc: p.ifsc ?? '',
          bank_branch: p.bankBranch ?? '',
          upi_app: p.upiApp ?? '',
          upi_id: p.upiId ?? '',
          upi_mobile: p.upiMobile ?? '',
          doc_id_proof_path: p.docs?.idProof ?? '',
          doc_address_proof_path: p.docs?.addressProof ?? '',
          doc_photo_path: p.docs?.photo ?? '',
          doc_resume_path: p.docs?.resume ?? '',
        };
      });
    if (profileRows.length > 0) {
      const { error: profErr } = await supabase.from('washdoor_employee_profiles').upsert(profileRows, { onConflict: 'emp_id' });
      if (profErr) console.warn('[Supabase] upsert employee_profiles failed:', profErr.message);
    }
  }

  // 3. Rules & active period pointer
  if (!same(prev.rules, next.rules) || prev.activeId !== next.activeId) {
    await supabase.from('washdoor_payroll_rules').upsert({
      id: 'default',
      month_days: next.rules.monthDays,
      week_days: next.rules.weekDays,
      hours_per_day: next.rules.hoursPerDay,
      ot_multiplier: next.rules.otMultiplier,
      pf_pct: next.rules.pfPct,
      esi_pct: next.rules.esiPct,
      active_period_id: next.activeId || null,
    });
  }

  // 4. Periods + Finalized Snapshots
  await syncRowsById('washdoor_payroll_periods', prev.periods, next.periods, p => ({
    id: p.id,
    start_date: p.start,
    end_date: p.end,
    status: p.status,
    finalized_at: p.finalizedAt ?? null,
  }));

  const prevPeriodById = new Map(prev.periods.map(p => [p.id, p]));
  for (const p of next.periods) {
    const oldP = prevPeriodById.get(p.id);
    if (same(oldP?.snapshot, p.snapshot)) continue;
    if (!p.snapshot || p.snapshot.length === 0) {
      await supabase.from('washdoor_payroll_snapshots').delete().eq('period_id', p.id);
    } else {
      await supabase.from('washdoor_payroll_snapshots').upsert(
        p.snapshot.map(r => ({
          period_id: p.id,
          emp_id: r.empId,
          emp_code: r.code,
          emp_name: r.name,
          branch_name: r.branch,
          pay_model: r.model,
          rate: r.rate,
          ot_rate: r.otRate,
          present_days: r.work.present,
          absent_days: r.work.absent,
          paid_absence_days: r.work.paid,
          hours_worked: r.work.hours,
          crm_units: r.work.units,
          base_pay: r.base,
          ot_hours: r.otHours,
          ot_pay: r.ot,
          bonus: r.bonus,
          allowance: r.allowance,
          gross_pay: r.gross,
          statutory_deduction: r.statutory,
          advance_deduction: r.advance,
          other_deduction: r.other,
          total_deductions: r.deductions,
          net_pay: r.net,
        })),
        { onConflict: 'period_id,emp_id' }
      );
    }
  }

  // 5. Work & Adjustments
  await syncCompositeMap('washdoor_payroll_work_entries', prev.work, next.work, (periodId, empId, w) => ({
    period_id: periodId,
    emp_id: empId,
    present_days: w.present,
    absent_days: w.absent,
    paid_absence_days: w.paid,
    hours_worked: w.hours,
    crm_units: w.units,
    src_present_days: w.src.present,
    src_absent_days: w.src.absent,
    src_paid_absence_days: w.src.paid,
    src_hours_worked: w.src.hours,
    src_crm_units: w.src.units,
  }));

  await syncCompositeMap('washdoor_payroll_adjustments', prev.adj, next.adj, (periodId, empId, a) => ({
    period_id: periodId,
    emp_id: empId,
    ot_hours: a.otHours,
    bonus: a.bonus,
    allowance_override: a.allowance,
    advance: a.advance,
    other_deduction: a.other,
  }));

  // 6. Payments (insert/update new or changed payments; removals handled in step 0)
  const prevPayMap = new Map(prev.payments.map(pm => [pm.id, pm]));
  const changedPayments = next.payments.filter(pm => {
    const old = prevPayMap.get(pm.id);
    return !old || !same(old, pm);
  });
  if (changedPayments.length > 0) {
    const { error } = await supabase.from('washdoor_payroll_payments').upsert(
      changedPayments.map(pm => ({
        id: pm.id,
        period_id: pm.periodId,
        emp_id: pm.empId,
        amount: pm.amount,
        method: pm.method,
        paid_date: pm.date,
        reference_no: pm.ref,
      })),
      { onConflict: 'id' }
    );
    if (error) console.warn('[Supabase] upsert washdoor_payroll_payments failed:', error.message);
  }

  // 7. Payroll logs (insert newly added entries)
  const prevLogIds = new Set(prev.logs.map(l => l.id));
  const newLogs = next.logs.filter(l => !prevLogIds.has(l.id));
  if (newLogs.length > 0) {
    await supabase.from('washdoor_payroll_activity_logs').upsert(
      newLogs.map(l => ({
        id: l.id,
        kind: l.kind,
        summary: l.text,
        ts_ms: l.ts,
      })),
      { onConflict: 'id' }
    );
  }
}

export function syncPayrollDbToSupabase(prev: PayrollDb, next: PayrollDb): Promise<void> {
  payQueue = payQueue
    .then(() => syncPayrollDbInternal(prev, next))
    .catch(err => console.warn('[Supabase] syncPayrollDb error:', err));
  return payQueue;
}
