import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication';
import type { AuthUser } from '@/types/auth';
import '../attendance/attendance.css';
import './expenses.css';
import { Badge, Card, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { useTableColumns } from '../attendance/attendanceColumns';
import { exportTabularData } from '../attendance/attendanceEngine';
import type {
  DailyClosing, ExpenseActivity, ExpenseAttachment, ExpenseCategory, ExpenseDb, ExpenseRecord, ExpenseSubcategory, ExpenseTab,
} from './expense.types';
import {
  addAudit, calcTotals, closingFor, fmtDate, isLocked, loadDb, log, money, saveDb, todayStr, uid, upsertClosing,
} from './expenseEngine';
import { getActorFromAuth, getEmployeesForAdvances, getOrderCollections, getPaymentMethods, getStores } from './expenseService';

const TABS: { key: ExpenseTab; label: string; icon: 'dashboard' | 'register' | 'reports' | 'activity' | 'settings' | 'branches'; desc: string }[] = [
  { key: 'dashboard', label: 'Expense Dashboard', icon: 'dashboard', desc: 'Expense summary, collections, cash balance and store-wise visibility.' },
  { key: 'register', label: 'Daily Expense Register', icon: 'register', desc: 'Record, filter and manage daily business/store expenses.' },
  { key: 'categories', label: 'Category & Subcategory', icon: 'settings', desc: 'Owner-only category and subcategory management.' },
  { key: 'closing', label: 'Daily Account Closing', icon: 'lock', desc: 'Date/store-wise lock, unlock and daily cash position.' },
  { key: 'reports', label: 'Expense Reports', icon: 'reports', desc: 'Store and consolidated expense reports with exports.' },
  { key: 'activity', label: 'Activity History', icon: 'activity', desc: 'Audit trail for expense actions and lock/unlock events.' },
];

const GROUPS: { label: string; keys: ExpenseTab[] }[] = [
  { label: 'OVERVIEW', keys: ['dashboard'] },
  { label: 'EXPENSE OPERATIONS', keys: ['register', 'categories', 'closing'] },
  { label: 'INSIGHTS', keys: ['reports', 'activity'] },
];

const PAYMENT_FALLBACK = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'NetBanking', 'Wallet', 'Credit', 'Other'];
const MAX_FILE = 2 * 1024 * 1024;
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];

function useExpenseDb() {
  const [db, setDb] = useState<ExpenseDb>(() => loadDb());
  const [toast, setToast] = useState('');
  const patch = (fn: (d: ExpenseDb) => ExpenseDb) => setDb(prev => { const next = fn(prev); saveDb(next); return next; });
  const act = (text: string, fn: (d: ExpenseDb) => ExpenseDb, meta?: { category?: string; storeId?: string; date?: string }) => {
    patch(d => log(fn(d), meta?.storeId ? 'Store User' : 'System', meta?.category || 'Expense', text, { storeId: meta?.storeId, date: meta?.date }));
    setToast(text); window.setTimeout(() => setToast(t => (t === text ? '' : t)), 2200);
  };
  return { db, setDb: patch, act, toast, setToast };
}

function canAccessStore(actor: ReturnType<typeof getActorFromAuth>, storeId: string): boolean {
  if (actor.isOwner) return true;
  return actor.assignedStoreIds.length === 0 ? actor.storeId === storeId : actor.assignedStoreIds.includes(storeId);
}

function downloadDataUrl(name: string, dataUrl: string) {
  const a = document.createElement('a'); a.href = dataUrl; a.download = name; a.click();
}

async function readAttachment(file: File): Promise<ExpenseAttachment> {
  if (!ALLOWED.includes(file.type) && !/\.(pdf|jpg|jpeg|png)$/i.test(file.name)) throw new Error('Only PDF, JPG, JPEG, PNG files are allowed.');
  if (file.size > MAX_FILE) throw new Error('Attachment must be 2 MB or less.');
  const dataUrl = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result || '')); r.onerror = () => reject(new Error('Unable to read file')); r.readAsDataURL(file); });
  return { name: file.name, type: file.type || 'application/octet-stream', size: file.size, dataUrl };
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }): ReactNode {
  return <label className={`exp-fld${wide ? ' wide' : ''}`}><span>{label}</span>{children}</label>;
}

export default function ExpensesPage(): ReactNode {
  const { user } = useAuth() as { user: AuthUser | null };
  const actor = getActorFromAuth(user ?? null);
  const stores = useMemo(() => getStores(), []);
  const paymentMethods = useMemo(() => { const p = getPaymentMethods(); return p.length ? p : PAYMENT_FALLBACK; }, []);
  const { db, setDb, act, toast, setToast } = useExpenseDb();
  const [tab, setTab] = useState<ExpenseTab>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [storeFilter, setStoreFilter] = useState(actor.isOwner ? '' : actor.storeId);
  const [dateFilter, setDateFilter] = useState(todayStr());
  const [dateTo, setDateTo] = useState(todayStr());
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const [payFilter, setPayFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [formErr, setFormErr] = useState('');
  const [preview, setPreview] = useState<ExpenseAttachment | null>(null);
  const [reason, setReason] = useState('');
  const [unlockTarget, setUnlockTarget] = useState<DailyClosing | null>(null);

  const visibleStores = stores.filter(s => canAccessStore(actor, s.id));
  const effectiveStoreId = actor.isOwner ? storeFilter : (actor.storeId || visibleStores[0]?.id || '');
  const storeScoped = (storeId: string) => actor.isOwner ? (!storeFilter || storeFilter === storeId) : canAccessStore(actor, storeId);

  const visibleExpenses = db.expenses.filter(e =>
    storeScoped(e.storeId) &&
    (!q || `${e.categoryName} ${e.subcategoryName} ${e.comments} ${e.storeName} ${e.paidVia}`.toLowerCase().includes(q.toLowerCase())) &&
    (!catFilter || e.categoryId === catFilter) &&
    (!subFilter || e.subcategoryId === subFilter) &&
    (!payFilter || e.paidVia === payFilter) &&
    (!statusFilter || (statusFilter === 'Locked' ? e.locked : e.status === statusFilter)) &&
    (!dateFilter || e.date >= dateFilter) &&
    (!dateTo || e.date <= dateTo)
  ).sort((a,b)=> (b.date+a.createdAt).localeCompare(a.date+b.createdAt));

  const activeCategories = db.categories.filter(c => c.active);
  const activeSubcats = db.subcategories.filter(s => s.active);
  const categoriesForForm = db.categories.filter(c => c.active || editing?.categoryId === c.id);

  // Form state
  const blankForm = () => ({
    date: todayStr(),
    storeId: effectiveStoreId || visibleStores[0]?.id || stores[0]?.id || 'main_store',
    scope: 'Store' as const,
    categoryId: '',
    subcategoryId: '',
    comments: '',
    paidVia: (paymentMethods[0] || 'Cash') as ExpenseRecord['paidVia'],
    amount: '',
    attachment: undefined as ExpenseAttachment | undefined,
    employeeId: '',
  });
  const [f, setF] = useState(blankForm());
  const formStoreId = f.scope === 'Business' ? (effectiveStoreId || visibleStores[0]?.id || stores[0]?.id || 'main_store') : f.storeId;
  const formLocked = isLocked(db, formStoreId, f.date);
  const selectedCategory = db.categories.find(c => c.id === f.categoryId);
  const isSalaryAdvance = (selectedCategory?.name || '').toLowerCase().includes('salary advance');
  const formSubcats = activeSubcats.filter(s => s.categoryId === f.categoryId);
  const employeeOptions = useMemo(() => getEmployeesForAdvances(formStoreId), [formStoreId, showForm]);

  const openCreate = () => { setEditing(null); setF(blankForm()); setFormErr(''); setShowForm(true); };
  const openEdit = (r: ExpenseRecord) => {
    if (!actor.isOwner) { setToast('Only the Business Owner can edit saved expenses.'); return; }
    if (r.locked || isLocked(db, r.storeId, r.date)) { setToast('Unlock the day before editing locked expenses.'); return; }
    setEditing(r);
    setF({ date: r.date, storeId: r.storeId, scope: r.scope, categoryId: r.categoryId, subcategoryId: r.subcategoryId, comments: r.comments, paidVia: r.paidVia, amount: String(r.amount), attachment: r.attachment, employeeId: r.employeeId || '' });
    setFormErr(''); setShowForm(true);
  };

  const saveExpense = () => {
    setFormErr('');
    if (!actor.isOwner && !actor.canCreate) { setFormErr('You do not have permission to create expenses.'); return; }
    if (!editing && !actor.isOwner && !actor.canCreate) { setFormErr('Only authorized store users or owner can create expenses.'); return; }
    if (editing && !actor.isOwner) { setFormErr('Only the Business Owner can edit saved expenses.'); return; }
    const store = stores.find(s => s.id === formStoreId) || visibleStores[0] || { id: formStoreId, name: formStoreId };
    if (!store) { setFormErr('Store is required.'); return; }
    if (!f.date) { setFormErr('Date is required.'); return; }
    if (isLocked(db, store.id, f.date)) { setFormErr('This store/date is locked. Unlock before making changes.'); return; }
    if (!f.categoryId) { setFormErr('Category is required.'); return; }
    const cat = db.categories.find(c => c.id === f.categoryId);
    if (!cat) { setFormErr('Invalid category.'); return; }
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setFormErr('Enter a valid amount greater than 0.'); return; }
    if (f.scope === 'Store' && !f.storeId && !effectiveStoreId) { setFormErr('Store is required for store expense.'); return; }
    let subName = '';
    let subId = f.subcategoryId;
    let employeeId = f.employeeId;
    if (isSalaryAdvance) {
      const emp = employeeOptions.find(e => e.id === f.employeeId);
      if (!emp) { setFormErr('Select an employee for Salary Advance.'); return; }
      subName = `${emp.name}${emp.code ? ` (${emp.code})` : ''}`;
      subId = `emp_${emp.id}`; employeeId = emp.id;
    } else {
      const sub = db.subcategories.find(s => s.id === f.subcategoryId);
      if (f.subcategoryId && !sub) { setFormErr('Invalid subcategory.'); return; }
      subName = sub?.name || '';
    }
    if (!f.paidVia) { setFormErr('Payment source is required.'); return; }

    const record: ExpenseRecord = {
      id: editing?.id || uid(),
      date: f.date,
      storeId: store.id,
      storeName: store.name,
      scope: f.scope,
      categoryId: cat.id,
      categoryName: cat.name,
      subcategoryId: subId,
      subcategoryName: subName,
      comments: f.comments.trim(),
      paidVia: f.paidVia,
      amount: Math.round(amount * 100) / 100,
      attachment: f.attachment,
      status: 'Submitted',
      locked: false,
      createdBy: editing?.createdBy || actor.name,
      createdAt: editing?.createdAt || new Date().toISOString(),
      updatedBy: actor.name,
      updatedAt: new Date().toISOString(),
      ...(employeeId ? { employeeId } : {}),
    };

    setDb(d => {
      const next = editing ? { ...d, expenses: d.expenses.map(x => x.id === editing.id ? record : x) } : { ...d, expenses: [record, ...d.expenses] };
      // best-effort salary advance sync into payroll local DB (current open period)
      if ((record.categoryName || '').toLowerCase().includes('salary advance') && record.employeeId) {
        try {
          const raw = localStorage.getItem('washdoor_payroll_v1');
          if (raw) {
            const p = JSON.parse(raw);
            const period = (p.periods || []).find((x: any) => x.status === 'Open') || (p.periods || [])[p.periods?.length - 1];
            const emp = (p.employees || []).find((e: any) => e.id === record.employeeId) || (p.employees || []).find((e: any) => String(e.name||'').toLowerCase() === String(record.subcategoryName||'').replace(/\s*\([^)]*\)\s*$/, '').toLowerCase());
            if (period && emp) {
              const key = `${period.id}:${emp.id}`;
              const adj = p.adj || {};
              const cur = adj[key] || { otHours:0, bonus:0, allowance:null, advance:0, other:0 };
              const prevAmt = editing && (editing.categoryName||'').toLowerCase().includes('salary advance') && editing.employeeId === record.employeeId ? Number(editing.amount||0) : 0;
              const delta = record.amount - prevAmt;
              adj[key] = { ...cur, advance: Math.max(0, Number(cur.advance || 0) + delta) };
              p.adj = adj;
              localStorage.setItem('washdoor_payroll_v1', JSON.stringify(p));
            }
          }
        } catch { /* pending backend integration; local sync best-effort */ }
      }
      const metaStore = record.storeId; const metaDate = record.date;
      return log(next, actor.name, 'Expense', `${editing ? 'Updated' : 'Created'} expense ${record.categoryName}${record.subcategoryName ? ' / ' + record.subcategoryName : ''} (${money(record.amount)})`, { storeId: metaStore, date: metaDate });
    });
    setShowForm(false); setEditing(null); setFormErr('');
    setToast(editing ? 'Expense updated.' : 'Expense saved.');
  };

  const deleteExpense = (r: ExpenseRecord) => {
    if (!actor.isOwner) { setToast('Only the Business Owner can delete expenses.'); return; }
    if (r.locked || isLocked(db, r.storeId, r.date)) { setToast('Locked expense cannot be deleted. Unlock first.'); return; }
    if (!window.confirm('Delete this expense?')) return;
    setDb(d => log({ ...d, expenses: d.expenses.filter(x => x.id !== r.id) }, actor.name, 'Expense', `Deleted expense ${r.categoryName} (${money(r.amount)})`, { storeId: r.storeId, date: r.date }));
    setToast('Expense deleted.');
  };

  const toggleLock = (storeId: string, storeName: string, date: string) => {
    const closing = closingFor(db, storeId, date);
    const locked = closing?.locked === true;
    if (locked) {
      if (!actor.isOwner) { setToast('Only the Business Owner can unlock.'); return; }
      setUnlockTarget(closing ?? { id: `${storeId}:${date}`, storeId, storeName, date, locked: true, audit: [] });
      setReason('');
      return;
    }
    if (!actor.isOwner && !actor.canCreate) { setToast('You do not have permission to lock expenses.'); return; }
    const base: DailyClosing = closing ?? { id: `${storeId}:${date}`, storeId, storeName, date, locked: false, audit: [] };
    const next: DailyClosing = addAudit({ ...base, locked: true, lockedBy: actor.name, lockedAt: new Date().toISOString(), lockReason: reason || undefined }, actor.name, 'Locked', `Locked expenses for ${storeName} on ${date}`, reason || undefined);
    // mark expenses locked
    setDb(d => log(upsertClosing({ ...d, expenses: d.expenses.map(e => e.storeId===storeId && e.date===date ? { ...e, locked: true, status: 'Locked' } : e) }, next), actor.name, 'Lock', `Locked ${storeName} ${date}`, { storeId, date }));
    setReason(''); setToast('Day locked.');
  };

  const confirmUnlock = () => {
    if (!unlockTarget) return;
    if (!reason.trim()) { setToast('Correction reason is required to unlock.'); return; }
    const next = addAudit({ ...unlockTarget, locked: false, unlockedBy: actor.name, unlockedAt: new Date().toISOString(), correctionReason: reason.trim() }, actor.name, 'Unlocked', `Unlocked expenses for ${unlockTarget.storeName} on ${unlockTarget.date}`, reason.trim());
    setDb(d => log(upsertClosing({ ...d, expenses: d.expenses.map(e => e.storeId===unlockTarget.storeId && e.date===unlockTarget.date ? { ...e, locked: false, status: 'Submitted' } : e) }, next), actor.name, 'Lock', `Unlocked ${unlockTarget.storeName} ${unlockTarget.date}`, { storeId: unlockTarget.storeId, date: unlockTarget.date }));
    setUnlockTarget(null); setReason(''); setToast('Day unlocked. Owner can correct and lock again.');
  };

  // Category management (owner only)
  const [catName, setCatName] = useState('');
  const [subName, setSubName] = useState('');
  const [subCatId, setSubCatId] = useState('');
  const [editCatId, setEditCatId] = useState('');
  const [editSubId, setEditSubId] = useState('');
  const saveCategory = () => {
    if (!actor.isOwner) return;
    const name = catName.trim(); if (!name) return;
    setDb(d => {
      if (editCatId) return log({ ...d, categories: d.categories.map(c => c.id===editCatId ? { ...c, name, updatedAt: new Date().toISOString() } : c), expenses: d.expenses.map(e => e.categoryId===editCatId ? { ...e, categoryName: name } : e) }, actor.name, 'Category', `Updated category ${name}`);
      return log({ ...d, categories: [...d.categories, { id: uid(), name, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] }, actor.name, 'Category', `Created category ${name}`);
    });
    setCatName(''); setEditCatId('');
  };
  const saveSubcategory = () => {
    if (!actor.isOwner) return;
    const name = subName.trim(); if (!name || !subCatId) return;
    setDb(d => {
      if (editSubId) return log({ ...d, subcategories: d.subcategories.map(s => s.id===editSubId ? { ...s, name, categoryId: subCatId, updatedAt: new Date().toISOString() } : s), expenses: d.expenses.map(e => e.subcategoryId===editSubId ? { ...e, subcategoryName: name, categoryName: d.categories.find(c=>c.id===subCatId)?.name || e.categoryName } : e) }, actor.name, 'Category', `Updated subcategory ${name}`);
      return log({ ...d, subcategories: [...d.subcategories, { id: uid(), categoryId: subCatId, name, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] }, actor.name, 'Category', `Created subcategory ${name}`);
    });
    setSubName(''); setEditSubId('');
  };
  const toggleCat = (c: ExpenseCategory) => { if (!actor.isOwner) return; setDb(d => log({ ...d, categories: d.categories.map(x => x.id===c.id ? { ...x, active: !x.active, updatedAt: new Date().toISOString() } : x) }, actor.name, 'Category', `${!c.active ? 'Activated' : 'Deactivated'} category ${c.name}`)); };
  const toggleSub = (s: ExpenseSubcategory) => { if (!actor.isOwner) return; setDb(d => log({ ...d, subcategories: d.subcategories.map(x => x.id===s.id ? { ...x, active: !x.active, updatedAt: new Date().toISOString() } : x) }, actor.name, 'Category', `${!s.active ? 'Activated' : 'Deactivated'} subcategory ${s.name}`)); };

  // Dashboard/closing calculations
  const collections = useMemo(() => getOrderCollections(), [db.logs.length]);
  const collectionForDayStore = (storeId: string, date: string) => {
    const storeName = stores.find(s=>s.id===storeId)?.name?.toLowerCase();
    return collections.filter(c => c.date === date && (!actor.isOwner ? storeScoped(storeId) : (!storeFilter || c.storeName.toLowerCase()===storeName)));
  };
  const dayExpenses = visibleExpenses.filter(e => e.date >= dateFilter && e.date <= dateTo);
  const totals = calcTotals(dayExpenses);
  const dayCollections = collections.filter(c => c.date >= dateFilter && c.date <= dateTo && (actor.isOwner ? (!storeFilter || stores.find(s=>s.id===storeFilter)?.name.toLowerCase() === c.storeName.toLowerCase()) : canAccessStore(actor, idFromName(c.storeName))));
  const totalCollection = dayCollections.reduce((s,c)=>s+c.amount,0);
  // cash outflow should include cash-paid expenses only (salary advance included if cash) + other cash outflows = same cash expenses set
  const cashExpenseOut = dayExpenses.filter(e => e.paidVia === 'Cash').reduce((s,e)=>s+e.amount,0);
  const nonCashExpenseOut = totals.total - cashExpenseOut;
  const netCash = totalCollection - cashExpenseOut;

  function idFromName(name: string) { return name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_') || 'store'; }

  const dashStoreCols = useTableColumns('expenses_dash_stores', ['Store','Expenses','Cash Out','Bank/UPI Out','Salary Advance'], { required: ['Store','Expenses'] });
  const dashCatCols = useTableColumns('expenses_dash_categories', ['Category','Amount'], { required: ['Category','Amount'] });
  const dashRecentCols = useTableColumns('expenses_dash_recent', ['Date','Store','Category','Subcategory','Amount','Paid Via','Status'], { required: ['Date','Category','Amount','Status'] });
  const registerCols = useTableColumns('expenses_register', ['Date','Category','Subcategory','Comments','Paid Via','Amount','Proof / Bill Attachment','Status','Actions'], { required: ['Date','Category','Amount','Status','Actions'] });
  const catCols = useTableColumns('expenses_categories', ['Category','Status','Actions'], { required: ['Category','Status','Actions'] });
  const subCols = useTableColumns('expenses_subcategories', ['Category','Subcategory','Status','Actions'], { required: ['Category','Subcategory','Status','Actions'] });
  const closingCols = useTableColumns('expenses_closing', ['Metric','Amount'], { required: ['Metric','Amount'] });
  const lockAuditCols = useTableColumns('expenses_lock_audit', ['Time','Actor','Action','Details'], { required: ['Time','Action','Details'] });
  const reportCols = useTableColumns('expenses_report', ['Date','Store','Category','Subcategory','Amount','Paid Via','Status'], { required: ['Date','Store','Amount'] });
  const activityCols = useTableColumns('expenses_activity', ['Time','Actor','Category','Details'], { required: ['Time','Category','Details'] });

  const exportRows = (name: string) => {
    exportTabularData('csv', name, 'Expense Report', ['Date','Store','Scope','Category','Subcategory','Comments','Paid Via','Amount','Status'], visibleExpenses.map(e => [e.date,e.storeName,e.scope,e.categoryName,e.subcategoryName,e.comments,e.paidVia,e.amount,(e.locked?'Locked':e.status)]));
  };

  const currentTitle = TABS.find(t=>t.key===tab)?.label || 'Expenses';
  const currentDesc = TABS.find(t=>t.key===tab)?.desc || '';

  const renderForm = () => (
    <div className="exp-modal-bg" role="dialog" aria-modal="true">
      <div className="exp-modal">
        <div className="exp-modal-head">
          <div><h3>{editing ? 'Edit Expense' : 'Add Expense'}</h3><p className="exp-muted">Date/store lock is enforced. Owner-only edits for saved expenses.</p></div>
          <button type="button" className="iconbtn" onClick={()=>{setShowForm(false); setEditing(null);}} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="exp-modal-body">
          {formLocked && <div className="exp-warn">This store/date is locked. Unlock before saving changes.</div>}
          <div className="exp-grid">
            <Field label="Date"><input type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})} /></Field>
            <Field label="Scope">
              <select value={f.scope} onChange={e=>setF({...f, scope: e.target.value === 'Business' ? 'Business' : 'Store' })}>
                <option value="Store">Store Expense</option>
                <option value="Business">Business Expense</option>
              </select>
            </Field>
            <Field label="Store">
              <select value={formStoreId} disabled={!actor.isOwner && actor.assignedStoreIds.length<=1} onChange={e=>setF({...f,storeId:e.target.value})}>
                {visibleStores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Category">
              <select value={f.categoryId} onChange={e=>setF({...f,categoryId:e.target.value, subcategoryId:'', employeeId:''})}>
                <option value="">Select category</option>
                {categoriesForForm.map(c => <option key={c.id} value={c.id}>{c.name}{!c.active ? ' (inactive)' : ''}</option>)}
              </select>
            </Field>
            <Field label={isSalaryAdvance ? 'Employee (Salary Advance)' : 'Subcategory'}>
              {isSalaryAdvance ? (
                <select value={f.employeeId} onChange={e=>setF({...f,employeeId:e.target.value, subcategoryId:''})}>
                  <option value="">Select employee</option>
                  {employeeOptions.filter(e=>e.active).map(e => <option key={e.id} value={e.id}>{e.name}{e.code?` (${e.code})`:''} — {e.storeName}</option>)}
                </select>
              ) : (
                <select value={f.subcategoryId} onChange={e=>setF({...f,subcategoryId:e.target.value})}>
                  <option value="">Select subcategory</option>
                  {formSubcats.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="Payment Source">
              <select value={f.paidVia} onChange={e=>setF({...f,paidVia:e.target.value as ExpenseRecord['paidVia']})}>{paymentMethods.map(m => <option key={m} value={m}>{m}</option>)}</select>
            </Field>
            <Field label="Amount (₹)"><input type="number" min="0" step="0.01" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})} /></Field>
            <Field label="Bill / Proof Attachment">
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={async e=>{ const file=e.target.files?.[0]; if(!file) return; try { const a = await readAttachment(file); setF({...f,attachment:a}); setFormErr(''); } catch(err:any){ setFormErr(err?.message||'Invalid file'); } }} />
            </Field>
            <Field label="Comments" wide><textarea rows={3} value={f.comments} onChange={e=>setF({...f,comments:e.target.value})} placeholder="Optional comments / reason" /></Field>
          </div>
          {f.attachment && <div className="exp-attach">Attached: <button type="button" className="mini" onClick={()=>setPreview(f.attachment!)}>{f.attachment.name}</button> <button type="button" className="mini" onClick={()=>setF({...f,attachment:undefined})}>Remove</button></div>}
          {formErr && <p className="exp-err" role="alert">{formErr}</p>}
        </div>
        <div className="exp-modal-foot">
          <button type="button" className="mini" onClick={()=>{setShowForm(false); setEditing(null);}}>Cancel</button>
          <button type="button" className="primary" disabled={formLocked && !actor.isOwner} onClick={saveExpense}>{editing ? 'Update Expense' : 'Save Expense'}</button>
        </div>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {actor.isOwner && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores / Business</option>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />
          <input type="date" value={dateTo} min={dateFilter} onChange={e=>setDateTo(e.target.value)} />
        </div>
      </div>
      <div className="att-stats">
        <Stat label="Daily Collection" value={money(totalCollection)} icon={<Icon name="dashboard" size={18} />} tone="info" sub="From order/payment cache" />
        <Stat label="Operating Expenses" value={money(totals.total)} icon={<Icon name="register" size={18} />} tone="bad" sub={`${totals.count} expense entries`} />
        <Stat label="Salary Advance Paid" value={money(totals.salaryAdvance)} icon={<Icon name="reports" size={18} />} tone="warn" sub="Tracked separately" />
        <Stat label="Net Daily Cash Balance" value={money(netCash)} icon={<Icon name="check" size={18} />} tone={netCash >= 0 ? 'ok' : 'bad'} sub={`Cash out ${money(cashExpenseOut)} | Bank out ${money(nonCashExpenseOut)}`} />
      </div>
      <Card title="Store / Business Summary" icon={<Icon name="branches" size={18} />} right={<div className="att-inline">{dashStoreCols.control}</div>}>
        <Tbl head={dashStoreCols.visibleHead} rows={dashStoreCols.filterRows(visibleStores.filter(s=>storeScoped(s.id)).map(s=>{
          const ex = dayExpenses.filter(e=>e.storeId===s.id); const t=calcTotals(ex);
          return [s.name, money(t.total), money(t.cashOut), money(t.bankOut), money(t.salaryAdvance)] as ReactNode[];
        }))} empty="No stores found." />
      </Card>
      <Card title="Category Breakdown" icon={<Icon name="reports" size={18} />} right={<div className="att-inline">{dashCatCols.control}</div>}>
        <Tbl head={dashCatCols.visibleHead} rows={dashCatCols.filterRows([...totals.byCategory.entries()].sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,money(v)] as ReactNode[]))} empty="No expenses in selected period." />
      </Card>
      <Card title="Recent Expenses" icon={<Icon name="activity" size={18} />} right={<div className="att-inline">{dashRecentCols.control}<button type="button" className="mini" onClick={()=>setTab('register')}>Open Register</button></div>}>
        <Tbl head={dashRecentCols.visibleHead} rows={dashRecentCols.filterRows(visibleExpenses.slice(0,8).map(e=>[fmtDate(e.date),e.storeName,e.categoryName,e.subcategoryName||'-',money(e.amount),e.paidVia,<Badge t={e.locked?'Locked':e.status} />] as ReactNode[]))} empty="No expenses yet." />
      </Card>
    </>
  );
  const renderRegister = () => (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {actor.isOwner && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores</option>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />
          <input type="date" value={dateTo} min={dateFilter} onChange={e=>setDateTo(e.target.value)} />
          <select value={catFilter} onChange={e=>{setCatFilter(e.target.value); setSubFilter('');}}><option value="">All categories</option>{db.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={subFilter} onChange={e=>setSubFilter(e.target.value)}><option value="">All subcategories</option>{db.subcategories.filter(s=>!catFilter||s.categoryId===catFilter).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select value={payFilter} onChange={e=>setPayFilter(e.target.value)}><option value="">All payment methods</option>{paymentMethods.map(m=><option key={m} value={m}>{m}</option>)}</select>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All status</option><option value="Submitted">Submitted</option><option value="Locked">Locked</option><option value="Draft">Draft</option></select>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search comments/category/store" />
        </div>
        <div className="att-inline">
          {(actor.isOwner || actor.canCreate) && <button type="button" className="primary" onClick={openCreate}>+ Add Expense</button>}
          <button type="button" className="mini" onClick={()=>exportRows(`expenses_${dateFilter}_${dateTo}`)}>Export</button>
        </div>
      </div>
      <Card title="Daily Expense Register" icon={<Icon name="register" size={18} />} right={<div className="att-inline"><span className="muted small">{visibleExpenses.length} records</span>{registerCols.control}</div>}>
        <Tbl head={registerCols.visibleHead} rows={registerCols.filterRows(visibleExpenses.map(e => [
          fmtDate(e.date), e.categoryName, e.subcategoryName || '-', e.comments || '-', e.paidVia, money(e.amount),
          e.attachment ? <button type="button" className="mini" onClick={()=>setPreview(e.attachment!)}>View / Download</button> : <span className="muted">No proof</span>,
          <Badge t={e.locked || isLocked(db,e.storeId,e.date) ? 'Locked' : e.status} />,
          <div className="att-inline">
            <button type="button" className="mini" disabled={!actor.isOwner || e.locked || isLocked(db,e.storeId,e.date)} onClick={()=>openEdit(e)}>Edit</button>
            <button type="button" className="mini" disabled={!actor.isOwner || e.locked || isLocked(db,e.storeId,e.date)} onClick={()=>deleteExpense(e)}>Delete</button>
          </div>
        ] as ReactNode[]))} empty="No expenses found for selected filters." />
      </Card>
      <p className="exp-muted">Before lock: store users/owner can add entries as permitted. Only owner can edit saved expenses. After lock: no add/edit/delete until owner unlocks.</p>
    </>
  );
  const renderCategories = () => (
    <>
      <Card title="Category Management" icon={<Icon name="settings" size={18} />} right={<div className="att-inline">{!actor.isOwner && <Badge t="Owner Only" />}{catCols.control}</div>}>
        {!actor.isOwner ? <p className="exp-muted">Only the Business Owner can manage categories.</p> : (
          <div className="exp-inline-form">
            <input value={catName} onChange={e=>setCatName(e.target.value)} placeholder={editCatId ? 'Update category name' : 'New category name'} />
            <button type="button" className="primary" onClick={saveCategory}>{editCatId ? 'Update' : 'Add Category'}</button>
            {editCatId && <button type="button" className="mini" onClick={()=>{setEditCatId(''); setCatName('');}}>Cancel</button>}
          </div>
        )}
        <Tbl head={catCols.visibleHead} rows={catCols.filterRows(db.categories.map(c => [c.name, <Badge t={c.active?'Active':'Inactive'} />, <div className="att-inline"><button type="button" className="mini" disabled={!actor.isOwner} onClick={()=>{setEditCatId(c.id); setCatName(c.name);}}>Edit</button><button type="button" className="mini" disabled={!actor.isOwner} onClick={()=>toggleCat(c)}>{c.active?'Deactivate':'Activate'}</button></div>] as ReactNode[]))} empty="No categories." />
      </Card>
      <Card title="Subcategory Management" icon={<Icon name="settings" size={18} />} right={<div className="att-inline">{!actor.isOwner && <Badge t="Owner Only" />}{subCols.control}</div>}>
        {!actor.isOwner ? <p className="exp-muted">Only the Business Owner can manage subcategories.</p> : (
          <div className="exp-inline-form wrap">
            <select value={subCatId} onChange={e=>setSubCatId(e.target.value)}><option value="">Select category</option>{db.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input value={subName} onChange={e=>setSubName(e.target.value)} placeholder={editSubId ? 'Update subcategory' : 'New subcategory name'} />
            <button type="button" className="primary" onClick={saveSubcategory}>{editSubId ? 'Update' : 'Add Subcategory'}</button>
            {editSubId && <button type="button" className="mini" onClick={()=>{setEditSubId(''); setSubName(''); setSubCatId('');}}>Cancel</button>}
          </div>
        )}
        <Tbl head={subCols.visibleHead} rows={subCols.filterRows(db.subcategories.map(s => [db.categories.find(c=>c.id===s.categoryId)?.name || '-', s.name, <Badge t={s.active?'Active':'Inactive'} />, <div className="att-inline"><button type="button" className="mini" disabled={!actor.isOwner} onClick={()=>{setEditSubId(s.id); setSubName(s.name); setSubCatId(s.categoryId);}}>Edit</button><button type="button" className="mini" disabled={!actor.isOwner} onClick={()=>toggleSub(s)}>{s.active?'Deactivate':'Activate'}</button></div>] as ReactNode[]))} empty="No subcategories." />
        <p className="exp-muted">Salary Advance uses the employee list dynamically at entry time and preserves historical records.</p>
      </Card>
    </>
  );

  const renderClosing = () => {
    const targetStoreId = effectiveStoreId || visibleStores[0]?.id || stores[0]?.id || 'main_store';
    const targetStoreName = stores.find(s=>s.id===targetStoreId)?.name || 'Store';
    const closing = closingFor(db, targetStoreId, dateFilter);
    const locked = closing?.locked === true;
    const dayStoreExpenses = db.expenses.filter(e => e.storeId===targetStoreId && e.date===dateFilter);
    const t = calcTotals(dayStoreExpenses);
    const collection = collections.filter(c => c.date===dateFilter && c.storeName.toLowerCase() === targetStoreName.toLowerCase()).reduce((s,c)=>s+c.amount,0);
    const cashOut = dayStoreExpenses.filter(e=>e.paidVia==='Cash').reduce((s,e)=>s+e.amount,0);
    return (
      <>
        <div className="att-filter-bar">
          <div className="att-inline">
            {actor.isOwner && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">Select store</option>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
            <input type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />
            <Badge t={locked ? 'Locked' : 'Open'} />
          </div>
          <div className="att-inline">
            <button type="button" className={locked ? 'mini' : 'primary'} onClick={()=>toggleLock(targetStoreId, targetStoreName, dateFilter)} disabled={!actor.isOwner && locked}>{locked ? 'Unlock (Owner)' : 'Lock Day'}</button>
          </div>
        </div>
        <div className="att-stats">
          <Stat label="Total Daily Collection" value={money(collection)} icon={<Icon name="dashboard" size={18} />} tone="info" />
          <Stat label="Total Operating Expenses" value={money(t.total)} icon={<Icon name="register" size={18} />} tone="bad" />
          <Stat label="Total Daily Cash Outflow" value={money(cashOut)} icon={<Icon name="reports" size={18} />} tone="warn" sub="Cash-paid expenses only" />
          <Stat label="Net Daily Cash Balance" value={money(collection - cashOut)} icon={<Icon name="check" size={18} />} tone={(collection-cashOut)>=0?'ok':'bad'} />
        </div>
        <Card title="Daily Account Closing" icon={<Icon name="lock" size={18} />} right={<div className="att-inline">{closingCols.control}</div>}>
          <Tbl head={closingCols.visibleHead} rows={closingCols.filterRows([
            ['Total Daily Collection', money(collection)],
            ['Total Operating Expenses', money(t.total)],
            ['Salary Advance Paid', money(t.salaryAdvance)],
            ['Other Cash Outflows', money(Math.max(0, cashOut - t.salaryAdvance))],
            ['Total Daily Cash Outflow', money(cashOut)],
            ['Net Daily Cash Balance', money(collection - cashOut)],
            ['Bank/UPI Expense Outflow (not cash)', money(t.total - cashOut)],
          ] as ReactNode[][])} />
          <p className="exp-muted">Formula: Net Daily Cash Balance = Daily Collection - Total Daily Cash Outflow. Salary advances/owner capital are tracked separately for profit reporting.</p>
        </Card>
        <Card title="Lock / Audit" icon={<Icon name="activity" size={18} />} right={<div className="att-inline">{lockAuditCols.control}</div>}>
          <div className="exp-meta">
            <div><span>Status</span><strong>{locked ? 'Locked' : 'Open'}</strong></div>
            <div><span>Locked By</span><strong>{closing?.lockedBy || '-'}</strong></div>
            <div><span>Locked At</span><strong>{closing?.lockedAt ? new Date(closing.lockedAt).toLocaleString() : '-'}</strong></div>
            <div><span>Unlocked By</span><strong>{closing?.unlockedBy || '-'}</strong></div>
            <div><span>Correction Reason</span><strong>{closing?.correctionReason || closing?.lockReason || '-'}</strong></div>
          </div>
          <Tbl head={lockAuditCols.visibleHead} rows={lockAuditCols.filterRows((closing?.audit || []).slice().reverse().map(a => [a.at, a.actor, a.action, a.details + (a.reason ? ` (Reason: ${a.reason})` : '')] as ReactNode[]))} empty="No lock activity yet." />
        </Card>      </>
    );
  };

  const renderReports = () => (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {actor.isOwner && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores / consolidated</option>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />
          <input type="date" value={dateTo} min={dateFilter} onChange={e=>setDateTo(e.target.value)} />
        </div>
        <div className="att-inline">
          <button type="button" className="mini" onClick={()=>exportRows(`expense_report_${dateFilter}_${dateTo}`)}>Export CSV/XLSX/PDF</button>
        </div>
      </div>
      <div className="att-stats">
        <Stat label="Total Expenses" value={money(totals.total)} icon={<Icon name="register" size={18} />} tone="bad" />
        <Stat label="Cash Outflow" value={money(totals.cashOut)} icon={<Icon name="reports" size={18} />} tone="warn" />
        <Stat label="Bank/UPI Outflow" value={money(totals.bankOut)} icon={<Icon name="dashboard" size={18} />} tone="info" />
        <Stat label="Entries" value={String(totals.count)} icon={<Icon name="activity" size={18} />} />
      </div>
      <Card title="Expense Report" icon={<Icon name="reports" size={18} />} right={<div className="att-inline">{reportCols.control}</div>}>
        <Tbl head={reportCols.visibleHead} rows={reportCols.filterRows(visibleExpenses.map(e => [fmtDate(e.date), e.storeName, e.categoryName, e.subcategoryName || '-', money(e.amount), e.paidVia, <Badge t={e.locked?'Locked':e.status} />] as ReactNode[]))} empty="No report rows." />
      </Card>
    </>
  );

  const renderActivity = () => (
    <Card title="Activity History" icon={<Icon name="activity" size={18} />} right={<div className="att-inline">{activityCols.control}</div>}>
      <Tbl head={activityCols.visibleHead} rows={activityCols.filterRows(db.logs.filter(l => actor.isOwner || !l.storeId || canAccessStore(actor, l.storeId)).slice(0,200).map((l: ExpenseActivity) => [l.at, l.actor, l.category, l.text] as ReactNode[]))} empty="No activity yet." />
    </Card>
  );

  return (
    <div className={`att ${collapsed ? 'is-side-collapsed' : ''} exp-root`}>
      <aside className="att-side no-print" aria-label="Expense sidebar">
        <div className="att-side-head">
          {!collapsed && <div className="att-side-brand"><span className="att-side-badge"><Icon name="register" size={20} /></span><div className="att-side-meta"><strong>Expenses</strong></div></div>}
          <button type="button" className="att-side-toggle" onClick={()=>setCollapsed(v=>!v)} aria-label={collapsed?'Expand Expenses Panel':'Collapse Expenses Panel'} title={collapsed?'Expand Expenses Panel':'Collapse Expenses Panel'}><Icon name={collapsed?'chevronsRight':'chevronsLeft'} size={16} /></button>
        </div>
        <nav className="att-nav" aria-label="Expense sections">
          {GROUPS.map(g => (
            <div key={g.label} className="grp"><p>{g.label}</p>
              {g.keys.map(k => { const t=TABS.find(x=>x.key===k)!; return <button key={k} type="button" className={tab===k?'on':''} onClick={()=>setTab(k)} title={collapsed?t.label:undefined} aria-current={tab===k?'page':undefined}><span className="att-nav-lbl"><Icon name={t.icon} size={16} /><span>{t.label}</span></span></button>; })}
            </div>
          ))}
        </nav>
      </aside>
      <main className="att-main">
        <header className="att-head">
          <div><h2>{currentTitle}</h2><p>{currentDesc}</p></div>
          <div className="att-inline"><span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
        </header>
        {tab==='dashboard' && renderDashboard()}
        {tab==='register' && renderRegister()}
        {tab==='categories' && renderCategories()}
        {tab==='closing' && renderClosing()}
        {tab==='reports' && renderReports()}
        {tab==='activity' && renderActivity()}
      </main>
      {showForm && renderForm()}
      {unlockTarget && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true">
          <div className="exp-modal small">
            <div className="exp-modal-head"><div><h3>Unlock Day (Owner)</h3><p className="exp-muted">{unlockTarget.storeName} — {fmtDate(unlockTarget.date)}</p></div></div>
            <div className="exp-modal-body">
              <Field label="Correction reason (required)" wide><textarea rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why is this day being unlocked?" /></Field>
              <p className="exp-muted">Unlock will be audited. You can lock the day again after corrections.</p>
            </div>
            <div className="exp-modal-foot"><button type="button" className="mini" onClick={()=>setUnlockTarget(null)}>Cancel</button><button type="button" className="primary" onClick={confirmUnlock}>Unlock Day</button></div>
          </div>
        </div>
      )}
      {preview && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" onClick={()=>setPreview(null)}>
          <div className="exp-modal" onClick={e=>e.stopPropagation()}>
            <div className="exp-modal-head"><div><h3>Bill / Proof</h3><p className="exp-muted">{preview.name}</p></div><div className="att-inline"><button type="button" className="mini" onClick={()=>downloadDataUrl(preview.name, preview.dataUrl)}>Download</button><button type="button" className="iconbtn" onClick={()=>setPreview(null)}><Icon name="close" size={16} /></button></div></div>
            <div className="exp-modal-body exp-preview">{preview.type.includes('pdf') ? <iframe title="Attachment preview" src={preview.dataUrl} /> : <img src={preview.dataUrl} alt={preview.name} />}</div>
          </div>
        </div>
      )}
      {toast && <div className="att-toast no-print" role="status">{toast}</div>}
    </div>
  );
}




