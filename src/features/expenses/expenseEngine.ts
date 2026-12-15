import type { ClosingAudit, DailyClosing, ExpenseActivity, ExpenseAttachment, ExpenseCategory, ExpenseDb, ExpenseRecord, ExpenseSubcategory } from './expense.types';

export const EXPENSE_STORAGE_KEY = 'washdoor_expenses_preview_v2';

export const uid = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const BUSINESS_ID = '__business__';
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00');
  return !Number.isNaN(d.getTime()) && iso(d) === value;
}
export function earliestReviewDate(now = new Date()): string { const d = new Date(now); d.setDate(d.getDate() - 4); return iso(d); }
export function canReviewDate(actor: { isOwner: boolean }, date: string, now = new Date()): boolean { return validDate(date) && (actor.isOwner || (date >= earliestReviewDate(now) && date <= iso(now))); }
export function isAdvance(e: Pick<ExpenseRecord, 'categoryId' | 'categoryName'>): boolean { return e.categoryId === 'c_advance' || e.categoryName.toLowerCase().includes('salary advance'); }
export function isCapital(e: ExpenseRecord): boolean { return e.subcategoryId === 's_owner_draw' || /^(owner drawings|owner capital|capital contribution)$/i.test(e.subcategoryName); }
export function isCash(mode: string): boolean { return mode.trim().toLowerCase() === 'cash'; }
export function isBank(mode: string): boolean { return /^(upi|card|netbanking|net banking|bank transfer|wallet)$/i.test(mode.trim()); }
export const pad = (n: number): string => String(n).padStart(2, '0');
export const iso = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = (): string => iso(new Date());
export const money = (n: number): string => `\u20B9${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2
})}`;

export function getPayrollStatusTag(status: string): { text: string; class: string } {
  const statusMap: Record<string, { text: string; class: string }> = {
    Settled: { text: 'Payment settled', class: 'exp-fin-ok' },
    Synced: { text: 'Payroll synced', class: 'exp-fin-info' },
    Pending: { text: 'Payroll pending', class: 'exp-fin-warn' },
    Failed: { text: 'Sync failed', class: 'exp-fin-bad' },
  };
  return statusMap[status] || { text: 'Payroll pending', class: 'exp-fin-warn' };
}
export const num = (n: unknown, def = 0): number => { const v = Number(n); return Number.isFinite(v) ? v : def; };
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const nowIso = (): string => new Date().toISOString();
const stamp = (): string => new Date().toISOString();

const seedCats: ExpenseCategory[] = [
  { id: 'c_store', name: 'Store Expenses', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 'c_elec', name: 'Electricity', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 'c_salary', name: 'Salary', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 'c_advance', name: 'Salary Advance', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 'c_chem', name: 'Chemical Expenses', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 'c_owner', name: 'Owner Expenses', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 'c_other', name: 'Other Expenses', active: true, createdAt: nowIso(), updatedAt: nowIso() },
];
const seedSubs: ExpenseSubcategory[] = [
  { id: 's_store_rent', categoryId: 'c_store', name: 'Rent', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_store_maint', categoryId: 'c_store', name: 'Maintenance', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_store_transport', categoryId: 'c_store', name: 'Transport', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_salary_wages', categoryId: 'c_salary', name: 'Staff Salary', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_elec_util', categoryId: 'c_elec', name: 'Utilities', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_store_sup', categoryId: 'c_store', name: 'Supplies', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_elec_bill', categoryId: 'c_elec', name: 'EB Bill', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_chem_det', categoryId: 'c_chem', name: 'Detergent', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_owner_draw', categoryId: 'c_owner', name: 'Owner Drawings', active: true, createdAt: nowIso(), updatedAt: nowIso() },
  { id: 's_other_misc', categoryId: 'c_other', name: 'Miscellaneous', active: true, createdAt: nowIso(), updatedAt: nowIso() },
];

export function seedDb(): ExpenseDb {
  return { categories: seedCats, subcategories: seedSubs, expenses: [], closings: [], logs: [{ id: uid(), at: stamp(), actor: 'System', category: 'System', text: 'Expense module initialized' }] };
}

function asStr(v: unknown, def = ''): string { return typeof v === 'string' ? v : def; }
function asBool(v: unknown, def = false): boolean { return typeof v === 'boolean' ? v : def; }
function asArr<T>(v: unknown): T[] { return Array.isArray(v) ? (v as T[]) : []; }

export function normalizeDb(raw: Partial<ExpenseDb> | null | undefined): ExpenseDb {
  const d = raw ?? {};
  const cats = asArr<Partial<ExpenseCategory>>(d.categories).map(c => ({
    id: asStr(c.id, uid()), name: asStr(c.name, 'Category').trim() || 'Category', active: asBool(c.active, true),
    createdAt: asStr(c.createdAt, nowIso()), updatedAt: asStr(c.updatedAt, nowIso()),
  }));
  const subs = asArr<Partial<ExpenseSubcategory>>(d.subcategories).map(s => ({
    id: asStr(s.id, uid()), categoryId: asStr(s.categoryId), name: asStr(s.name, 'Subcategory').trim() || 'Subcategory',
    active: asBool(s.active, true), createdAt: asStr(s.createdAt, nowIso()), updatedAt: asStr(s.updatedAt, nowIso()),
    ...(s.employeeId ? { employeeId: asStr(s.employeeId) } : {}),
  }));
  const expenses = asArr<Partial<ExpenseRecord>>(d.expenses).map(e => ({
    id: asStr(e.id, uid()), date: asStr(e.date, todayStr()), storeId: asStr(e.storeId, 'main'), storeName: asStr(e.storeName, 'Main Store'),
    scope: (e.scope === 'Business' ? 'Business' : 'Store') as 'Business' | 'Store',
    categoryId: asStr(e.categoryId), categoryName: asStr(e.categoryName), subcategoryId: asStr(e.subcategoryId), subcategoryName: asStr(e.subcategoryName),
    comments: asStr(e.comments), paidVia: (asStr(e.paidVia, 'Cash') as ExpenseRecord['paidVia']),
    amount: Math.max(0, num(e.amount, 0)), status: (e.status === 'Locked' ? 'Locked' : e.status === 'Submitted' ? 'Submitted' : 'Draft') as ExpenseRecord['status'],
    locked: asBool(e.locked, false), createdBy: asStr(e.createdBy, 'System'), createdAt: asStr(e.createdAt, nowIso()),
    ...(e.updatedBy ? { updatedBy: asStr(e.updatedBy) } : {}), ...(e.updatedAt ? { updatedAt: asStr(e.updatedAt) } : {}),
    ...(e.employeeId ? { employeeId: asStr(e.employeeId) } : {}),
    ...(e.paymentAccount ? { paymentAccount: asStr(e.paymentAccount) } : {}),
    ...(e.deletedAt ? { deletedAt: asStr(e.deletedAt), deletedBy: asStr(e.deletedBy), deletionReason: asStr(e.deletionReason) } : {}),
    ...(e.payrollLink && typeof e.payrollLink === 'object' ? (() => {
      const pl = e.payrollLink as { periodId?: unknown; employeeId?: unknown; amount?: unknown };
      return { payrollLink: { periodId: asStr(pl.periodId), employeeId: asStr(pl.employeeId), amount: Math.max(0, num(pl.amount, 0)) } };
    })() : {}),
    ...(e.payrollPending ? { payrollPending: true } : {}),
    ...(e.payrollSyncStatus === 'Pending' || e.payrollSyncStatus === 'Synced' || e.payrollSyncStatus === 'Settled' || e.payrollSyncStatus === 'Failed' ? { payrollSyncStatus: e.payrollSyncStatus } : {}),
    ...(e.payrollSyncError ? { payrollSyncError: asStr(e.payrollSyncError) } : {}),
    ...(e.payrollSyncedAt ? { payrollSyncedAt: asStr(e.payrollSyncedAt) } : {}),
    ...(e.attachment && typeof e.attachment === 'object' ? (() => {
      const a = e.attachment as Partial<ExpenseAttachment>;
      const dataUrl = asStr(a.dataUrl);
      return { attachment: { id: asStr(a.id), name: asStr(a.name), type: asStr(a.type), size: num(a.size, 0), ...(dataUrl ? { dataUrl } : {}) } };
    })() : {}),
  }));
  const closings = asArr<Partial<DailyClosing>>(d.closings).map(c => ({
    id: asStr(c.id, `${asStr(c.storeId, 'main')}:${asStr(c.date, todayStr())}`), storeId: asStr(c.storeId, 'main'), storeName: asStr(c.storeName, 'Main Store'), date: asStr(c.date, todayStr()),
    locked: asBool(c.locked, false), ...(c.lockedBy ? { lockedBy: asStr(c.lockedBy) } : {}), ...(c.lockedAt ? { lockedAt: asStr(c.lockedAt) } : {}),
    ...(c.unlockedBy ? { unlockedBy: asStr(c.unlockedBy) } : {}), ...(c.unlockedAt ? { unlockedAt: asStr(c.unlockedAt) } : {}),
    ...(c.lockReason ? { lockReason: asStr(c.lockReason) } : {}), ...(c.correctionReason ? { correctionReason: asStr(c.correctionReason) } : {}),
    audit: asArr<Partial<ClosingAudit>>(c.audit).map(a => ({ id: asStr(a.id, uid()), at: asStr(a.at, stamp()), actor: asStr(a.actor, 'System'), action: (a.action as ClosingAudit['action']) || 'Correction', details: asStr(a.details), ...(a.reason ? { reason: asStr(a.reason) } : {}) })),
  }));
  const logs = asArr<Partial<ExpenseActivity>>(d.logs).map(l => ({ id: asStr(l.id, uid()), at: asStr(l.at, stamp()), actor: asStr(l.actor, 'System'), category: asStr(l.category, 'System'), text: asStr(l.text), ...(l.storeId ? { storeId: asStr(l.storeId) } : {}), ...(l.date ? { date: asStr(l.date) } : {}), ...(l.before ? { before: asStr(l.before) } : {}), ...(l.after ? { after: asStr(l.after) } : {}), ...(l.reason ? { reason: asStr(l.reason) } : {}) }));
  return {
    categories: cats.length ? cats : seedCats,
    subcategories: subs.length ? subs : seedSubs,
    expenses,
    closings,
    periods: asArr<import('./expense.types').ExpensePeriod>(d.periods).filter(x => x && validDate(x.from) && validDate(x.to) && x.from <= x.to),
    logs: logs.length ? logs : [{ id: uid(), at: stamp(), actor: 'System', category: 'System', text: 'Expense module initialized' }],
  };
}

export function loadDb(): ExpenseDb {
  try {
    const raw = localStorage.getItem(EXPENSE_STORAGE_KEY);
    if (!raw) { const s = seedDb(); localStorage.setItem(EXPENSE_STORAGE_KEY, JSON.stringify(s)); return s; }
    return normalizeDb(JSON.parse(raw) as Partial<ExpenseDb>);
  } catch { throw new Error('Expense preview storage could not be read. Existing data has not been overwritten.'); }
}
export function saveDb(db: ExpenseDb): void { localStorage.setItem(EXPENSE_STORAGE_KEY, JSON.stringify(db)); }
export function finalizedFor(db: ExpenseDb, storeId: string, date: string) { return (db.periods || []).find(p => p.finalized && p.storeId === storeId && p.from <= date && p.to >= date); }

export function closingFor(db: ExpenseDb, storeId: string, date: string): DailyClosing | undefined {
  return db.closings.find(c => c.storeId === storeId && c.date === date);
}
export function isLocked(db: ExpenseDb, storeId: string, date: string): boolean {
  return closingFor(db, storeId, date)?.locked === true || !!finalizedFor(db, storeId, date);
}
export function recordLocked(db: ExpenseDb, e: ExpenseRecord): boolean { return e.locked || isLocked(db, e.storeId, e.date) || (e.scope === 'Business' && isLocked(db, BUSINESS_ID, e.date)); }
export function mayReadExpense(actor: import('./expense.types').ExpenseActor, e: ExpenseRecord, now = new Date()): boolean { return actor.canView && !e.deletedAt && canReviewDate(actor, e.date, now) && (actor.isOwner || (e.scope === 'Store' && actor.assignedStoreIds.includes(e.storeId))); }
export function upsertClosing(db: ExpenseDb, closing: DailyClosing): ExpenseDb {
  const exists = db.closings.some(c => c.id === closing.id);
  return { ...db, closings: exists ? db.closings.map(c => c.id === closing.id ? closing : c) : [...db.closings, closing] };
}
export function addAudit(c: DailyClosing, actor: string, action: ClosingAudit['action'], details: string, reason?: string): DailyClosing {
  return { ...c, audit: [...(c.audit || []), { id: uid(), at: stamp(), actor, action, details, ...(reason ? { reason } : {}) }] };
}
export function log(db: ExpenseDb, actor: string, category: string, text: string, meta?: { storeId?: string; date?: string; before?: string; after?: string; reason?: string }): ExpenseDb {
  return { ...db, logs: [{ id: uid(), at: stamp(), actor, category, text, ...(meta?.storeId ? { storeId: meta.storeId } : {}), ...(meta?.date ? { date: meta.date } : {}), ...(meta?.before ? { before: meta.before } : {}), ...(meta?.after ? { after: meta.after } : {}), ...(meta?.reason ? { reason: meta.reason } : {}) }, ...db.logs] };
}
export function fmtDate(d: string): string { if (!d) return '-'; const dt = new Date(d + 'T00:00:00'); return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }

export function calcTotals(expenses: ExpenseRecord[]) {
  expenses = expenses.filter(e => !e.deletedAt);
  const total = expenses.reduce((s, e) => s + num(e.amount, 0), 0);
  const byCategory = new Map<string, number>();
  const bySource = new Map<string, number>();
  let salaryAdvance = 0;
  let cashOut = 0;
  let bankOut = 0;
  let otherOut = 0;
  let operating = 0;
  let storeCashOut = 0;
  let cashCapitalOut = 0;
  for (const e of expenses) {
    byCategory.set(e.categoryName, (byCategory.get(e.categoryName) || 0) + e.amount);
    bySource.set(e.paidVia, (bySource.get(e.paidVia) || 0) + e.amount);
    if (isAdvance(e)) salaryAdvance += e.amount;
    else if (!isCapital(e)) operating += e.amount;
    if (isCash(e.paidVia)) { cashOut += e.amount; if (e.scope === 'Store') { storeCashOut += e.amount; if (isCapital(e)) cashCapitalOut += e.amount; } }
    else if (isBank(e.paidVia)) bankOut += e.amount;
    else otherOut += e.amount;
  }
  return { total, operating, byCategory, bySource, salaryAdvance, cashOut, bankOut, otherOut, storeCashOut, cashCapitalOut, count: expenses.length };
}

