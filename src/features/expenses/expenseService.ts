import { getStoredSettings } from '../../config/businessRules';
import { loadAttendanceDbFromStorage } from '../staff-management/attendance/attendanceEngine';
import type { PayrollDb, PayrollEmployee } from '../staff-management/payroll/payroll.types';
import type { ExpenseActor } from './expense.types';
import { validDate } from './expenseEngine';

export interface StoreOption { id: string; name: string; }

// Preview role adapter only. Server must supply authoritative assignments in production.
export function getActorFromAuth(user: { username?: string; email?: string; roles?: string[]; permissions?: string[]; assignedStoreIds?: string[]; authorizedStoreIds?: string[]; storeId?: string } | null): ExpenseActor {
  const roles = (Array.isArray(user?.roles) ? user.roles : []).map(r => String(r).toUpperCase().replace(/^ROLE_/, '').replace(/[\s-]+/g, '_'));
  const permissions = (Array.isArray(user?.permissions) ? user.permissions : []).map(r => String(r).toUpperCase().replace(/[\s-]+/g, '_'));
  const ownerRoles = new Set(['STORE_OWNER', 'ADMIN', 'OWNER', 'SUPER_ADMIN', 'BUSINESS_OWNER']);
  const unlockRoles = new Set(['STORE_OWNER', 'ADMIN', 'OWNER', 'SUPER_ADMIN', 'BUSINESS_OWNER']);
  const hasAllPerms = permissions.includes('PERMISSIONS.ALL') || permissions.includes('*');
  const springRead = hasAllPerms || permissions.includes('PERMISSIONS.EXPENSES.READ');
  const springCreate = hasAllPerms || permissions.includes('PERMISSIONS.EXPENSES.CREATE');
  const springUpdate = hasAllPerms || permissions.includes('PERMISSIONS.EXPENSES.UPDATE');
  const springDelete = hasAllPerms || permissions.includes('PERMISSIONS.EXPENSES.DELETE');
  const isOwner = roles.some(r => ownerRoles.has(r)) || hasAllPerms;
  const canUnlock = roles.some(r => unlockRoles.has(r)) || springUpdate || permissions.includes('EXPENSE_UNLOCK');
  const assignedStoreIds = [...new Set([
    ...(Array.isArray(user?.assignedStoreIds) ? user.assignedStoreIds : []),
    ...(Array.isArray(user?.authorizedStoreIds) ? user.authorizedStoreIds : []),
    ...(user?.storeId ? [user.storeId] : []),
  ].filter(x => typeof x === 'string' && x))];
  const canCreate = !!user && (isOwner || springCreate || (assignedStoreIds.length > 0 && permissions.includes('EXPENSE_CREATE')));
  const canView = !!user && (isOwner || springRead || springCreate || springUpdate || springDelete || (assignedStoreIds.length > 0 && (permissions.includes('EXPENSE_CREATE') || permissions.includes('EXPENSE_VIEW'))));
  return { name: user?.username || user?.email || 'User', isOwner, canView, canCreate, canUnlock, canFinalize: canUnlock || (isOwner && permissions.includes('EXPENSE_FINALIZE')), canLock: canView && (isOwner || springUpdate || permissions.includes('EXPENSE_LOCK')), canExport: canView && (isOwner || springRead || permissions.includes('EXPENSE_EXPORT')), canEditLocked: false, storeId: isOwner ? '' : assignedStoreIds[0] || '', storeName: isOwner ? 'All Stores' : 'Assigned Store', assignedStoreIds };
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
      (p.branches ?? []).forEach(b => { const n = String(b || '').trim(); if (n && ![...out.values()].some(v => v.toLowerCase() === n.toLowerCase())) out.set(idOf(n), n); });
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
      (p.employees ?? []).forEach((e: PayrollEmployee) => push(e.id, e.code || '', e.name || '', e.branch || '', String(e.status).toLowerCase() === 'active'));
    }
  } catch { /* ignore */ }
  // Only Payroll can establish active employee and settlement identity.

  const filtered = storeId ? result.filter(e => e.storeId === storeId || e.storeName.toLowerCase() === storeId.toLowerCase()) : result;
  return filtered.filter(e => e.active).sort((a, b) => a.name.localeCompare(b.name));
}

export interface OrderCollection { date: string; storeName: string; amount: number; mode: string; orderId: string; }

export function getOrderCollections(sampleOrders: unknown): OrderCollection[] {
  try {
    const arr = sampleOrders;
    if (!Array.isArray(arr)) return [];
    const candidates = arr.map((raw): OrderCollection => {
      const o = (raw && typeof raw === 'object' ? raw : {}) as {
        payment_received_at?: unknown;
        paid_at?: unknown;
        advance_paid?: unknown;
        amount_paid?: unknown;
        paid_amount?: unknown;
        total_amount?: unknown;
        grand_total?: unknown;
        payment_status?: unknown;
        payment_method?: unknown;
        payment_mode?: unknown;
        store_branch?: unknown;
        branch?: unknown;
        store_name?: unknown;
        order_number?: unknown;
        order_id?: unknown;
        id?: unknown;
        payment?: { status?: unknown; mode?: unknown } | null;
      };
      const dateRaw = o.payment_received_at || o.paid_at || '';
      const d = String(dateRaw).slice(0, 10);
      const advance = Number(o.advance_paid ?? o.amount_paid ?? o.paid_amount ?? 0) || 0;
      const total = Number(o.total_amount ?? o.grand_total ?? 0) || 0;
      const status = String(o.payment_status || o.payment?.status || '').toLowerCase();
      let amount = advance;
      if (amount <= 0 && (status === 'paid' || status === 'fully paid') && total > 0) amount = total;
      const mode = String(o.payment_method || o.payment?.mode || o.payment_mode || 'Unknown');
      const storeName = String(o.store_branch || o.branch || o.store_name || '');
      const orderId = String(o.order_number || o.order_id || o.id || '');
      return { date: d, storeName, amount: Math.max(0, amount), mode, orderId };
    }).filter((x: OrderCollection) => validDate(x.date) && x.orderId && x.storeName && x.amount > 0 && Number.isFinite(x.amount));
    const byOrder = new Map<string, OrderCollection>();
    for (const row of candidates) { const key = row.storeName.toLowerCase() + ':' + row.orderId; if (!byOrder.has(key) || byOrder.get(key)!.date < row.date) byOrder.set(key, row); }
    return [...byOrder.values()];
  } catch { return []; }
}

export function getPaymentMethods(): string[] {
  const s = getStoredSettings() as { enabledPayments?: Record<string, unknown> } | null | undefined;
  const enabled = s?.enabledPayments ?? {};
  const map: [string, string][] = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['wallet', 'Wallet'], ['netbanking', 'NetBanking'], ['banktransfer', 'Bank Transfer'], ['credit', 'Credit']];
  const out = map.filter(([k]) => enabled[k] !== false).map(([, v]) => v);
  if (!out.includes('Bank Transfer')) out.push('Bank Transfer');
  if (!out.includes('Other')) out.push('Other');
  return out;
}




