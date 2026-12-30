import type { AttendanceDb } from '../attendance/attendance.types';
import { summary as attendanceSummary } from '../attendance/attendanceEngine.ts';
import type {
  Adj,
  Model,
  PayrollDb as Db,
  PayrollEmployee as Employee,
  Period,
  Row,
  Rules,
  Work,
  WorkVals,
} from './payroll.types';

export const ZW: WorkVals = { present: 0, absent: 0, paid: 0, hours: 0, units: 0 };
export const ZA: Adj = { otHours: 0, bonus: 0, allowance: null, advance: 0, other: 0 };
export const WORK_FIELDS: [keyof WorkVals, string][] = [
  ['present', 'Present days'],
  ['absent', 'Absent days'],
  ['paid', 'Paid absence days'],
  ['hours', 'Hours worked'],
  ['units', 'CRM work units'],
];

export const r2 = (n: number): number => Math.round(n * 100) / 100;
export const workKey = (pid: string, eid: string): string => `${pid}:${eid}`;

export interface DivisorMeta {
  divisor: number;
  label: string;
  perUnit: number;
  unitSuffix: string;
}

/** Employee-specific week divisor wins for weekly model; month divisor is always from Pay Rules. */
export function getDivisorMeta(e: Employee, R: Rules): DivisorMeta {
  const monthDiv = Math.max(1, R.monthDays);
  const weekDiv = Math.max(1, e.profile?.weekWorkingDaysDivisor || R.weekDays);
  if (e.model === 'monthly') {
    return { divisor: monthDiv, label: `÷ ${monthDiv}`, perUnit: r2(e.rate / monthDiv), unitSuffix: '/d' };
  }
  if (e.model === 'weekly') {
    return { divisor: weekDiv, label: `÷ ${weekDiv}`, perUnit: r2(e.rate / weekDiv), unitSuffix: '/d' };
  }
  if (e.model === 'daily') {
    return { divisor: 1, label: '1 day', perUnit: r2(e.rate), unitSuffix: '/d' };
  }
  if (e.model === 'hourly') {
    return { divisor: 0, label: '1 hr', perUnit: r2(e.rate), unitSuffix: '/hr' };
  }
  if (e.model === 'garment' || e.model === 'delivery') {
    return { divisor: 0, label: '1 unit', perUnit: r2(e.rate), unitSuffix: '/u' };
  }
  return { divisor: 0, label: 'Fixed', perUnit: r2(e.rate), unitSuffix: '' };
}

/** Auto-calculates absent days from the configured divisor for monthly and weekly models. Paid absence applies to monthly only. */
export function autoComputeAbsent(
  model: Model,
  present: number,
  paid: number,
  R: Rules,
  fallbackAbsent = 0,
  employeeWeekDivisor?: number
): number {
  if (model !== 'monthly' && model !== 'weekly') {
    return Math.max(0, r2(fallbackAbsent));
  }
  const effectivePaid = model === 'monthly' ? Math.max(0, paid) : 0;
  if (present <= 0 && effectivePaid <= 0) {
    return Math.max(0, r2(fallbackAbsent));
  }
  const monthDiv = Math.max(1, R.monthDays);
  const weekDiv = Math.max(1, employeeWeekDivisor || R.weekDays);
  const expected = model === 'weekly' ? weekDiv : monthDiv;
  return Math.max(0, r2(expected - present - effectivePaid));
}

/** Statutory %: employee-specific PF/ESI % override > Pay Rules default. */
export function getStatutoryPct(e: Employee, R: Rules): number {
  const hasPf = e.profile ? e.profile.pfApplicable === 'Yes' : e.statutory;
  const hasEsi = e.profile ? e.profile.esiApplicable === 'Yes' : e.statutory;
  if (!hasPf && !hasEsi && !e.statutory) return 0;
  const pfPct = hasPf ? (e.profile?.pfPercent ?? R.pfPct) : 0;
  const esiPct = hasEsi ? (e.profile?.esiPercent ?? R.esiPct) : 0;
  return r2(pfPct + esiPct);
}

/** Calculates a single employee's payroll row. Paid absence applies only to monthly salary. */
export function calcRow(db: Db, p: Period, e: Employee): Row {
  const w = db.work[workKey(p.id, e.id)];
  const a = db.adj[workKey(p.id, e.id)] ?? ZA;
  const R = db.rules;
  const monthDiv = Math.max(1, R.monthDays);
  const weekDiv = Math.max(1, e.profile?.weekWorkingDaysDivisor || R.weekDays);
  const hoursPerDay = Math.max(1, R.hoursPerDay);

  const v: WorkVals = w
    ? {
      present: Math.max(0, w.present),
      absent: Math.max(0, w.absent),
      paid: e.model === 'monthly' ? Math.max(0, w.paid) : 0,
      hours: Math.max(0, w.hours),
      units: Math.max(0, w.units),
    }
    : ZW;

  // Only monthly employees use Paid absence; all other models pay strictly by worked days/hours/units or fixed rate.
  const effectiveMonthlyDays = Math.max(0, Math.min(monthDiv, v.present + v.paid));
  const effectiveWeeklyDays = Math.max(0, v.present);
  const effectiveDailyDays = Math.max(0, v.present);
  const effectiveHours = v.hours > 0 ? v.hours : Math.max(0, v.present) * hoursPerDay;

  let computedBase: number;
  if (e.model === 'monthly') computedBase = (e.rate / monthDiv) * effectiveMonthlyDays;
  else if (e.model === 'weekly') computedBase = (e.rate / weekDiv) * effectiveWeeklyDays;
  else if (e.model === 'daily') computedBase = e.rate * effectiveDailyDays;
  else if (e.model === 'hourly') computedBase = e.rate * effectiveHours;
  else if (e.model === 'contract') computedBase = e.rate;
  else computedBase = e.rate * v.units;
  const base = r2(
    a.baseOverride !== null && a.baseOverride !== undefined ? Math.max(0, a.baseOverride) : computedBase
  );

  const otHours = Math.max(0, a.otHours);
  const otMultiplier = e.profile?.otMultiplier ?? R.otMultiplier;
  let ot: number;
  if (e.otRate > 0) {
    ot = r2(otHours * e.otRate);
  } else {
    const hourlyBase = e.model === 'hourly'
      ? e.rate
      : e.model === 'daily'
        ? e.rate / hoursPerDay
        : e.model === 'weekly'
          ? e.rate / (weekDiv * hoursPerDay)
          : e.rate / (monthDiv * hoursPerDay);
    ot = r2(otHours * hourlyBase * otMultiplier);
  }
  const bonus = Math.max(0, a.bonus);
  const allowance = Math.max(0, a.allowance ?? e.allowance);
  const gross = r2(base + ot + bonus + allowance);

  const hasPf = e.profile ? e.profile.pfApplicable === 'Yes' : e.statutory;
  const hasEsi = e.profile ? e.profile.esiApplicable === 'Yes' : e.statutory;
  const pfPct = hasPf ? (e.profile?.pfPercent ?? R.pfPct) : 0;
  const esiPct = hasEsi ? (e.profile?.esiPercent ?? R.esiPct) : 0;
  const pfDeduction = pfPct > 0 ? r2((base * pfPct) / 100) : 0;
  const esiDeduction = esiPct > 0 ? r2((base * esiPct) / 100) : 0;
  const statPct = r2(pfPct + esiPct);
  const computedStatutory = statPct > 0 ? r2((base * statPct) / 100) : 0;
  const statutory = r2(
    a.statutoryOverride !== null && a.statutoryOverride !== undefined
      ? Math.max(0, a.statutoryOverride)
      : computedStatutory
  );
  const advance = Math.max(0, a.advance);
  const other = Math.max(0, a.other);
  const deductions = r2(statutory + advance + other);
  const net = r2(
    a.netOverride !== null && a.netOverride !== undefined
      ? Math.max(0, a.netOverride)
      : Math.max(0, gross - deductions)
  );

  return {
    empId: e.id,
    code: e.code,
    name: e.name,
    branch: e.branch,
    model: e.model,
    rate: e.rate,
    otRate: e.otRate,
    work: v,
    base,
    otHours,
    ot,
    bonus,
    allowance,
    gross,
    pfDeduction,
    esiDeduction,
    statutory,
    advance,
    other,
    deductions,
    net,
    paid: 0,
    outstanding: net,
  };
}

/** Formats the step-by-step Base salary calculation formula for any pay model. */
export function formatBaseCalculationStep(
  row: Pick<Row, 'model' | 'rate' | 'work' | 'base'>,
  rules: Rules,
  employee?: Employee | { profile: Employee['profile'] },
  baseOverride?: number | null
): string {
  const fmtMoney = (n: number): string => `\u20B9${r2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const monthDiv = Math.max(1, rules.monthDays || 26);
  const weekDiv = Math.max(1, employee?.profile?.weekWorkingDaysDivisor || rules.weekDays || 6);
  const hoursPerDay = Math.max(1, rules.hoursPerDay || 8);
  const present = Math.max(0, row.work.present);
  const paid = row.model === 'monthly' ? Math.max(0, row.work.paid) : 0;
  const hours = Math.max(0, row.work.hours);
  const units = Math.max(0, row.work.units);

  let formulaText: string;
  if (row.model === 'monthly') {
    const paidDays = r2(Math.min(monthDiv, present + paid));
    const perDay = r2(row.rate / monthDiv);
    const calc = r2((row.rate / monthDiv) * paidDays);
    formulaText = `Monthly: (${fmtMoney(row.rate)} ÷ ${monthDiv} = ${fmtMoney(perDay)}/d) × min(${monthDiv}, ${present} present + ${paid} paid abs. = ${paidDays}) = ${fmtMoney(calc)}`;
  } else if (row.model === 'weekly') {
    const perDay = r2(row.rate / weekDiv);
    const calc = r2((row.rate / weekDiv) * present);
    formulaText = `Weekly: (${fmtMoney(row.rate)} ÷ ${weekDiv} = ${fmtMoney(perDay)}/d) × ${present} present = ${fmtMoney(calc)}`;
  } else if (row.model === 'daily') {
    const calc = r2(row.rate * present);
    formulaText = `Daily: ${fmtMoney(row.rate)}/day × ${present} present = ${fmtMoney(calc)}`;
  } else if (row.model === 'hourly') {
    const effHrs = hours > 0 ? hours : r2(present * hoursPerDay);
    const calc = r2(row.rate * effHrs);
    const hrsNote = hours > 0 ? `${effHrs} hrs` : `${present} present × ${hoursPerDay}h = ${effHrs} hrs`;
    formulaText = `Hourly: ${fmtMoney(row.rate)}/hr × (${hrsNote}) = ${fmtMoney(calc)}`;
  } else if (row.model === 'garment') {
    formulaText = `Garment-based: ${fmtMoney(row.rate)}/garment × ${units} pcs = ${fmtMoney(r2(row.rate * units))}`;
  } else if (row.model === 'delivery') {
    formulaText = `Delivery-based: ${fmtMoney(row.rate)}/delivery × ${units} del = ${fmtMoney(r2(row.rate * units))}`;
  } else {
    formulaText = `Contract: Fixed ${fmtMoney(row.rate)}`;
  }

  if (baseOverride !== null && baseOverride !== undefined) {
    return `Manual base override: ${fmtMoney(baseOverride)} (${formulaText})`;
  }
  return formulaText;
}

/** Returns true when the Attendance dataset contains records or leaves overlapping the payroll period. */
export function hasAttendanceForPeriod(att: AttendanceDb, p: Period): boolean {
  return (
    att.records.some(r => r.date >= p.start && r.date <= p.end) ||
    att.leaves.some(l => l.from <= p.end && l.to >= p.start)
  );
}

/** Imports Present, Half-day, Paid Leave, Absent, Worked Hours, CRM Units, and Approved OT into Payroll. */
export function syncWorkFromAttendance(
  db: Db,
  p: Period,
  att: AttendanceDb,
  options: { preserveManualOverrides?: boolean; crmUnitsByEmpId?: Record<string, number> } = {}
): { work: Record<string, Work>; adj: Record<string, Adj>; matched: number; updated: number } {
  const work = { ...db.work };
  const adj = { ...db.adj };
  const hoursPerDay = Math.max(1, db.rules.hoursPerDay || 8);
  let matched = 0;
  let updated = 0;

  db.employees.forEach(e => {
    const ae = att.employees.find(x => x.name.trim().toLowerCase() === e.name.trim().toLowerCase());
    if (!ae) return;
    matched++;

    const kk = workKey(p.id, e.id);
    const old = db.work[kk];
    const isOverridden = Boolean(old && WORK_FIELDS.some(([f]) => old[f] !== old.src[f]));
    if (options.preserveManualOverrides && isOverridden) return;

    const s = attendanceSummary(att, ae, p.start, p.end);
    const present = r2(s.present + s.halfDays * 0.5);
    const paid = e.model === 'monthly' ? r2(s.paidLeave) : 0;
    const absent = r2(s.absent + s.unpaidLeave);
    const hours = s.worked > 0 ? r2(s.worked / 60) : r2((present + paid) * hoursPerDay);
    const crmUnits = options.crmUnitsByEmpId?.[e.id];
    const units = crmUnits !== undefined && crmUnits !== null ? Math.max(0, crmUnits) : (old?.units ?? 0);

    const v: WorkVals = { present, absent, paid, hours, units };
    const nextWork: Work = {
      ...v,
      src: { ...v, units: crmUnits !== undefined && crmUnits !== null ? units : (old?.src.units ?? units) },
    };
    const changed =
      !old ||
      old.present !== nextWork.present ||
      old.absent !== nextWork.absent ||
      old.paid !== nextWork.paid ||
      old.hours !== nextWork.hours ||
      old.units !== nextWork.units;

    work[kk] = nextWork;
    if (changed) updated++;

    const otHours = r2(s.otApproved / 60);
    if (otHours > 0) {
      const oldAdj = adj[kk] ?? ZA;
      if (oldAdj.otHours === 0) {
        adj[kk] = { ...oldAdj, otHours };
      }
    }
  });

  return { work, adj, matched, updated };
}
