import type { ExpenseDb, ExpenseRecord, SalaryAdvanceSyncStatus } from './expense.types';
import { isAdvance, loadDb, saveDb } from './expenseEngine';
import type { Adj, PayrollDb, Period } from '../staff-management/payroll/payroll.types';

export const EXPENSES_STORAGE = 'washdoor_expenses_preview_v2';
export const PAYROLL_STORAGE = 'washdoor_payroll_v1';

const key = (periodId: string, empId: string): string => `${periodId}:${empId}`;
const round2 = (n: number): number => Math.round(n * 100) / 100;

function loadPayroll(): PayrollDb | null {
  try {
    const raw = localStorage.getItem(PAYROLL_STORAGE);
    return raw ? (JSON.parse(raw) as PayrollDb) : null;
  } catch {
    return null;
  }
}
function savePayroll(db: PayrollDb): void {
  localStorage.setItem(PAYROLL_STORAGE, JSON.stringify(db));
}

export function periodForDate(payroll: PayrollDb, date: string): Period | undefined {
  return payroll.periods.find(p => date >= p.start && date <= p.end);
}

export function computeAdvanceSyncStatus(expense: ExpenseRecord, payroll: PayrollDb | null): { status: SalaryAdvanceSyncStatus; periodId?: string; error?: string } {
  if (!isAdvance(expense) || expense.deletedAt || !expense.employeeId) return { status: 'Pending' };
  if (!payroll) return { status: 'Failed', error: 'Payroll data unavailable' };
  const period = periodForDate(payroll, expense.date);
  if (!period) return { status: 'Failed', error: 'No payroll period for expense date' };
  const adj = payroll.adj[key(period.id, expense.employeeId)];
  const linked = expense.payrollLink?.periodId === period.id && expense.payrollLink.employeeId === expense.employeeId;
  const amountApplied = Number(adj?.advance ?? 0) > 0;
  if (period.status === 'Finalized') {
    const row = (period.snapshot ?? []).find(r => r.empId === expense.employeeId);
    const settled = !!row && row.net > 0 && row.paid >= row.net;
    if (linked || amountApplied) return { status: settled ? 'Settled' : 'Synced', periodId: period.id };
  }
  if (linked || amountApplied) return { status: 'Synced', periodId: period.id };
  return { status: 'Failed', periodId: period.id, error: 'Advance not applied to payroll' };
}

export function syncSalaryAdvancesToPayroll(source: ExpenseDb = loadDb()): { payroll: PayrollDb | null; expenses: ExpenseDb; changed: boolean; error?: string } {
  const payroll = loadPayroll();
  if (!payroll) {
    let changedExpenses = false;
    const nextExpenses = source.expenses.map(e => {
      if (!isAdvance(e) || e.deletedAt) return e;
      if (e.payrollSyncStatus === 'Pending' && e.payrollPending) return e;
      changedExpenses = true;
      return { ...e, payrollPending: true, payrollSyncStatus: 'Pending' as const, payrollSyncError: 'Payroll data unavailable' };
    });
    const nextDb = changedExpenses ? { ...source, expenses: nextExpenses } : source;
    if (changedExpenses) saveDb(nextDb);
    return { payroll: null, expenses: nextDb, changed: changedExpenses, error: 'Payroll data unavailable' };
  }

  const activeAdvances = source.expenses.filter(e => isAdvance(e) && !e.deletedAt && e.employeeId && e.amount > 0);
  const byKey = new Map<string, number>();
  for (const e of activeAdvances) {
    const period = periodForDate(payroll, e.date);
    if (!period || period.status === 'Finalized') continue;
    const k = key(period.id, e.employeeId as string);
    byKey.set(k, round2((byKey.get(k) ?? 0) + Number(e.amount || 0)));
  }

  let changedPayroll = false;
  const nextAdj = { ...payroll.adj };
  for (const [k, total] of byKey.entries()) {
    const old = nextAdj[k] ?? ({ otHours: 0, bonus: 0, allowance: null, advance: 0, other: 0 } as Adj);
    if (Number(old.advance ?? 0) !== total) {
      nextAdj[k] = { ...old, advance: total };
      changedPayroll = true;
    }
  }
  // Clear auto-applied advance when linked active expense advances no longer exist for an open period.
  for (const period of payroll.periods.filter(p => p.status !== 'Finalized')) {
    for (const emp of payroll.employees) {
      const k = key(period.id, emp.id);
      if (byKey.has(k)) continue;
      const hadLinkedExpense = source.expenses.some(e => isAdvance(e) && e.employeeId === emp.id && periodForDate(payroll, e.date)?.id === period.id && (e.payrollLink?.periodId === period.id || e.payrollPending || e.payrollSyncStatus));
      const old = nextAdj[k];
      if (hadLinkedExpense && old && Number(old.advance ?? 0) > 0) {
        nextAdj[k] = { ...old, advance: 0 };
        changedPayroll = true;
      }
    }
  }

  const nextPayroll = changedPayroll ? { ...payroll, adj: nextAdj } : payroll;
  if (changedPayroll) savePayroll(nextPayroll);

  let changedExpenses = false;
  const nextExpenses = source.expenses.map(e => {
    if (!isAdvance(e)) return e;
    if (e.deletedAt) {
      if (!e.payrollPending && !e.payrollLink) return e;
      changedExpenses = true;
      return { ...e, payrollPending: false, payrollSyncStatus: undefined, payrollSyncError: undefined, payrollLink: undefined };
    }
    const info = computeAdvanceSyncStatus(e, nextPayroll);
    const next: ExpenseRecord = {
      ...e,
      payrollPending: info.status === 'Pending' || info.status === 'Failed',
      payrollSyncStatus: info.status,
      ...(info.periodId && e.employeeId ? { payrollLink: { periodId: info.periodId, employeeId: e.employeeId, amount: e.amount } } : { payrollLink: undefined }),
      ...(info.error ? { payrollSyncError: info.error } : { payrollSyncError: undefined }),
      ...(info.status === 'Synced' || info.status === 'Settled' ? { payrollSyncedAt: e.payrollSyncedAt || new Date().toISOString() } : {}),
    };
    if (JSON.stringify(next) !== JSON.stringify(e)) { changedExpenses = true; return next; }
    return e;
  });

  const nextExpenseDb = changedExpenses ? { ...source, expenses: nextExpenses } : source;
  if (changedExpenses) saveDb(nextExpenseDb);
  return { payroll: nextPayroll, expenses: nextExpenseDb, changed: changedPayroll || changedExpenses };
}