import type {
  Adj,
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
} from '../features/payroll/payroll.types.ts';
import { calcRow, r2, workKey } from '../features/payroll/payrollCalc.ts';

function toModel(salaryType?: string): Model {
  const norm = (salaryType ?? '').trim().toLowerCase();
  if (norm === 'weekly') return 'weekly';
  if (norm === 'daily') return 'daily';
  if (norm === 'hourly') return 'hourly';
  if (norm === 'garment' || norm === 'garment-based') return 'garment';
  if (norm === 'delivery' || norm === 'delivery-based') return 'delivery';
  if (norm === 'contract') return 'contract';
  return 'monthly';
}
import {
  calculatePeriod,
  getMissingWorkEmployees,
  getPaymentSummary,
  getPayRules,
  getPayrollBreakdown,
  getPayrollDashboard,
  listAdjustments,
  listPayslipPayments,
  listPayslips,
  listPeriods,
  listPayrollActivity,
  listShifts,
  listWorkRecords,
  type EmployeePaymentSummaryResponse,
  type MonthlyRegisterRow,
  type PayAdjustmentResponse,
  type PayPeriodResponse,
  type PayRuleResponse,
  type PayrollActivityLogResponse,
  type PayrollBreakdownResponse,
  type PayrollDashboardResponse,
  type PayslipResponse,
  type SalaryPaymentResponse,
  type ShiftResponse,
  type WorkRecordResponse,
} from './payrollApiService.ts';

export interface HydratedPayrollState {
  db: PayrollDb;
  shifts: ShiftResponse[];
  calculatedRows: Row[];
  payslipIdsByEmpId: Record<string, string>;
  paymentSummaryByEmpId: Record<string, EmployeePaymentSummaryResponse>;
  dashboard: PayrollDashboardResponse | null;
  breakdown: PayrollBreakdownResponse | null;
  missingWorkEmployeeIds: string[];
}

export function extractPayrollError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const apiErr = err as { status?: number; userMessage?: string; message?: string };
    if (apiErr.status === 409 && !apiErr.userMessage) {
      return 'Conflict: period is locked or already has recorded salary payments.';
    }
    if (apiErr.userMessage) return apiErr.userMessage;
    if (apiErr.message) return apiErr.message;
  }
  return fallback;
}

export function createEmptyPayrollState(): HydratedPayrollState {
  return {
    db: {
      branches: [],
      employees: [],
      periods: [],
      activeId: '',
      work: {},
      adj: {},
      payments: [],
      rules: { monthDays: 26, weekDays: 6, hoursPerDay: 8, otMultiplier: 1.5, pfPct: 12, esiPct: 0.75 },
      logs: [],
    },
    shifts: [],
    calculatedRows: [],
    payslipIdsByEmpId: {},
    paymentSummaryByEmpId: {},
    dashboard: null,
    breakdown: null,
    missingWorkEmployeeIds: [],
  };
}

function mapPeriod(dto: PayPeriodResponse): Period {
  return {
    id: dto.id,
    start: dto.startDate,
    end: dto.endDate,
    status: (dto.status ?? '').trim().toLowerCase() === 'finalized' ? 'Finalized' : 'Open',
    finalizedAt: dto.finalizedAt ?? undefined,
  };
}

function mapRules(dto: PayRuleResponse): Rules {
  return {
    monthDays: Number(dto.monthDays),
    weekDays: Number(dto.weekDays),
    hoursPerDay: Number(dto.hoursPerDay),
    otMultiplier: Number(dto.otMultiplier),
    pfPct: Number(dto.pfPercent),
    esiPct: Number(dto.esiPercent),
  };
}

function mapKind(kind?: string): Kind {
  const k = (kind ?? '').trim().toLowerCase();
  if (k.includes('override')) return 'override';
  if (k.includes('change')) return 'change';
  return 'activity';
}

function mapActivityLog(dto: PayrollActivityLogResponse): PayrollLog {
  const parsedTs = dto.createdAt ? Date.parse(dto.createdAt) : NaN;
  return {
    id: dto.id,
    ts: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
    kind: mapKind(dto.kind),
    text: dto.text,
  };
}

function mapWorkRecord(dto: WorkRecordResponse): Work {
  return {
    present: Number(dto.presentDays ?? 0),
    absent: Number(dto.absentDays ?? 0),
    paid: Number(dto.paidDays ?? 0),
    hours: Number(dto.hours ?? 0),
    units: Number(dto.units ?? 0),
    src: {
      present: Number(dto.srcPresentDays ?? 0),
      absent: Number(dto.srcAbsentDays ?? 0),
      paid: Number(dto.srcPaidDays ?? 0),
      hours: Number(dto.srcHours ?? 0),
      units: Number(dto.srcUnits ?? 0),
    },
    overrideReason: dto.overrideReason ?? undefined,
  };
}

function mapAdjustment(dto: PayAdjustmentResponse): Adj {
  return {
    otHours: Number(dto.otHours ?? 0),
    bonus: Number(dto.bonus ?? 0),
    allowance: dto.allowance === null || dto.allowance === undefined ? null : Number(dto.allowance),
    advance: Number(dto.advance ?? 0),
    other: Number(dto.otherDeduction ?? 0),
    baseOverride: dto.baseOverride,
    statutoryOverride: dto.statutoryOverride,
    netOverride: dto.netOverride,
  };
}

export function mapPayslipToRow(
  dto: PayslipResponse,
  paymentSummary?: EmployeePaymentSummaryResponse,
  work?: Work,
): Row {
  const net = r2(Number(dto.netPay ?? 0));
  const paid = r2(Number(paymentSummary?.paidAmount ?? 0));
  const outstanding = paymentSummary
    ? Math.max(0, r2(Number(paymentSummary.outstandingAmount ?? net - paid)))
    : Math.max(0, r2(net - paid));
  return {
    payslipId: dto.id,
    empId: dto.employeeId,
    code: dto.employeeCode,
    name: dto.employeeName,
    branch: dto.branchName || '-',
    model: toModel(dto.model),
    rate: Number(dto.rate ?? 0),
    otRate: 0,
    work: {
      present: work?.present ?? Number(dto.presentDays ?? 0),
      absent: work?.absent ?? Number(dto.absentDays ?? 0),
      paid: work?.paid ?? Number(dto.paidDays ?? 0),
      hours: work?.hours ?? Number(dto.hours ?? 0),
      units: work?.units ?? Number(dto.units ?? 0),
    },
    base: r2(Number(dto.basePay ?? 0)),
    otHours: Number(dto.otHours ?? 0),
    ot: r2(Number(dto.otPay ?? 0)),
    bonus: r2(Number(dto.bonus ?? 0)),
    allowance: r2(Number(dto.allowance ?? 0)),
    gross: r2(Number(dto.grossPay ?? 0)),
    pfDeduction: r2(Number(dto.pfDeduction ?? 0)),
    esiDeduction: r2(Number(dto.esiDeduction ?? 0)),
    statutory: r2(Number(dto.statutoryTotal ?? (Number(dto.pfDeduction ?? 0) + Number(dto.esiDeduction ?? 0)))),
    advance: r2(Number(dto.advance ?? 0)),
    other: r2(Number(dto.otherDeduction ?? 0)),
    deductions: r2(Number(dto.totalDeduction ?? 0)),
    net,
    paid,
    outstanding,
  };
}

export function mapMonthlyRegisterRow(dto: MonthlyRegisterRow): Row {
  return {
    empId: dto.employeeId,
    code: dto.employeeCode,
    name: dto.employeeName,
    branch: dto.branchName || '-',
    model: toModel(dto.model),
    rate: 0,
    otRate: 0,
    work: {
      present: Number(dto.paidDays ?? 0),
      absent: 0,
      paid: Number(dto.paidDays ?? 0),
      hours: Number(dto.hours ?? 0),
      units: Number(dto.units ?? 0),
    },
    base: r2(Number(dto.basePay ?? 0)),
    otHours: Number(dto.otHours ?? 0),
    ot: r2(Number(dto.otPay ?? 0)),
    bonus: r2(Number(dto.bonus ?? 0)),
    allowance: r2(Number(dto.allowance ?? 0)),
    gross: r2(Number(dto.grossPay ?? 0)),
    pfDeduction: r2(Number(dto.pfDeduction ?? 0)),
    esiDeduction: r2(Number(dto.esiDeduction ?? 0)),
    statutory: r2(Number(dto.pfDeduction ?? 0) + Number(dto.esiDeduction ?? 0)),
    advance: r2(Number(dto.advance ?? 0)),
    other: r2(Number(dto.otherDeduction ?? 0)),
    deductions: r2(Number(dto.totalDeduction ?? 0)),
    net: r2(Number(dto.netPay ?? 0)),
    paid: r2(Number(dto.paidAmount ?? 0)),
    outstanding: r2(Number(dto.outstandingAmount ?? 0)),
  };
}

const PAYROLL_CACHE_TTL_MS = 30_000;
let cachedPayrollState: { data: HydratedPayrollState; periodId: string; loadedAt: number } | null = null;
const inFlightPayrollLoads = new Map<string, Promise<HydratedPayrollState>>();

if (typeof window !== 'undefined') {
  window.addEventListener('washdoor:staff-changed', () => {
    cachedPayrollState = null;
  });
}

export function getCachedPayrollState(preferredPeriodId?: string): HydratedPayrollState | null {
  if (!cachedPayrollState) return null;
  if (preferredPeriodId && cachedPayrollState.periodId !== preferredPeriodId) return null;
  return cachedPayrollState.data;
}

export function invalidatePayrollStateCache(): void {
  cachedPayrollState = null;
}

/**
 * Loads full Payroll state from deployed Spring Boot APIs and Staff Management masters.
 * Zero mock fallback: rejects with API error when core period/master requests fail.
 */
export async function fetchPayrollStateFromApi(
  preferredPeriodId?: string,
  force = false,
): Promise<HydratedPayrollState> {
  if (
    !force &&
    cachedPayrollState &&
    (!preferredPeriodId || cachedPayrollState.periodId === preferredPeriodId) &&
    Date.now() - cachedPayrollState.loadedAt < PAYROLL_CACHE_TTL_MS
  ) {
    return cachedPayrollState.data;
  }

  const key = preferredPeriodId ?? '';
  if (!force) {
    const existing = inFlightPayrollLoads.get(key);
    if (existing) return existing;
  }

  const promise = loadPayrollStateUncached(preferredPeriodId)
    .then(next => {
      cachedPayrollState = { data: next, periodId: next.db.activeId, loadedAt: Date.now() };
      return next;
    })
    .finally(() => {
      if (inFlightPayrollLoads.get(key) === promise) {
        inFlightPayrollLoads.delete(key);
      }
    });

  inFlightPayrollLoads.set(key, promise);
  return promise;
}

async function loadPayrollStateUncached(preferredPeriodId?: string): Promise<HydratedPayrollState> {
  const { loadAuthoritativeMasterData } = await import('./hrMasterDataService');
  const [master, ruleDto, periodDtos, shifts, activityDtos] = await Promise.all([
    loadAuthoritativeMasterData(),
    getPayRules(),
    listPeriods(),
    listShifts(false).catch(() => []),
    listPayrollActivity().catch(() => []),
  ]);

  const periods = periodDtos.map(mapPeriod).sort((a, b) => b.start.localeCompare(a.start));
  const activePeriod =
    (preferredPeriodId ? periods.find(p => p.id === preferredPeriodId) : undefined) ??
    periods.find(p => p.status === 'Open') ??
    periods[0];

  const rules = mapRules(ruleDto);
  const logs = activityDtos.map(mapActivityLog);
  const employees: PayrollEmployee[] = master.payrollEmployees;
  const empById = new Map(employees.map(e => [e.id, e]));

  if (!activePeriod) {
    return {
      db: {
        branches: master.payrollBranches,
        employees,
        periods: [],
        activeId: '',
        work: {},
        adj: {},
        payments: [],
        rules,
        logs,
      },
      shifts,
      calculatedRows: [],
      payslipIdsByEmpId: {},
      paymentSummaryByEmpId: {},
      dashboard: null,
      breakdown: null,
      missingWorkEmployeeIds: [],
    };
  }

  const [workDtos, adjDtos, payslipDtos, paymentSummaries, dashboard, breakdown, missingEmps] = await Promise.all([
    listWorkRecords(activePeriod.id).catch(() => []),
    listAdjustments(activePeriod.id).catch(() => []),
    (activePeriod.status === 'Finalized' ? listPayslips(activePeriod.id) : calculatePeriod(activePeriod.id)).catch(() => []),
    getPaymentSummary(activePeriod.id).catch(() => []),
    getPayrollDashboard(activePeriod.id).catch(() => null),
    getPayrollBreakdown(activePeriod.id).catch(() => null),
    getMissingWorkEmployees(activePeriod.id).catch(() => []),
  ]);

  const work: Record<string, Work> = {};
  workDtos.forEach(w => {
    work[workKey(activePeriod.id, w.employeeId)] = mapWorkRecord(w);
  });

  const adj: Record<string, Adj> = {};
  adjDtos.forEach(a => {
    adj[workKey(activePeriod.id, a.employeeId)] = mapAdjustment(a);
  });

  const paymentSummaryByEmpId: Record<string, EmployeePaymentSummaryResponse> = {};
  paymentSummaries.forEach(ps => {
    paymentSummaryByEmpId[ps.employeeId] = ps;
  });

  const paidPayslipIds = paymentSummaries.filter(ps => ps.paidAmount > 0 && ps.payslipId).map(ps => ps.payslipId);
  const paymentLists: SalaryPaymentResponse[][] = await Promise.all(
    paidPayslipIds.map(id => listPayslipPayments(id).catch(() => [])),
  );
  const payments: Payment[] = paymentLists.flat().map(pm => ({
    id: pm.id,
    periodId: pm.payPeriodId || activePeriod.id,
    empId: pm.employeeId,
    amount: r2(Number(pm.amount ?? 0)),
    method: pm.paymentMode,
    date: pm.paymentDate,
    ref: pm.reference ?? pm.notes ?? '',
  }));

  const payslipIdsByEmpId: Record<string, string> = {};
  payslipDtos.forEach(ps => {
    payslipIdsByEmpId[ps.employeeId] = ps.id;
  });
  paymentSummaries.forEach(ps => {
    if (ps.payslipId && !payslipIdsByEmpId[ps.employeeId]) {
      payslipIdsByEmpId[ps.employeeId] = ps.payslipId;
    }
  });

  const normalizedWork: Record<string, Work> = {};
  Object.entries(work).forEach(([key, w]) => {
    const empId = key.split(':')[1] ?? '';
    const emp = empById.get(empId);
    if (activePeriod.status !== 'Finalized' && emp && emp.model !== 'monthly' && w.paid !== 0) {
      normalizedWork[key] = { ...w, paid: 0 };
    } else {
      normalizedWork[key] = w;
    }
  });

  const tempDb: PayrollDb = {
    branches: master.payrollBranches,
    employees,
    periods,
    activeId: activePeriod.id,
    work: normalizedWork,
    adj,
    payments,
    rules,
    logs,
  };

  const calculatedRows: Row[] = payslipDtos.map(ps => {
    const row = mapPayslipToRow(
      ps,
      paymentSummaryByEmpId[ps.employeeId],
      normalizedWork[workKey(activePeriod.id, ps.employeeId)],
    );
    const masterEmp = empById.get(ps.employeeId);
    if (masterEmp) {
      row.otRate = masterEmp.otRate;
      if (!row.rate) row.rate = masterEmp.rate;

      const empAdj = adj[workKey(activePeriod.id, ps.employeeId)];
      const hasBaseOverride =
        empAdj?.baseOverride !== null && empAdj?.baseOverride !== undefined;
      const hasZeroOverride =
        (empAdj?.baseOverride !== null && empAdj?.baseOverride !== undefined && empAdj.baseOverride === 0) ||
        (empAdj?.netOverride !== null && empAdj?.netOverride !== undefined && empAdj.netOverride === 0);
      const hasWork =
        row.work.present > 0 || row.work.hours > 0 || row.work.units > 0 || masterEmp.model === 'contract';
      const hasNonMonthlyPaidDays =
        masterEmp.model !== 'monthly' && Number(ps.paidDays ?? 0) > 0;
      const expectedWeeklyBase =
        masterEmp.model === 'weekly'
          ? r2((masterEmp.rate / Math.max(1, masterEmp.profile?.weekWorkingDaysDivisor || rules.weekDays)) * Math.max(0, row.work.present))
          : row.base;
      const hasWeeklyDivisorMismatch =
        masterEmp.model === 'weekly' &&
        !hasBaseOverride &&
        row.work.present > 0 &&
        masterEmp.rate > 0 &&
        Math.abs(row.base - expectedWeeklyBase) > 0.05;
      const expectedMonthlyBase =
        masterEmp.model === 'monthly'
          ? r2((masterEmp.rate / Math.max(1, rules.monthDays)) * Math.min(Math.max(1, rules.monthDays), Math.max(0, row.work.present) + Math.max(0, row.work.paid)))
          : row.base;
      const hasMonthlyDivisorMismatch =
        masterEmp.model === 'monthly' &&
        !hasBaseOverride &&
        masterEmp.rate > 0 &&
        Math.abs(row.base - expectedMonthlyBase) > 0.05;
      const expectedDailyBase =
        masterEmp.model === 'daily'
          ? r2(masterEmp.rate * Math.max(0, row.work.present))
          : row.base;
      const hasDailyRateMismatch =
        masterEmp.model === 'daily' &&
        !hasBaseOverride &&
        masterEmp.rate > 0 &&
        Math.abs(row.base - expectedDailyBase) > 0.05;

      if (activePeriod.status !== 'Finalized' && masterEmp.model !== 'monthly') {
        row.work.paid = 0;
      }

      if (
        activePeriod.status !== 'Finalized' &&
        (hasNonMonthlyPaidDays || hasWeeklyDivisorMismatch || hasMonthlyDivisorMismatch || hasDailyRateMismatch || (
          !hasZeroOverride &&
          masterEmp.rate > 0 &&
          hasWork &&
          row.base === 0 &&
          row.gross === 0 &&
          row.net === 0
        ))
      ) {
        const computed = calcRow(tempDb, activePeriod, masterEmp);
        row.base = computed.base;
        row.otHours = computed.otHours;
        row.ot = computed.ot;
        row.bonus = computed.bonus;
        row.allowance = computed.allowance;
        row.gross = computed.gross;
        row.pfDeduction = computed.pfDeduction;
        row.esiDeduction = computed.esiDeduction;
        row.statutory = computed.statutory;
        row.advance = computed.advance;
        row.other = computed.other;
        row.deductions = computed.deductions;
        row.net = computed.net;
        row.outstanding = Math.max(0, r2(row.net - row.paid));
      }
    }
    return row;
  });

  const branches = Array.from(
    new Set([
      ...master.payrollBranches,
      ...calculatedRows.map(r => r.branch).filter(b => b && b !== '-'),
    ]),
  );

  const hydratedPeriods = periods.map(p =>
    p.id === activePeriod.id && p.status === 'Finalized'
      ? { ...p, snapshot: calculatedRows }
      : p,
  );

  return {
    db: {
      branches,
      employees,
      periods: hydratedPeriods,
      activeId: activePeriod.id,
      work,
      adj,
      payments,
      rules,
      logs,
    },
    shifts,
    calculatedRows,
    payslipIdsByEmpId,
    paymentSummaryByEmpId,
    dashboard,
    breakdown,
    missingWorkEmployeeIds: missingEmps.map(e => e.id),
  };
}
