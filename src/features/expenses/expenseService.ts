import { getStoredSettings } from '../../config/businessRules';
import { loadAttendanceDbFromStorage } from '../attendance/attendanceEngine';
import type { AttendanceDb } from '../attendance/attendance.types';
import type { PayrollDb, PayrollEmployee } from '../payroll/payroll.types';
import type { ExpenseActor } from './expense.types';

export interface StoreOption { id: string; name: string; }

export function getActorFromAuth(user: { username?: string; email?: string; roles?: string[] } | null): ExpenseActor {
  const roles = (user?.roles ?? []).map(r => String(r).toUpperCase());
  const isOwner = roles.includes('STORE_OWNER') || roles.includes('ADMIN') || roles.includes('OWNER') || roles.includes('SUPER_ADMIN');
  const name = user?.username || user?.email || 'User';
  // No per-store assignment model exists yet; owner sees all, non-owner defaults to configured store.
  const settings = getStoredSettings();
  const defaultStore = String(settings.storeBranch || 'Main Store');
  return {
    name,
    isOwner,
    canCreate: isOwner, // normal employees must not have expense creation access; store-user role can be added when backend exists
    canEditLocked: isOwner,
    storeId: isOwner ? '' : defaultStore.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
    storeName: isOwner ? 'All Stores' : defaultStore,
    assignedStoreIds: isOwner ? [] : [defaultStore.toLowerCase().replace(/[^a-z0-9]+/g, '_')],
  };
}

function idOf(name: string): string { return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'store'; }

export function getStores(): StoreOption[] {
  const out = new Map<string, string>();
  const settings = getStoredSettings();
  const primary = String(settings.storeBranch || '').trim();
  if (primary) out.set(idOf(primary), primary);
  const att = loadAttendanceDbFromStorage();
  (att?.branches ?? []).forEach(b => { const n = String(b.name || '').trim(); if (n) out.set(b.id || idOf(n), n); });
  try {
    const raw = localStorage.getItem('washdoor_payroll_v1');
    if (raw) {
      const p = JSON.parse(raw) as { branches?: string[] };
      (p.branches ?? []).forEach(b => { const n = String(b || '').trim(); if (n && ![...out.values()].some(v => v.toLowerCase()===n.toLowerCase())) out.set(idOf(n), n); });
    }
  } catch { /* ignore */ }
  if (out.size === 0) out.set('main_store', 'Main Store');
  return [...out.entries()].map(([id, name]) => ({ id, name }));
}

export interface EmployeeOption { id: string; code: string; name: string; storeId: string; storeName: string; active: boolean; }

export function getEmployeesForAdvances(storeId?: string): EmployeeOption[] {
  const stores = getStores();
  const byName = new Map(stores.map(s => [s.name.toLowerCase(), s]));
  const result: EmployeeOption[] = [];
  const seen = new Set<string>();

  const push = (id: string, code: string, name: string, storeName: string, active: boolean) => {
    const key = (code || id || name).toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    const store = byName.get(String(storeName || '').toLowerCase());
    const sid = store?.id || idOf(storeName || 'main_store');
    result.push({ id, code, name, storeId: sid, storeName: store?.name || storeName || 'Main Store', active });
  };

  // Payroll employees (primary source; has code/branch/status)
  try {
    const raw = localStorage.getItem('washdoor_payroll_v1');
    if (raw) {
      const p = JSON.parse(raw) as PayrollDb;
      (p.employees ?? []).forEach((e: PayrollEmployee) => push(e.id, e.code || '', e.name || '', e.branch || '', e.status !== 'Inactive'));
    }
  } catch { /* ignore */ }
  // Attendance employees fallback
  const att = loadAttendanceDbFromStorage();
  (att?.employees ?? []).forEach(e => {
    const branch = (att?.branches ?? []).find(b => b.id === e.branchId)?.name || 'Main Store';
    push(e.id, e.code || '', e.name || '', branch, true);
  });

  const filtered = storeId ? result.filter(e => e.storeId === storeId || e.storeName.toLowerCase() === storeId.toLowerCase()) : result;
  return filtered.sort((a,b)=>a.name.localeCompare(b.name));
}

export interface OrderCollection { date: string; storeName: string; amount: number; mode: string; orderId: string; }

export function getOrderCollections(): OrderCollection[] {
  try {
    const raw = localStorage.getItem('washdoor_orders_cache');
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((o: any) => {
      const dateRaw = o.payment_received_at || o.paid_at || o.created_at || o.intake_date || o.order_date || '';
      const d = String(dateRaw).slice(0, 10);
      const advance = Number(o.advance_paid ?? o.amount_paid ?? o.paid_amount ?? 0) || 0;
      const total = Number(o.total_amount ?? o.grand_total ?? 0) || 0;
      const status = String(o.payment_status || o.payment?.status || '').toLowerCase();
      let amount = advance;
      if (amount <= 0 && (status === 'paid' || status === 'fully paid') && total > 0) amount = total;
      const mode = String(o.payment_method || o.payment?.mode || o.payment_mode || 'Cash');
      const storeName = String(o.store_branch || o.branch || o.store_name || getStoredSettings().storeBranch || 'Main Store');
      const orderId = String(o.order_number || o.order_id || o.id || '');
      return { date: d, storeName, amount: Math.max(0, amount), mode, orderId };
    }).filter((x: OrderCollection) => x.date && x.amount > 0);
  } catch { return []; }
}

export function getPaymentMethods(): string[] {
  const s = getStoredSettings() as any;
  const enabled = s?.enabledPayments ?? {};
  const map: [string, string][] = [['cash','Cash'],['upi','UPI'],['card','Card'],['wallet','Wallet'],['netbanking','NetBanking'],['banktransfer','Bank Transfer'],['credit','Credit']];
  const out = map.filter(([k]) => enabled[k] !== false).map(([,v]) => v);
  if (!out.includes('Bank Transfer')) out.push('Bank Transfer');
  if (!out.includes('Other')) out.push('Other');
  return out;
}

export { fetchPayrollDbFromSupabase };


