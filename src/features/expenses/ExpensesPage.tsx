import { Fragment, useMemo, useState, useRef, useEffect } from 'react';
import type { ReactNode } from 'react';
import { useAuth, createDevPreviewSampleOrders } from '@/features/authentication';
import '../attendance/attendance.css';
import './expenses.css';
import { Badge, Card, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { useTableColumns } from '../attendance/attendanceColumns';
import { exportTabularData } from '../attendance/attendanceEngine';
import type {
  DailyClosing, ExpenseActivity, ExpenseAttachment, ExpenseCategory, ExpenseDb, ExpenseRecord, ExpenseSubcategory, ExpenseTab,
} from './expense.types';
import {
  addAudit, calcTotals, closingFor, fmtDate, isLocked, loadDb, log, money, saveDb, todayStr, uid, upsertClosing, BUSINESS_ID, earliestReviewDate, canReviewDate, validDate, isAdvance, isCash, finalizedFor, recordLocked, mayReadExpense, seedDb, getPayrollStatusTag,
} from './expenseEngine';
import { syncSalaryAdvancesToPayroll } from './salaryAdvanceSync';
import { getActorFromAuth, getEmployeesForAdvances, getOrderCollections, getPaymentMethods, getStores } from './expenseService';
import { attachmentUrl, deleteAttachment, downloadAttachment, mergeMigratedAttachments, migrateLegacyAttachments, releaseAttachmentUrl, saveAttachmentFile } from './expenseAttachments';

const TABS: { key: ExpenseTab; label: string; icon: 'dashboard' | 'register' | 'reports' | 'activity' | 'settings' | 'branches' | 'lock'; desc: string }[] = [
  { key: 'dashboard', label: 'Expense Dashboard', icon: 'dashboard', desc: 'Expense summary, collections, cash balance and store-wise visibility.' },
  { key: 'register', label: 'Daily Expense Register', icon: 'register', desc: 'Record, filter and manage daily business/store expenses.' },
  { key: 'categories', label: 'Category & Subcategory', icon: 'settings', desc: 'Administrative category and subcategory management.' },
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

function useExpenseDb() {
  const [db, setDbState] = useState<ExpenseDb>(() => {try{return loadDb();}catch{return seedDb();}});
  const [toast, setToast] = useState('');
  const patch = (fn: (d: ExpenseDb) => ExpenseDb): boolean => {
    try {
      const current = loadDb();
      const next = fn(current);
      saveDb(next); setDbState(next); return true;
    } catch (err) { setToast(err instanceof Error ? err.message : 'Unable to save expenses.'); return false; }
  };
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const loaded = loadDb();
        const migrated = await migrateLegacyAttachments(loaded);
        if (cancelled || migrated === loaded) return;
        const next = mergeMigratedAttachments(loadDb(), migrated);
        saveDb(next);
        if (!cancelled) setDbState(next);
      } catch { /* legacy attachments remain usable from localStorage */ }
    })();
    return () => { cancelled = true; };
  }, []);
  return { db, setDb: patch, toast, setToast };
}

function canAccessStore(actor: ReturnType<typeof getActorFromAuth>, storeId: string): boolean {
  if (!actor.canView) return false;
  if (actor.isOwner) return true;
  return actor.assignedStoreIds.length === 0 ? actor.storeId === storeId : actor.assignedStoreIds.includes(storeId);
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }): ReactNode {
  return <label className={`exp-fld${wide ? ' wide' : ''}`}><span>{label}</span>{children}</label>;
}

const EXPENSE_PREVIEW_ENABLED =
  String(import.meta.env.VITE_ENABLE_EXPENSE_PREVIEW ?? '').toLowerCase() === 'true' || import.meta.env.DEV;

export default function ExpensesPage(): ReactNode {
  const { user } = useAuth();
  // This upload contains only a local-storage prototype; keep live financial operations disabled until real APIs are integrated.
  if (!EXPENSE_PREVIEW_ENABLED) return <div className="exp-root"><p>Expense live service is not connected.</p></div>;
  const actor = getActorFromAuth((user ?? null) as unknown as Parameters<typeof getActorFromAuth>[0]);
  if (!actor.canView) return <div className="exp-root"><p>You do not have permission to view expenses.</p></div>;
  return <ExpensePreview key={JSON.stringify(actor)} actor={actor} />;
}

function ExpensePreview({actor}: {actor: ReturnType<typeof getActorFromAuth>}): ReactNode {
  const stores = useMemo(() => getStores(), []);
  const paymentMethods = useMemo(() => { const p = getPaymentMethods(); return p.length ? p : PAYMENT_FALLBACK; }, []);
  const { db, setDb, toast, setToast } = useExpenseDb();
  const [tab, setTab] = useState<ExpenseTab>(actor.isOwner ? 'dashboard' : 'register');
  const [collapsed, setCollapsed] = useState(false);
  const [storeFilter, setStoreFilter] = useState(actor.isOwner ? '' : actor.storeId);
  const [dateFilter, setDateFilter] = useState(actor.isOwner ? todayStr() : earliestReviewDate());
  const [dateTo, setDateTo] = useState(todayStr());
  const [q, setQ] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [applied, setApplied] = useState({date:actor.isOwner?todayStr():earliestReviewDate(), to:todayStr(), store:actor.isOwner?'':actor.storeId, q:'', cat:'', sub:'', pay:'', status:'', scope:''});
  const applyFilters = () => {if(!validDate(dateFilter)||!validDate(dateTo)||dateFilter>dateTo||dateTo>todayStr()||!canReviewDate(actor,dateFilter)||!canReviewDate(actor,dateTo)){setToast('Select a valid permitted date range.');return;}setApplied({date:dateFilter,to:dateTo,store:storeFilter,q,cat:catFilter,sub:subFilter,pay:payFilter,status:statusFilter,scope:scopeFilter});};
  const resetFilters = () => { const date=actor.isOwner?todayStr():earliestReviewDate(); const store=actor.isOwner?'':actor.storeId; setDateFilter(date); setDateTo(todayStr());setStoreFilter(store);setQ('');setCatFilter('');setSubFilter('');setPayFilter('');setStatusFilter('');setScopeFilter('');setApplied({date,to:todayStr(),store,q:'',cat:'',sub:'',pay:'',status:'',scope:''}); };
  const saving = useRef(false);
  const creationId = useRef(uid());
  const stagedAttachment = useRef<string | null>(null);
  const formSession = useRef(0);
  const pickToken = useRef(0);
  const [catFilter, setCatFilter] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const [payFilter, setPayFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [formErr, setFormErr] = useState('');
  const [preview, setPreview] = useState<{ attachment: ExpenseAttachment; url: string } | null>(null);
  const [reason, setReason] = useState('');
  const [unlockTarget, setUnlockTarget] = useState<DailyClosing | null>(null);
  const [expandedStores, setExpandedStores] = useState<Record<string, boolean>>({});
  const [closingBreakdownOpen, setClosingBreakdownOpen] = useState(false);

  const visibleStores = [...stores.filter(s => canAccessStore(actor, s.id)), ...(actor.isOwner ? [{id:BUSINESS_ID,name:'Business / Owner'}] : [])];
  const storeAllowed = (id:string) => visibleStores.some(s=>s.id===id);
  const mayRead = (e:ExpenseRecord) => mayReadExpense(actor,e);
  const tabAllowed = (t:ExpenseTab) => actor.isOwner || t==='register' || (t==='closing' && actor.canLock);
  const effectiveStoreId = storeFilter || (!actor.isOwner ? visibleStores[0]?.id || '' : '');
  const storeScoped = (storeId: string) => actor.isOwner ? (!storeFilter || storeFilter === storeId) : canAccessStore(actor, storeId);

  const useApplied = tab==='register' || tab==='reports';
  const filters = useApplied ? applied : {date:dateFilter,to:dateTo,store:storeFilter,q:'',cat:'',sub:'',pay:'',status:'',scope:''};
  useEffect(() => { setDashStorePage(1); }, [storeFilter, dateFilter, dateTo, db.expenses.length]);

  const visibleExpenses = db.expenses.filter(e =>
    mayRead(e) && (!filters.store || (filters.store===BUSINESS_ID ? e.scope==='Business' : e.scope==='Store' && e.storeId===filters.store)) && (!filters.scope || e.scope===filters.scope) &&
    (!filters.q || `${e.categoryName} ${e.subcategoryName} ${e.comments} ${e.storeName} ${e.paidVia}`.toLowerCase().includes(filters.q.toLowerCase())) &&
    (!filters.cat || e.categoryId === filters.cat) &&
    (!filters.sub || e.subcategoryId === filters.sub) &&
    (!filters.pay || e.paidVia === filters.pay) &&
    (!filters.status || (filters.status === 'Locked' ? recordLocked(db,e) : !recordLocked(db,e) && e.status === filters.status)) &&
    (!filters.date || e.date >= filters.date) &&
    (!filters.to || e.date <= filters.to)
  ).sort((a,b)=> (b.date+a.createdAt).localeCompare(a.date+b.createdAt));

  const categoriesForForm = db.categories.filter(c => c.active || editing?.categoryId === c.id);

  // Form state
  const blankForm = () => ({
    date: todayStr(),
    storeId: (effectiveStoreId!==BUSINESS_ID && effectiveStoreId) || visibleStores.find(s=>s.id!==BUSINESS_ID)?.id || '',
    scope: 'Store' as ExpenseRecord['scope'],
    paymentAccount: '',
    categoryId: '',
    subcategoryId: '',
    comments: '',
    paidVia: (paymentMethods[0] || 'Cash') as ExpenseRecord['paidVia'],
    amount: '',
    attachment: undefined as ExpenseAttachment | undefined,
    employeeId: '',
  });
  const [f, setF] = useState(blankForm());
  useEffect(()=>{ if(!showForm && !preview && !unlockTarget) return; const prev=document.body.style.overflow; document.body.style.overflow='hidden'; return ()=>{document.body.style.overflow=prev;}; },[showForm,preview,unlockTarget]);
  const formStoreId = f.scope === 'Business' ? BUSINESS_ID : f.storeId;
  const formLocked = isLocked(db, formStoreId, f.date);
  const selectedCategory = db.categories.find(c => c.id === f.categoryId);
  const isSalaryAdvance = !!selectedCategory && isAdvance({categoryId:selectedCategory.id,categoryName:selectedCategory.name});
  const formSubcats = db.subcategories.filter(s => s.categoryId === f.categoryId && (s.active || editing?.subcategoryId===s.id));
  const employeeOptions = useMemo(() => getEmployeesForAdvances(f.scope==='Business'?undefined:formStoreId), [formStoreId, showForm]);

  const closePreview = () => { if (preview) releaseAttachmentUrl(preview.url); setPreview(null); };
  const openPreview = async (attachment: ExpenseAttachment) => {
    try {
      const url = await attachmentUrl(attachment);
      if (!url) { setToast('Attachment file could not be found.'); return; }
      if (preview) releaseAttachmentUrl(preview.url);
      setPreview({ attachment, url });
    } catch { setToast('Attachment could not be opened.'); }
  };
  const downloadProof = async (attachment: ExpenseAttachment) => {
    try { await downloadAttachment(attachment); } catch (err) { setToast(err instanceof Error ? err.message : 'Attachment download failed.'); }
  };
  const discardStagedAttachment = () => {
    formSession.current += 1;
    const id = stagedAttachment.current;
    stagedAttachment.current = null;
    if (id) void deleteAttachment(id).catch(() => { /* best-effort cleanup */ });
  };
  const closeForm = () => { discardStagedAttachment(); setShowForm(false); setEditing(null); };
  const onPickAttachment = async (file: File | undefined) => {
    if (!file) return;
    setFormErr('');
    const session = formSession.current;
    pickToken.current += 1;
    const token = pickToken.current;
    try {
      const next = await saveAttachmentFile(file);
      if (session !== formSession.current || token !== pickToken.current) { void deleteAttachment(next.id).catch(() => { /* best-effort cleanup */ }); return; }
      const previous = stagedAttachment.current;
      stagedAttachment.current = next.id;
      setF(prev => ({ ...prev, attachment: next }));
      if (previous) void deleteAttachment(previous).catch(() => { /* best-effort cleanup */ });
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Attachment could not be stored.');
    }
  };
  const removeAttachment = () => {
    pickToken.current += 1;
    const current = f.attachment;
    if (current && current.id && current.id === stagedAttachment.current) {
      stagedAttachment.current = null;
      void deleteAttachment(current.id).catch(() => { /* best-effort cleanup */ });
    }
    setF(prev => ({ ...prev, attachment: undefined }));
  };

  const openCreate = () => { if(!actor.canCreate) return; discardStagedAttachment(); creationId.current=uid(); setEditing(null); setF(blankForm()); setFormErr(''); setShowForm(true); };
  const openEdit = (r: ExpenseRecord) => {
    if (!actor.isOwner || !mayRead(r)) { setToast('Administrative permission is required to edit saved expenses.'); return; }
    if (recordLocked(db,r)) { setToast('Unlock the day before editing locked expenses.'); return; }
    discardStagedAttachment();
    setEditing(r);
    setF({ date: r.date, storeId: r.storeId, scope: r.scope, categoryId: r.categoryId, subcategoryId: r.subcategoryId, comments: r.comments, paidVia: r.paidVia, amount: String(r.amount), attachment: r.attachment, employeeId: r.employeeId || '', paymentAccount:r.paymentAccount || '' });
    setFormErr(''); setShowForm(true);
  };

  const saveExpense = () => {
    setFormErr('');
    if (!actor.isOwner && !actor.canCreate) { setFormErr('You do not have permission to create expenses.'); return; }
    if (!editing && !actor.isOwner && !actor.canCreate) { setFormErr('Only authorized store users or owner can create expenses.'); return; }
    if (editing && !actor.isOwner) { setFormErr('Only the Business Owner can edit saved expenses.'); return; }
    if(saving.current) return;
    if(editing && (!mayRead(editing) || recordLocked(db,editing))) {setFormErr('Original expense is locked or inaccessible.');return;}
    if(f.scope==='Business' && !actor.isOwner) {setFormErr('Business expenses require administrative access.');return;}
    const store = visibleStores.find(s => s.id === formStoreId);
    if (!store) { setFormErr('Store is required.'); return; }
    if (!validDate(f.date) || f.date>todayStr() || !canReviewDate(actor,f.date)) { setFormErr('Select a valid permitted expense date.'); return; }
    if (isLocked(db, store.id, f.date)) { setFormErr('This store/date is locked. Unlock before making changes.'); return; }
    if (f.scope==='Store' && formStoreId===BUSINESS_ID) {setFormErr('Select an individual store.');return;}
    if (!f.categoryId) { setFormErr('Category is required.'); return; }
    const cat = db.categories.find(c => c.id === f.categoryId);
    if (!cat || (!cat.active && editing?.categoryId!==cat.id)) { setFormErr('Invalid or inactive category.'); return; }
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount < 0.01 || !Number.isSafeInteger(Math.round(amount*100))) { setFormErr('Enter a valid amount greater than 0.'); return; }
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
      employeeId = '';
      if (f.subcategoryId && (!sub || sub.categoryId!==cat.id || (!sub.active && editing?.subcategoryId!==sub.id))) { setFormErr('Invalid subcategory.'); return; }
      subName = sub?.name || '';
    }
    if (!paymentMethods.includes(f.paidVia) && editing?.paidVia!==f.paidVia) { setFormErr('Payment source is required.'); return; }

    const previousAttachmentId = editing?.attachment?.id;
    const record: ExpenseRecord = {
      id: editing?.id || creationId.current,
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
      paymentAccount:f.scope==='Business'?f.paymentAccount.trim():undefined,
      payrollPending: isSalaryAdvance ? true : undefined,
      payrollSyncStatus: isSalaryAdvance ? 'Pending' : undefined,
      payrollSyncError: isSalaryAdvance ? undefined : undefined,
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

    // Do not alter Payroll settlements using an unverified storage contract.
    // Existing advances may already be deducted; corrections require reconciliation.
    if(editing && isAdvance(editing) && !editing.payrollPending) {setFormErr('Legacy salary advance: reconcile with Payroll before changing this record.');return;}
    const correction = editing ? window.prompt('Reason for updating expense:')?.trim() : undefined;
    if(editing && !correction) return;
    saving.current=true;
    const ok=setDb(d=>{
      const old=editing?d.expenses.find(e=>e.id===editing.id):undefined;
      if(editing && (!old || old.deletedAt || recordLocked(d,old) || old.updatedAt!==editing.updatedAt)) throw new Error('Expense changed or is locked. Reopen it.');
      if(isLocked(d,record.storeId,record.date)) throw new Error('Selected date is locked.');
      if(!editing && d.expenses.some(e=>e.id===record.id)) throw new Error('Duplicate submission.');
      const next={...d,expenses:editing?d.expenses.map(e=>e.id===editing.id?record:e):[record,...d.expenses]};
      const snapshot=(e:ExpenseRecord)=>JSON.stringify({...e,attachment:e.attachment?.name});
      return log(next,actor.name,'Expense',`${editing?'Updated':'Created'} expense ${record.categoryName} (${money(record.amount)})`,{storeId:record.storeId,date:record.date,before:old?snapshot(old):undefined,after:snapshot(record),reason:correction});
    });
    saving.current=false;
    if(!ok) return;
    const syncResult = syncSalaryAdvancesToPayroll(db);
    stagedAttachment.current = null;
    discardStagedAttachment();
    if (previousAttachmentId && record.attachment?.id !== previousAttachmentId) void deleteAttachment(previousAttachmentId).catch(() => { /* best-effort cleanup */ });
    setShowForm(false);setEditing(null);setFormErr('');
    setToast(isSalaryAdvance?
      syncResult.error ? 'Expense saved. Sync failed: ' + syncResult.error : 'Expense saved. Payroll synchronized.'
      : editing?'Expense updated.':'Expense saved.');
  };

  const deleteExpense = (r: ExpenseRecord) => {
    if(!actor.isOwner || !mayRead(r) || recordLocked(db,r)) {setToast('Expense is locked or inaccessible.');return;}
    if(isAdvance(r) && !r.payrollPending) {setToast('Legacy salary advance must be reconciled with Payroll first.');return;}
    const why=window.prompt('Reason for deleting expense:')?.trim();if(!why)return;
    if(setDb(d=>{
      const old=d.expenses.find(e=>e.id===r.id);
      if(!old || old.deletedAt || recordLocked(d,old)) throw new Error('Expense is locked or no longer available.');
      const next={...old,deletedAt:new Date().toISOString(),deletedBy:actor.name,deletionReason:why};
      return log({...d,expenses:d.expenses.map(x=>x.id===r.id?next:x)},actor.name,'Expense',`Deleted expense ${r.categoryName} (${money(r.amount)})`,{storeId:r.storeId,date:r.date,before:JSON.stringify({...old,attachment:old.attachment?.name}),after:JSON.stringify({...next,attachment:next.attachment?.name}),reason:why});
    })) {
      const syncResult = syncSalaryAdvancesToPayroll(db);
      setToast('Expense deleted (audit retained).' + (syncResult.error ? ' Sync failed: ' + syncResult.error : ' sync complete.'));
    } else {
      setToast('Expense could not be deleted.');
    }
  };

  const toggleLock = (storeId: string, storeName: string, date: string) => {
    if(!storeAllowed(storeId) || !canReviewDate(actor,date) || date>todayStr() || finalizedFor(db,storeId,date)) {setToast('Date is inaccessible or finalized.');return;}
    const closing = closingFor(db, storeId, date);
    const locked = closing?.locked === true;
    if (locked) {
      if (!actor.canUnlock) { setToast('Owner or delegated unlock permission required.'); return; }
      setUnlockTarget(closing ?? { id: `${storeId}:${date}`, storeId, storeName, date, locked: true, audit: [] });
      setReason('');
      return;
    }
    if (!actor.canLock) { setToast('You do not have permission to lock expenses.'); return; }
    const base: DailyClosing = closing ?? { id: `${storeId}:${date}`, storeId, storeName, date, locked: false, audit: [] };
    const next: DailyClosing = addAudit({ ...base, locked: true, lockedBy: actor.name, lockedAt: new Date().toISOString(), lockReason: reason || undefined }, actor.name, 'Locked', `Locked expenses for ${storeName} on ${date}`, reason || undefined);
    // mark expenses locked
    if(!setDb(d => { if(isLocked(d,storeId,date))throw new Error('Day is already locked or finalized.'); return log(upsertClosing({ ...d, expenses: d.expenses.map(e => (storeId===BUSINESS_ID?e.scope==='Business':e.scope==='Store' && e.storeId===storeId) && e.date===date ? { ...e, locked:true,status:'Locked' } : e) }, next), actor.name, 'Lock', `Locked ${storeName} ${date}`, {storeId,date}); })) return;
    setReason(''); setToast('Day locked.');
  };

  const confirmUnlock = () => {
    if (!unlockTarget || !actor.canUnlock || finalizedFor(db,unlockTarget.storeId,unlockTarget.date)) return;
    if (!reason.trim()) { setToast('Correction reason is required to unlock.'); return; }
    const next = addAudit({ ...unlockTarget, locked: false, unlockedBy: actor.name, unlockedAt: new Date().toISOString(), correctionReason: reason.trim() }, actor.name, 'Unlocked', `Unlocked expenses for ${unlockTarget.storeName} on ${unlockTarget.date}`, reason.trim());
    if(!setDb(d => {if(finalizedFor(d,unlockTarget.storeId,unlockTarget.date) || !closingFor(d,unlockTarget.storeId,unlockTarget.date)?.locked)throw new Error('Day is finalized or already open.'); return log(upsertClosing({ ...d, expenses: d.expenses.map(e => (unlockTarget.storeId===BUSINESS_ID?e.scope==='Business':e.scope==='Store' && e.storeId===unlockTarget.storeId) && e.date===unlockTarget.date ? {...e,locked:false,status:'Submitted'} : e) }, next),actor.name,'Lock',`Unlocked ${unlockTarget.storeName} ${unlockTarget.date}`,{storeId:unlockTarget.storeId,date:unlockTarget.date,reason:reason.trim()});})) return;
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
    if(db.categories.some(c=>c.id!==editCatId && c.name.toLowerCase()===name.toLowerCase())) {setToast('Category already exists.');return;}
    if(editCatId==='c_advance' && name.toLowerCase()!=='salary advance') {setToast('Salary Advance is a Payroll-linked category.');return;}
    setDb(d => {
      if (editCatId) return log({ ...d, categories: d.categories.map(c => c.id===editCatId ? { ...c, name, updatedAt: new Date().toISOString() } : c) }, actor.name, 'Category', `Updated category ${name}`,{before:JSON.stringify(d.categories.find(c=>c.id===editCatId)),after:JSON.stringify({id:editCatId,name})});
      return log({ ...d, categories: [...d.categories, { id: uid(), name, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] }, actor.name, 'Category', `Created category ${name}`);
    });
    setCatName(''); setEditCatId('');
  };
  const saveSubcategory = () => {
    if (!actor.isOwner) return;
    const name = subName.trim(); if (!name || !subCatId) return;
    if(db.subcategories.some(s=>s.id!==editSubId && s.categoryId===subCatId && s.name.toLowerCase()===name.toLowerCase())) {setToast('Subcategory already exists.');return;}
    setDb(d => {
      if (editSubId) return log({ ...d, subcategories: d.subcategories.map(s => s.id===editSubId ? { ...s, name, categoryId: subCatId, updatedAt: new Date().toISOString() } : s) }, actor.name, 'Category', `Updated subcategory ${name}`,{before:JSON.stringify(d.subcategories.find(s=>s.id===editSubId)),after:JSON.stringify({id:editSubId,name,categoryId:subCatId})});
      return log({ ...d, subcategories: [...d.subcategories, { id: uid(), categoryId: subCatId, name, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] }, actor.name, 'Category', `Created subcategory ${name}`);
    });
    setSubName(''); setEditSubId('');
  };
  const toggleCat = (c: ExpenseCategory) => { if (!actor.isOwner) return; setDb(d => log({ ...d, categories: d.categories.map(x => x.id===c.id ? { ...x, active: !x.active, updatedAt: new Date().toISOString() } : x) }, actor.name, 'Category', `${!c.active ? 'Activated' : 'Deactivated'} category ${c.name}`)); };
  const toggleSub = (s: ExpenseSubcategory) => { if (!actor.isOwner) return; setDb(d => log({ ...d, subcategories: d.subcategories.map(x => x.id===s.id ? { ...x, active: !x.active, updatedAt: new Date().toISOString() } : x) }, actor.name, 'Category', `${!s.active ? 'Activated' : 'Deactivated'} subcategory ${s.name}`)); };

  // Sample order snapshots are estimates, not an authoritative payment ledger.
  const collections = getOrderCollections(createDevPreviewSampleOrders());
  const dayExpenses = visibleExpenses;
  const totals = calcTotals(dayExpenses);
  const dayCollections = collections.filter(c=>(!filters.date || c.date>=filters.date) && (!filters.to || c.date<=filters.to) && canReviewDate(actor,c.date) && visibleStores.some(s=>s.id!==BUSINESS_ID && canAccessStore(actor,s.id) && (!filters.store || filters.store===s.id) && s.name.toLowerCase()===c.storeName.toLowerCase()));
  const totalCollection = dayCollections.reduce((s,c)=>s+c.amount,0);
  const cashCollection = dayCollections.filter(c=>isCash(c.mode)).reduce((s,c)=>s+c.amount,0);
  const cashExpenseOut = totals.storeCashOut;
  const nonCashExpenseOut = totals.bankOut;
  const netCash = cashCollection - cashExpenseOut;
  const periodStore = effectiveStoreId || visibleStores[0]?.id || '';
  const finalize = () => {
    if(!actor.canFinalize || !storeAllowed(periodStore) || !validDate(dateFilter) || !validDate(dateTo) || dateFilter>dateTo || dateTo>todayStr()) {setToast('Select a valid completed date range and store.');return;}
    if(!window.confirm('Finalize selected period? All expenses in this period will be locked.'))return;
    if(setDb(d=>{
      if((d.periods||[]).some(p=>p.finalized && p.storeId===periodStore && p.from<=dateTo && p.to>=dateFilter))throw new Error('An overlapping period is already finalized.');
      return log({...d,periods:[...(d.periods||[]),{id:uid(),storeId:periodStore,from:dateFilter,to:dateTo,finalized:true,actor:actor.name,at:new Date().toISOString()}]},actor.name,'Finalization',`Finalized ${dateFilter} to ${dateTo}`,{storeId:periodStore,date:dateFilter});
    }))setToast('Period finalized.');
  };
  const reopen = (id:string) => {
    if(!actor.canFinalize)return; const why=window.prompt('Reason for reopening period:')?.trim();if(!why)return;
    if(setDb(d=>{ const period=(d.periods||[]).find(p=>p.id===id && p.finalized);if(!period || !storeAllowed(period.storeId))throw new Error('Period not available.');return log({...d,periods:(d.periods||[]).map(p=>p.id===id?{...p,finalized:false,reason:why}:p)},actor.name,'Finalization',`Reopened ${period.from} to ${period.to}`,{storeId:period.storeId,date:period.from,reason:why});}))setToast('Period reopened. Existing daily locks remain.');
  };
  const [dashStorePage, setDashStorePage] = useState(1);
  const dashStoreCols = useTableColumns('expenses_dash_stores', ['Store / Business','Total Expenses','Cash Out','Bank / UPI Out','Salary Advance'], { required: ['Store / Business','Total Expenses'], adaptivePopover: true });
  const dashRecentCols = useTableColumns('expenses_dash_recent', ['Date','Store','Category','Subcategory','Amount','Paid Via','Status'], { required: ['Date','Category','Amount','Status'], adaptivePopover: true });
  const registerCols = useTableColumns('expenses_register', ['Date','Store','Scope','Category','Subcategory','Comments','Paid Via','Amount','Proof / Bill Attachment','Status','Actions'], { required: ['Date','Category','Amount','Status','Actions'], adaptivePopover: true });
  const catCols = useTableColumns('expenses_categories', ['Category','Status','Actions'], { required: ['Category','Status','Actions'], adaptivePopover: true });
  const subCols = useTableColumns('expenses_subcategories', ['Category','Subcategory','Status','Actions'], { required: ['Category','Subcategory','Status','Actions'], adaptivePopover: true });
  const closingCols = useTableColumns('expenses_closing', ['Metric','Amount'], { required: ['Metric','Amount'], adaptivePopover: true });
  const lockAuditCols = useTableColumns('expenses_lock_audit', ['Time','Actor','Action','Details'], { required: ['Time','Action','Details'], adaptivePopover: true });
  const reportCols = useTableColumns('expenses_report', ['Date','Store','Scope','Category','Subcategory','Amount','Paid Via','Status'], { required: ['Date','Store','Amount'], adaptivePopover: true });
  const periodCols = useTableColumns('expenses_periods', ['From','To','Status','Actor','Reason','Actions'], {required:['From','To','Status','Actions'], adaptivePopover: true });
  const activityCols = useTableColumns('expenses_activity', ['Time','Actor','Category','Details','Before','After','Reason'], { required: ['Time','Category','Details'], adaptivePopover: true });

  const exportRows = (name: string) => {
    if(!actor.canExport)return;
    const safe=(v:string)=>/^[=+@\-\t\r]/.test(v)?"'"+v:v;
    exportTabularData('csv', name, 'Expense Report', ['Date','Store','Scope','Category','Subcategory','Comments','Paid Via','Account','Amount','Status'], visibleExpenses.map(e => [e.date,safe(e.storeName),e.scope,safe(e.categoryName),safe(e.subcategoryName),safe(e.comments),safe(e.paidVia),safe(e.paymentAccount||''),e.amount,(recordLocked(db,e)?'Locked':e.status)]));
  };

  const currentTitle = TABS.find(t=>t.key===tab)?.label || 'Expenses';
  const currentDesc = TABS.find(t=>t.key===tab)?.desc || '';

  const renderForm = () => (
    <div className="exp-modal-bg" role="dialog" aria-modal="true">
      <div className="exp-modal">
        <div className="exp-modal-head">
          <div><h3>{editing ? 'Edit Expense' : 'Add Expense'}</h3><p className="exp-muted">Date/store lock is enforced. Administrative edits for saved expenses.</p></div>
          <button type="button" className="iconbtn" onClick={closeForm} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="exp-modal-body">
          {formLocked && <div className="exp-warn">This store/date is locked. Unlock before saving changes.</div>}
          <div className="exp-grid">
            <Field label="Date"><input type="date" value={f.date} min={actor.isOwner?undefined:earliestReviewDate()} max={todayStr()} onChange={e=>setF({...f,date:e.target.value})} /></Field>
            <Field label="Scope">
              <select value={f.scope} onChange={e=>setF({...f, scope: e.target.value === 'Business' ? 'Business' : 'Store', employeeId:'', storeId:visibleStores.find(s=>s.id!==BUSINESS_ID)?.id || '' })}>
                <option value="Store">Store Expense</option>
                {actor.isOwner && <option value="Business">Business / Owner Expense</option>}
              </select>
            </Field>
            <Field label="Store">
              <select value={formStoreId} disabled={f.scope==='Business' || (!actor.isOwner && actor.assignedStoreIds.length<=1)} onChange={e=>setF({...f,storeId:e.target.value,employeeId:''})}>
                {visibleStores.filter(s=>f.scope==='Business'?s.id===BUSINESS_ID:s.id!==BUSINESS_ID).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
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
                  {employeeOptions.filter(e=>e.active).map(e => <option key={e.id} value={e.id}>{e.name}{e.code?` (${e.code})`:''} - {e.storeName}</option>)}
                </select>
              ) : (
                <select value={f.subcategoryId} onChange={e=>setF({...f,subcategoryId:e.target.value})}>
                  <option value="">Select subcategory</option>
                  {formSubcats.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="Payment Source">
              <select value={f.paidVia} onChange={e=>setF({...f,paidVia:e.target.value as ExpenseRecord['paidVia']})}>{[...new Set([...paymentMethods,...(editing?[editing.paidVia]:[])])].map(m => <option key={m} value={m}>{m}</option>)}</select>
            </Field>
            {f.scope==='Business' && <Field label="Owner payment account / reference"><input value={f.paymentAccount} onChange={e=>setF({...f,paymentAccount:e.target.value})} placeholder="Account reference (not account credentials)" /></Field>}
            <Field label="Amount (₹)"><input type="number" min="0" step="0.01" value={f.amount} onChange={e=>setF({...f,amount:e.target.value})} /></Field>
            <Field label="Bill / Proof Attachment">
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e=>{ const file=e.target.files?.[0]; e.target.value=''; void onPickAttachment(file); }} />
              <span className="exp-muted">PDF, JPG, JPEG or PNG up to 5 MB. Choosing another file replaces the current attachment.</span>
            </Field>
            <Field label="Comments" wide><textarea rows={3} value={f.comments} onChange={e=>setF({...f,comments:e.target.value})} placeholder="Optional comments / reason" /></Field>
          </div>
          {f.attachment && <div className="exp-attach">
            <span className="exp-attach-name" title={f.attachment.name}>{f.attachment.name}</span>
            <button type="button" className="mini" onClick={()=>{ if (f.attachment) void openPreview(f.attachment); }}>View</button>
            <button type="button" className="mini" onClick={()=>{ if (f.attachment) void downloadProof(f.attachment); }}>Download</button>
            <button type="button" className="mini" onClick={removeAttachment}>Remove</button>
          </div>}
          {formErr && <p className="exp-err" role="alert">{formErr}</p>}
        </div>
        <div className="exp-modal-foot">
          <button type="button" className="mini" onClick={closeForm}>Cancel</button>
          <button type="button" className="primary" disabled={formLocked} onClick={saveExpense}>{editing ? 'Update Expense' : 'Save Expense'}</button>
        </div>
      </div>
    </div>
  );

  const renderDashboard = () => {
    const storeRows = visibleStores.filter(s=>storeScoped(s.id)).map(s=>{
      const ex = dayExpenses.filter(e=>s.id===BUSINESS_ID?e.scope==='Business':e.scope==='Store' && e.storeId===s.id);
      const t = calcTotals(ex);
      const cats = [...ex.reduce((m,e)=>{ const key=`${e.categoryId}||${e.subcategoryId||'-'}`; const cur=m.get(key)||{category:e.categoryName||'-',sub:e.subcategoryName||'-',amount:0}; cur.amount+=Number(e.amount)||0; m.set(key,cur); return m; }, new Map<string,{category:string;sub:string;amount:number}>()).values()]
        .sort((a,b)=>b.amount-a.amount || a.category.localeCompare(b.category) || a.sub.localeCompare(b.sub));
      return { id:s.id, name:s.name, total:t.total, cashOut:t.cashOut, bankOut:t.bankOut, salaryAdvance:t.salaryAdvance, cats };
    });
    const sumPageSize = 10;
    const sumTotalPages = Math.max(1, Math.ceil(storeRows.length / sumPageSize));
    const sumPage = Math.min(dashStorePage, sumTotalPages);
    const sumStart = (sumPage - 1) * sumPageSize;
    const sumPaged = storeRows.slice(sumStart, sumStart + sumPageSize);
    const sumCols = [
      { key:'Store / Business', req:true, render:(r:typeof storeRows[number]) => <button type="button" className="exp-row-toggle" onClick={()=>setExpandedStores(p=>({...p,[r.id]:!p[r.id]}))} aria-expanded={!!expandedStores[r.id]} aria-label={`${expandedStores[r.id]?'Collapse':'Expand'} ${r.name}`}><Icon name={expandedStores[r.id] ? 'chevronDown' : 'chevronRight'} size={14} /><span>{r.name}</span></button> },
      { key:'Total Expenses', req:true, render:(r:typeof storeRows[number]) => money(r.total) },
      { key:'Cash Out', req:false, render:(r:typeof storeRows[number]) => money(r.cashOut) },
      { key:'Bank / UPI Out', req:false, render:(r:typeof storeRows[number]) => money(r.bankOut) },
      { key:'Salary Advance', req:false, render:(r:typeof storeRows[number]) => money(r.salaryAdvance) },
    ] as const;
    const visibleSumCols = dashStoreCols.visibleIndices.map(i=>sumCols[i]).filter(Boolean);
    return (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {(actor.isOwner || visibleStores.length>1) && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores / Business</option>{visibleStores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="date" value={dateFilter} min={actor.isOwner?undefined:earliestReviewDate()} max={todayStr()} onChange={e=>setDateFilter(e.target.value)} />
          <input type="date" value={dateTo} min={dateFilter} max={todayStr()} onChange={e=>setDateTo(e.target.value)} />
        </div>
      </div>
      <div className="att-stats exp-stats">
        <Stat label="Daily Collection" value={money(totalCollection)} icon={<Icon name="dashboard" size={18} />} tone="info" sub="From sample order snapshots" />
        <Stat label="Operating Expenses" value={money(totals.operating)} icon={<Icon name="register" size={18} />} tone="bad" sub={`${totals.count} expense entries`} />
        <Stat label="Salary Advance" value={money(totals.salaryAdvance)} icon={<Icon name="reports" size={18} />} tone="warn" sub="Tracked separately" />
        <Stat label="Net Store Cash Movement" value={money(netCash)} icon={<Icon name="check" size={18} />} tone={netCash >= 0 ? 'ok' : 'bad'} sub={`Cash out ${money(cashExpenseOut)} | Bank out ${money(nonCashExpenseOut)}`} />
      </div>
      <Card title="Store / Business Summary" icon={<Icon name="branches" size={18} />} right={<div className="att-inline">{dashStoreCols.control}</div>}>
        {storeRows.length===0 ? <p className="att-empty">No stores found.</p> : (
          <div className="att-tbl-wrap">
            <div className="att-scroll">
              <table>
                <thead><tr>{visibleSumCols.map(c=><th key={c.key}>{c.key}</th>)}</tr></thead>
                <tbody>
                  {sumPaged.map(r=>(
                    <Fragment key={r.id}>
                      <tr>{visibleSumCols.map(c=><td key={c.key}>{c.render(r)}</td>)}</tr>
                      {expandedStores[r.id] && (
                        <tr className="exp-detail-row">
                          <td colSpan={visibleSumCols.length}>
                            <div className="exp-detail-wrap">
                              <div className="exp-detail-title">Category / Subcategory Breakdown</div>
                              {r.cats.length===0 ? <p className="exp-muted">No expenses in selected period.</p> : (
                                <table className="exp-detail-table">
                                  <thead><tr><th>Category</th><th>Subcategory</th><th>Expense Amount</th></tr></thead>
                                  <tbody>{r.cats.map((c,i)=>(<tr key={`${c.category}-${c.sub}-${i}`}><td>{c.category}</td><td>{c.sub}</td><td>{money(c.amount)}</td></tr>))}</tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="att-pag" role="navigation" aria-label="Table pagination">
              <div className="att-pag-size"><span>Rows per page:</span><select className="att-pag-select" aria-label="Rows per page" value={sumPageSize} disabled><option value={sumPageSize}>{sumPageSize}</option></select></div>
              <span className="att-pag-range">{sumStart + 1}–{Math.min(sumStart + sumPageSize, storeRows.length)} of {storeRows.length}</span>
              <div className="att-pag-ctrl">
                <button type="button" className="att-pag-icon-btn" disabled={sumPage <= 1} onClick={()=>setDashStorePage(1)} aria-label="First page" title="First page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg></button>
                <button type="button" className="att-pag-icon-btn" disabled={sumPage <= 1} onClick={()=>setDashStorePage(sumPage-1)} aria-label="Previous page" title="Previous page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg></button>
                <button type="button" className="att-pag-icon-btn" disabled={sumPage >= sumTotalPages} onClick={()=>setDashStorePage(sumPage+1)} aria-label="Next page" title="Next page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg></button>
                <button type="button" className="att-pag-icon-btn" disabled={sumPage >= sumTotalPages} onClick={()=>setDashStorePage(sumTotalPages)} aria-label="Last page" title="Last page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg></button>
              </div>
            </div>
          </div>
        )}
      </Card>
      <Card title="Recent Expenses" icon={<Icon name="activity" size={18} />} right={<div className="att-inline">{dashRecentCols.control}<button type="button" className="mini" onClick={()=>setTab('register')}>Open Register</button></div>}>
        <Tbl head={dashRecentCols.visibleHead} rows={dashRecentCols.filterRows(visibleExpenses.slice(0,8).map(e=>[fmtDate(e.date),e.storeName,e.categoryName,e.subcategoryName||'-',money(e.amount),e.paidVia,<Badge t={recordLocked(db,e)?'Locked':e.status} />] as ReactNode[]))} empty="No expenses yet." />
      </Card>
    </>
  );
  };
  const renderRegister = () => (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {(actor.isOwner || visibleStores.length>1) && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}>{actor.isOwner&&<option value="">All stores</option>}{visibleStores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="date" value={dateFilter} min={actor.isOwner?undefined:earliestReviewDate()} max={todayStr()} onChange={e=>setDateFilter(e.target.value)} />
          <input type="date" value={dateTo} min={dateFilter} max={todayStr()} onChange={e=>setDateTo(e.target.value)} />
          <select value={scopeFilter} onChange={e=>setScopeFilter(e.target.value)}><option value="">All scopes</option><option value="Store">Store</option>{actor.isOwner&&<option value="Business">Business / Owner</option>}</select>
          <select value={catFilter} onChange={e=>{setCatFilter(e.target.value); setSubFilter('');}}><option value="">All categories</option>{db.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={subFilter} onChange={e=>setSubFilter(e.target.value)}><option value="">All subcategories</option>{[...new Map(db.expenses.filter(e=>mayRead(e) && (!catFilter||e.categoryId===catFilter) && e.subcategoryId).map(e=>[e.subcategoryId,e.subcategoryName])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
          <select value={payFilter} onChange={e=>setPayFilter(e.target.value)}><option value="">All payment methods</option>{paymentMethods.map(m=><option key={m} value={m}>{m}</option>)}</select>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All status</option><option value="Submitted">Submitted</option><option value="Locked">Locked</option><option value="Draft">Draft</option></select>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search comments/category/store" />
        </div>
        <div className="att-inline">
          {(actor.isOwner || actor.canCreate) && <button type="button" className="primary" onClick={openCreate}>+ Add Expense</button>}
          <button type="button" className="primary" onClick={applyFilters}>Apply</button><button type="button" className="mini" onClick={resetFilters}>Reset</button>
          {actor.canExport && <><button type="button" className="mini" onClick={()=>exportRows(`expenses_${applied.date}_${applied.to}`)}>CSV Export</button><button type="button" className="mini" onClick={()=>window.print()}>Print</button></>}
        </div>
      </div>
      <Card title="Daily Expense Register" icon={<Icon name="register" size={18} />} right={<div className="att-inline"><span className="muted small">{visibleExpenses.length} records</span>{registerCols.control}</div>}>
        <Tbl className="exp-register-tbl" colClassName={(_, label) => {
          const m: Record<string, string> = { Date:'exp-col-date', Store:'exp-col-store', Scope:'exp-col-scope', Category:'exp-col-category', Subcategory:'exp-col-subcategory', Comments:'exp-col-comments', 'Paid Via':'exp-col-paid', Amount:'exp-col-amount', 'Proof / Bill Attachment':'exp-col-proof', Status:'exp-col-status', Actions:'exp-col-actions' };
          return m[label] || '';
        }} head={registerCols.visibleHead} rows={registerCols.filterRows(visibleExpenses.map(e => [
          fmtDate(e.date), e.scope==='Business'?'Business / Owner':e.storeName, e.scope, e.categoryName, e.subcategoryName || '-', <span className="exp-comments" title={e.comments || ''}>{e.comments || '-'}</span>, e.paidVia+(e.paymentAccount?' / '+e.paymentAccount:''),           <span className="exp-amount">{money(e.amount)}{isSalaryAdvance && e.payrollSyncStatus && (
            <span className={getPayrollStatusTag(e.payrollSyncStatus).class}>{getPayrollStatusTag(e.payrollSyncStatus).text}</span>
          )}</span>,
          e.attachment ? <div className="att-inline exp-proof-cell"><span className="exp-attach-name" title={e.attachment.name}>{e.attachment.name}</span><button type="button" className="mini" title="View attachment" aria-label={`View ${e.attachment.name}`} onClick={()=>{ if (e.attachment) void openPreview(e.attachment); }}><Icon name="eye" size={14} /></button><button type="button" className="mini" title="Download attachment" aria-label={`Download ${e.attachment.name}`} onClick={()=>{ if (e.attachment) void downloadProof(e.attachment); }}><Icon name="download" size={14} /></button></div> : <span className="muted">No proof</span>,
          <Badge t={recordLocked(db,e) ? 'Locked' : e.status} />,
          <div className="att-inline exp-actions">
            <button type="button" className="mini" disabled={!actor.isOwner || recordLocked(db,e)} onClick={()=>openEdit(e)}>Edit</button>
            <button type="button" className="mini" disabled={!actor.isOwner || recordLocked(db,e)} onClick={()=>deleteExpense(e)}>Delete</button>
          </div>
        ] as ReactNode[]))} empty="No expenses found for selected filters." />
      </Card>
      <p className="exp-muted">{actor.isOwner?'Administrators can correct open records.':'Only the latest five calendar days of assigned store expenses are available.'} Locked or finalized records cannot be changed.</p>
    </>
  );
  const renderCategories = () => (
    <>
      <Card title="Category Management" icon={<Icon name="settings" size={18} />} right={<div className="att-inline">{!actor.isOwner && <Badge t="Owner Only" />}{catCols.control}</div>}>
        {!actor.isOwner ? <p className="exp-muted">Only authorized administrators can manage categories.</p> : (
          <div className="exp-inline-form">
            <input value={catName} onChange={e=>setCatName(e.target.value)} placeholder={editCatId ? 'Update category name' : 'New category name'} />
            <button type="button" className="primary" onClick={saveCategory}>{editCatId ? 'Update' : 'Add Category'}</button>
            {editCatId && <button type="button" className="mini" onClick={()=>{setEditCatId(''); setCatName('');}}>Cancel</button>}
          </div>
        )}
        <Tbl head={catCols.visibleHead} rows={catCols.filterRows(db.categories.map(c => [c.name, <Badge t={c.active?'Active':'Inactive'} />, <div className="att-inline"><button type="button" className="mini" disabled={!actor.isOwner} onClick={()=>{setEditCatId(c.id); setCatName(c.name);}}>Edit</button><button type="button" className="mini" disabled={!actor.isOwner} onClick={()=>toggleCat(c)}>{c.active?'Deactivate':'Activate'}</button></div>] as ReactNode[]))} empty="No categories." />
      </Card>
      <Card title="Subcategory Management" icon={<Icon name="settings" size={18} />} right={<div className="att-inline">{!actor.isOwner && <Badge t="Owner Only" />}{subCols.control}</div>}>
        {!actor.isOwner ? <p className="exp-muted">Only authorized administrators can manage subcategories.</p> : (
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
    const targetStoreId = periodStore;
    const targetStoreName = visibleStores.find(s=>s.id===targetStoreId)?.name || 'Store';
    const closing = closingFor(db, targetStoreId, dateFilter);
    const finalized = !!finalizedFor(db,targetStoreId,dateFilter);
    const locked = isLocked(db,targetStoreId,dateFilter);
    const dayStoreExpenses = db.expenses.filter(e => mayRead(e) && (targetStoreId===BUSINESS_ID?e.scope==='Business':e.scope==='Store' && e.storeId===targetStoreId) && e.date===dateFilter);
    const t = calcTotals(dayStoreExpenses);
    const collection = collections.filter(c => c.date===dateFilter && c.storeName.toLowerCase() === targetStoreName.toLowerCase()).reduce((s,c)=>s+c.amount,0);
    const cashOut = t.storeCashOut;
    const cashIn=collections.filter(c=>c.date===dateFilter && c.storeName.toLowerCase()===targetStoreName.toLowerCase() && isCash(c.mode)).reduce((s,c)=>s+c.amount,0);
    const netCashMovement = cashIn - cashOut;
    const netBusinessAmount = collection - t.operating;
    const accessible=storeAllowed(targetStoreId)&&canReviewDate(actor,dateFilter);
    if(!accessible && !actor.isOwner) return <p>Choose a permitted store and date.</p>;
    const lockDisabledReason = !targetStoreId ? 'Select a store.' : finalized ? 'Period is finalized.' : !accessible ? 'Selected store/date is not accessible.' : locked ? (!actor.canUnlock ? 'Owner or EXPENSE_UNLOCK permission required.' : '') : (!actor.canLock ? 'You do not have permission to lock this day.' : '');
    const closingSummaryRows: ReactNode[][] = [
      [<span className="exp-fin-label"><span className="exp-dot exp-dot-info" aria-hidden="true" />Total Daily Collection</span>, <span className="exp-fin-amount exp-fin-info">{money(collection)}</span>],
      [<span className="exp-fin-label"><span className="exp-dot exp-dot-info" aria-hidden="true" />Cash Collection</span>, <span className="exp-fin-amount exp-fin-info">{money(cashIn)}</span>],
      [<span className="exp-fin-label"><span className="exp-dot exp-dot-bad" aria-hidden="true" />Operating Expenses<button type="button" className="exp-fin-expand" onClick={()=>setClosingBreakdownOpen(v=>!v)} aria-expanded={closingBreakdownOpen} aria-controls="exp-closing-breakdown" aria-label={closingBreakdownOpen ? 'Hide payment breakdown' : 'Show payment breakdown'} title={closingBreakdownOpen ? 'Hide breakdown' : 'View breakdown'}><Icon name={closingBreakdownOpen ? 'chevronDown' : 'chevronRight'} size={14} /></button></span>, <span className="exp-fin-amount exp-fin-bad">{money(t.operating)}</span>],
      ...(closingBreakdownOpen ? [
        [<span className="exp-fin-label exp-fin-detail"><span className="exp-dot exp-dot-bad" aria-hidden="true" />Cash Expenses</span>, <span className="exp-fin-amount exp-fin-bad">{money(cashOut - t.cashCapitalOut)}</span>],
        [<span className="exp-fin-label exp-fin-detail"><span className="exp-dot exp-dot-muted" aria-hidden="true" />Bank / UPI Expenses</span>, <span className="exp-fin-amount exp-fin-muted">{money(t.bankOut)}</span>],
        [<span className="exp-fin-label exp-fin-detail"><span className="exp-dot exp-dot-muted" aria-hidden="true" />Other Payment Expenses</span>, <span className="exp-fin-amount exp-fin-muted">{money(t.otherOut)}</span>],
        [<span className="exp-fin-label exp-fin-detail exp-fin-detail-sep"><span className="exp-dot exp-dot-warn" aria-hidden="true" />Capital Outflows <span className="exp-fin-note">(not operating expense)</span></span>, <span className="exp-fin-amount exp-fin-warn">{money(t.cashCapitalOut)}</span>],
      ] as ReactNode[][] : []),
      [<span className="exp-fin-label"><span className="exp-dot exp-dot-warn" aria-hidden="true" />Salary Advance Paid</span>, <span className="exp-fin-amount exp-fin-warn">{money(t.salaryAdvance)}</span>],
      [<span className="exp-fin-label"><span className="exp-dot exp-dot-bad" aria-hidden="true" />Total Store Cash Outflow</span>, <span className="exp-fin-amount exp-fin-bad">{money(cashOut)}</span>],
      [<span className="exp-fin-label"><span className={`exp-dot ${netCashMovement>=0?'exp-dot-ok':'exp-dot-bad'}`} aria-hidden="true" />Net Store Cash Movement</span>, <span className={`exp-fin-amount ${netCashMovement>=0?'exp-fin-ok':'exp-fin-bad'}`}>{money(netCashMovement)}</span>],
      [<span className="exp-fin-label"><span className={`exp-dot ${netBusinessAmount>=0?'exp-dot-ok':'exp-dot-bad'}`} aria-hidden="true" />Net Business Amount</span>, <span className={`exp-fin-amount ${netBusinessAmount>=0?'exp-fin-ok':'exp-fin-bad'}`}>{money(netBusinessAmount)}</span>],
    ];
    return (
      <>
        <div className="att-filter-bar">
          <div className="att-inline">
            {(actor.isOwner || visibleStores.length>1) && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}>{actor.isOwner&&<option value="">Select store</option>}{visibleStores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
            <input type="date" value={dateFilter} min={actor.isOwner?undefined:earliestReviewDate()} max={todayStr()} onChange={e=>setDateFilter(e.target.value)} />
            <Badge t={finalized?'Finalized':locked ? 'Locked' : 'Open'} />
          </div>
          <div className="att-inline">
            <button type="button" className={locked ? 'mini' : 'primary'} onClick={()=>toggleLock(targetStoreId, targetStoreName, dateFilter)} disabled={!targetStoreId || !accessible || finalized || (locked?!actor.canUnlock:!actor.canLock)} title={lockDisabledReason || undefined}>{finalized?'Finalized':locked?'Unlock (Owner)':'Lock Day'}</button>
            {lockDisabledReason && <span className="exp-muted">{lockDisabledReason}</span>}
          </div>
        </div>
        <div className="att-stats">
          <Stat label="Total Daily Collection" value={money(collection)} icon={<Icon name="dashboard" size={18} />} tone="info" sub="Sample estimate" />
          <Stat label="Total Operating Expenses" value={money(t.operating)} icon={<Icon name="register" size={18} />} tone="bad" />
          <Stat label="Total Daily Cash Outflow" value={money(cashOut)} icon={<Icon name="reports" size={18} />} tone="warn" sub="Cash-paid expenses only" />
          <Stat label="Net Store Cash Movement" value={money(cashIn - cashOut)} icon={<Icon name="check" size={18} />} tone={(cashIn-cashOut)>=0?'ok':'bad'} />
        </div>
        <Card title="Daily Account Closing" icon={<Icon name="lock" size={18} />} right={<div className="att-inline">{closingCols.control}</div>}>
          <div className="exp-closing-summary" id="exp-closing-breakdown">
            <Tbl head={closingCols.visibleHead} rows={closingCols.filterRows(closingSummaryRows)} rowClassName={(_r,i)=>{ const last=closingCols.filterRows(closingSummaryRows).length-1; if(i===last-1) return `exp-fin-net ${netCashMovement>=0?'is-pos':'is-neg'}`; if(i===last) return `exp-fin-net ${netBusinessAmount>=0?'is-pos':'is-neg'}`; return closingBreakdownOpen && i>2 && i<7 ? 'exp-fin-child' : ''; }} />
          </div>
          <p className="exp-muted">Formula: Net Store Cash Movement = Cash Collection - Store-funded Cash Outflow. Bank/UPI and owner-funded amounts are shown in breakdown and are not deducted as physical store cash. Net cash movement is not business profit.</p>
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
        </Card>
        {actor.canFinalize && <Card title="Financial Period Finalization" icon={<Icon name="lock" size={18} />} right={periodCols.control}>
          <div className="att-inline"><span>{targetStoreName}</span><input aria-label="Period start" type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)}/><input aria-label="Period end" type="date" value={dateTo} min={dateFilter} max={todayStr()} onChange={e=>setDateTo(e.target.value)}/><button className="primary" type="button" onClick={finalize}>Finalize Period</button></div>
          <Tbl head={periodCols.visibleHead} rows={periodCols.filterRows((db.periods||[]).filter(p=>p.storeId===targetStoreId).map(p=>[p.from,p.to,p.finalized?'Finalized':'Reopened',p.actor,p.reason||'-',p.finalized?<button className="mini" type="button" onClick={()=>reopen(p.id)}>Reopen</button>:'-'] as ReactNode[]))} empty="No finalized periods." />
        </Card>}
      </>
    );
  };

  const renderReports = () => (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {(actor.isOwner || visibleStores.length>1) && <select value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores / consolidated</option>{visibleStores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="date" value={dateFilter} min={actor.isOwner?undefined:earliestReviewDate()} max={todayStr()} onChange={e=>setDateFilter(e.target.value)} />
          <input type="date" value={dateTo} min={dateFilter} max={todayStr()} onChange={e=>setDateTo(e.target.value)} />
        </div>
        <div className="att-inline">
          <select value={scopeFilter} onChange={e=>setScopeFilter(e.target.value)}><option value="">All scopes</option><option value="Store">Store</option><option value="Business">Business / Owner</option></select>
          <select value={catFilter} onChange={e=>{setCatFilter(e.target.value);setSubFilter('');}}><option value="">All categories</option>{db.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={subFilter} onChange={e=>setSubFilter(e.target.value)}><option value="">All subcategories</option>{[...new Map(db.expenses.filter(e=>mayRead(e) && (!catFilter||e.categoryId===catFilter) && e.subcategoryId).map(e=>[e.subcategoryId,e.subcategoryName])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
          <select value={payFilter} onChange={e=>setPayFilter(e.target.value)}><option value="">All payments</option>{paymentMethods.map(m=><option key={m}>{m}</option>)}</select><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search expenses" />
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All status</option><option>Submitted</option><option>Locked</option><option>Draft</option></select>
          <button type="button" className="primary" onClick={applyFilters}>Apply</button><button type="button" className="mini" onClick={resetFilters}>Reset</button>
          <button type="button" className="mini" onClick={()=>exportRows(`expense_report_${applied.date}_${applied.to}`)}>CSV Export</button><button type="button" className="mini" onClick={()=>window.print()}>Print</button>
        </div>
      </div>
      <div className="att-stats">
        <Stat label="Total Expenses" value={money(totals.total)} icon={<Icon name="register" size={18} />} tone="bad" />
        <Stat label="Cash Outflow" value={money(totals.cashOut)} icon={<Icon name="reports" size={18} />} tone="warn" />
        <Stat label="Bank/UPI Outflow" value={money(totals.bankOut)} icon={<Icon name="dashboard" size={18} />} tone="info" />
        <Stat label="Entries" value={String(totals.count)} icon={<Icon name="activity" size={18} />} />
        <Stat label="Estimated Collection" value={money(totalCollection)} icon={<Icon name="dashboard" size={18}/>} sub="Sample order snapshots"/>
        <Stat label="Operating Expenses" value={money(totals.operating)} icon={<Icon name="register" size={18}/>} />
        <Stat label="Salary Advance" value={money(totals.salaryAdvance)} icon={<Icon name="reports" size={18}/>} />
        <Stat label="Net Business Amount" value={money(totalCollection-totals.operating)} icon={<Icon name="check" size={18}/>} sub="Not accounting profit"/>
      </div>
      <Card title="Expense Report" icon={<Icon name="reports" size={18} />} right={<div className="att-inline">{reportCols.control}</div>}>
        <Tbl head={reportCols.visibleHead} rows={reportCols.filterRows(visibleExpenses.map(e => [fmtDate(e.date), e.scope==='Business'?'Business / Owner':e.storeName, e.scope, e.categoryName, e.subcategoryName || '-', money(e.amount), e.paidVia, <Badge t={recordLocked(db,e)?'Locked':e.status} />] as ReactNode[]))} empty="No report rows." />
      </Card>
    </>
  );

  const renderActivity = () => (
    <Card title="Activity History" icon={<Icon name="activity" size={18} />} right={<div className="att-inline">{activityCols.control}</div>}>
      <Tbl head={activityCols.visibleHead} rows={activityCols.filterRows(db.logs.filter(l => actor.isOwner || !l.storeId || canAccessStore(actor, l.storeId)).map((l: ExpenseActivity) => [l.at, l.actor, l.category, l.text, l.before?<details><summary>View</summary><pre className="exp-audit-json">{l.before}</pre></details>:'-',l.after?<details><summary>View</summary><pre className="exp-audit-json">{l.after}</pre></details>:'-',l.reason||'-'] as ReactNode[]))} empty="No activity yet." />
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
          {GROUPS.filter(g=>g.keys.some(tabAllowed)).map(g => (
            <div key={g.label} className="grp"><p>{g.label}</p>
              {g.keys.filter(tabAllowed).map(k => { const t=TABS.find(x=>x.key===k)!; return <button key={k} type="button" className={tab===k?'on':''} onClick={()=>setTab(k)} title={collapsed?t.label:undefined} aria-current={tab===k?'page':undefined}><span className="att-nav-lbl"><Icon name={t.icon} size={16} /><span>{t.label}</span></span></button>; })}
            </div>
          ))}
        </nav>
      </aside>
      <main className="att-main">
        <header className="att-head">
          <div><h2>{currentTitle}</h2><p>{currentDesc}</p></div>
          <div className="att-inline"><span className="exp-demo-badge" title="Isolated sample-data preview. Live financial APIs are not connected."></span><span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
        </header>
        {/* Development preview indicator retained (hidden from demo UI). Pending integration: live financial APIs, secure receipt storage, Payroll settlement.
        <p className="exp-preview-notice no-print">Development preview only - use a separate browser profile with sample store and employee data. Live financial APIs, secure receipt storage and Payroll settlement are not connected.</p> */}
        {tab==='dashboard' && tabAllowed(tab) && renderDashboard()}
        {tab==='register' && tabAllowed(tab) && renderRegister()}
        {tab==='categories' && tabAllowed(tab) && renderCategories()}
        {tab==='closing' && tabAllowed(tab) && renderClosing()}
        {tab==='reports' && tabAllowed(tab) && renderReports()}
        {tab==='activity' && tabAllowed(tab) && renderActivity()}
      </main>
      {showForm && renderForm()}
      {unlockTarget && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true">
          <div className="exp-modal small">
            <div className="exp-modal-head"><div><h3>Unlock Day (Owner)</h3><p className="exp-muted">{unlockTarget.storeName} - {fmtDate(unlockTarget.date)}</p></div></div>
            <div className="exp-modal-body">
              <Field label="Correction reason (required)" wide><textarea rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why is this day being unlocked?" /></Field>
              <p className="exp-muted">Unlock will be audited. You can lock the day again after corrections.</p>
            </div>
            <div className="exp-modal-foot"><button type="button" className="mini" onClick={()=>setUnlockTarget(null)}>Cancel</button><button type="button" className="primary" onClick={confirmUnlock}>Unlock Day</button></div>
          </div>
        </div>
      )}
      {preview && (
        <div className="exp-modal-bg" role="dialog" aria-modal="true" onClick={closePreview}>
          <div className="exp-modal" onClick={e=>e.stopPropagation()}>
            <div className="exp-modal-head"><div><h3>Bill / Proof</h3><p className="exp-muted">{preview.attachment.name}</p></div><div className="att-inline"><button type="button" className="mini" onClick={()=>void downloadProof(preview.attachment)}>Download</button><button type="button" className="iconbtn" onClick={closePreview} aria-label="Close"><Icon name="close" size={16} /></button></div></div>
            <div className="exp-modal-body exp-preview">{preview.attachment.type.includes('pdf') ? <iframe title="Attachment preview" src={preview.url} sandbox="" /> : <img src={preview.url} alt={preview.attachment.name} />}</div>
          </div>
        </div>
      )}
      {toast && <div className="att-toast no-print" role="status">{toast}</div>}
    </div>
  );
}




