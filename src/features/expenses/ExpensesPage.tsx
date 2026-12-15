import { useMemo, useState, useRef, useEffect } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAuth, createDevPreviewSampleOrders } from '@/features/authentication';
import '../attendance/attendance.css';
import './expenses.css';
import { Badge, Card, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { useTableColumns } from '../attendance/attendanceColumns';
import { exportTabularData } from '../attendance/attendanceEngine';
import type {
  DailyClosing, ExpenseActivity, ExpenseAttachment, ExpenseCategory, ExpenseDb, ExpenseRecord, ExpenseStatus, ExpenseSubcategory, ExpenseTab,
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
  // Original label preserved for restoration: 'Daily Account Closing' - 'Date/store-wise lock, unlock and daily cash position.'
  { key: 'closing', label: 'Daily Account Review', icon: 'lock', desc: 'Date/store-wise financial summary and daily cash position.' },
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

type RegisterColumnKey =
  | 'Date'
  | 'Store'
  | 'Scope'
  | 'Category'
  | 'Subcategory'
  | 'Comments'
  | 'Paid Via'
  | 'Amount'
  | 'Proof / Bill Attachment'
  | 'Status';

type ColumnFilterKind = 'date' | 'number' | 'text' | 'dropdown' | 'attachment';

type DateCondition = 'between' | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';
type NumberCondition = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between';
type TextCondition = 'contains' | 'notContains' | 'eq' | 'neq' | 'startsWith' | 'endsWith' | 'empty' | 'notEmpty';
type DropdownCondition = 'eq' | 'neq' | 'in';
type AttachmentCondition = 'has' | 'none' | 'contains';
type AnyColumnCondition = DateCondition | NumberCondition | TextCondition | DropdownCondition | AttachmentCondition;

interface ColumnFilterSpec {
  condition: AnyColumnCondition;
  value?: string;
  valueTo?: string;
  selected?: string[];
}

type RegisterColumnFilters = Partial<Record<RegisterColumnKey, ColumnFilterSpec>>;

interface ColumnFilterMeta {
  kind: ColumnFilterKind;
  title: string;
  valueLabel: string;
}

type ActivityColumnKey = 'Time' | 'Actor' | 'Category' | 'Details' | 'Before' | 'After' | 'Reason';
type ActivityColumnFilters = Partial<Record<ActivityColumnKey, ColumnFilterSpec>>;

type DashSummaryColumnKey =
  | 'Store / Business'
  | 'Category'
  | 'Subcategory'
  | 'Expense Amount (\u20B9)'
  | 'Total Expenses'
  | 'Cash Out'
  | 'Bank / UPI Out'
  | 'Salary Advance';

interface DashSummaryRow {
  key: string;
  storeName: string;
  category: string;
  subcategory: string;
  expenseAmount: number;
  isFirstForStore: boolean;
  total: number;
  cashOut: number;
  bankOut: number;
  salaryAdvance: number;
}

const FILTERABLE_COLUMNS: Record<RegisterColumnKey, ColumnFilterMeta> = {
  Date: { kind: 'date', title: 'Filter Date', valueLabel: 'Date' },
  Store: { kind: 'dropdown', title: 'Filter Store', valueLabel: 'Store' },
  Scope: { kind: 'dropdown', title: 'Filter Scope', valueLabel: 'Scope' },
  Category: { kind: 'dropdown', title: 'Filter Category', valueLabel: 'Category' },
  Subcategory: { kind: 'dropdown', title: 'Filter Subcategory', valueLabel: 'Subcategory' },
  Comments: { kind: 'text', title: 'Filter Comments', valueLabel: 'Comments' },
  'Paid Via': { kind: 'dropdown', title: 'Filter Payment Method', valueLabel: 'Payment Method' },
  Amount: { kind: 'number', title: 'Filter Amount', valueLabel: 'Amount (\u20B9)' },
  'Proof / Bill Attachment': { kind: 'attachment', title: 'Filter Attachment', valueLabel: 'File Name' },
  Status: { kind: 'dropdown', title: 'Filter Status', valueLabel: 'Status' },
};

const DASH_SUMMARY_FILTERABLE_COLUMNS: Record<DashSummaryColumnKey, ColumnFilterMeta> = {
  'Store / Business': { kind: 'dropdown', title: 'Filter Store / Business', valueLabel: 'Store / Business' },
  Category: { kind: 'dropdown', title: 'Filter Category', valueLabel: 'Category' },
  Subcategory: { kind: 'dropdown', title: 'Filter Subcategory', valueLabel: 'Subcategory' },
  'Expense Amount (\u20B9)': { kind: 'number', title: 'Filter Expense Amount', valueLabel: 'Expense Amount (\u20B9)' },
  'Total Expenses': { kind: 'number', title: 'Filter Total Expenses', valueLabel: 'Total Expenses (\u20B9)' },
  'Cash Out': { kind: 'number', title: 'Filter Cash Out', valueLabel: 'Cash Out (\u20B9)' },
  'Bank / UPI Out': { kind: 'number', title: 'Filter Bank / UPI Out', valueLabel: 'Bank / UPI Out (\u20B9)' },
  'Salary Advance': { kind: 'number', title: 'Filter Salary Advance', valueLabel: 'Salary Advance (\u20B9)' },
};

const ACTIVITY_FILTERABLE_COLUMNS: Record<ActivityColumnKey, ColumnFilterMeta> = {
  Time: { kind: 'date', title: 'Filter Time / Date', valueLabel: 'Date' },
  Actor: { kind: 'dropdown', title: 'Filter Actor', valueLabel: 'Actor' },
  Category: { kind: 'dropdown', title: 'Filter Category', valueLabel: 'Category' },
  Details: { kind: 'text', title: 'Filter Details', valueLabel: 'Details' },
  Before: { kind: 'text', title: 'Filter Before', valueLabel: 'Before' },
  After: { kind: 'text', title: 'Filter After', valueLabel: 'After' },
  Reason: { kind: 'text', title: 'Filter Reason', valueLabel: 'Reason' },
};

const CONDITION_OPTIONS: Record<ColumnFilterKind, { value: AnyColumnCondition; label: string }[]> = {
  date: [
    { value: 'between', label: 'Start Date & End Date (Between)' },
    { value: 'eq', label: 'Equal To' },
    { value: 'neq', label: 'Not Equal To' },
    { value: 'gt', label: 'Greater Than' },
    { value: 'gte', label: 'Greater Than or Equal To' },
    { value: 'lt', label: 'Less Than' },
    { value: 'lte', label: 'Less Than or Equal To' },
  ],
  number: [
    { value: 'eq', label: 'Equal To' },
    { value: 'neq', label: 'Not Equal To' },
    { value: 'gt', label: 'Greater Than' },
    { value: 'gte', label: 'Greater Than or Equal To' },
    { value: 'lt', label: 'Less Than' },
    { value: 'lte', label: 'Less Than or Equal To' },
    { value: 'between', label: 'Between' },
  ],
  text: [
    { value: 'contains', label: 'Contains' },
    { value: 'notContains', label: 'Does Not Contain' },
    { value: 'eq', label: 'Equal To' },
    { value: 'neq', label: 'Not Equal To' },
    { value: 'startsWith', label: 'Starts With' },
    { value: 'endsWith', label: 'Ends With' },
    { value: 'empty', label: 'Is Empty' },
    { value: 'notEmpty', label: 'Is Not Empty' },
  ],
  dropdown: [
    { value: 'eq', label: 'Equal To' },
    { value: 'neq', label: 'Not Equal To' },
    { value: 'in', label: 'Multiple Value Selection' },
  ],
  attachment: [
    { value: 'has', label: 'Has Attachment' },
    { value: 'none', label: 'No Attachment' },
    { value: 'contains', label: 'File Name Contains' },
  ],
};

function defaultFilterSpec(kind: ColumnFilterKind): ColumnFilterSpec {
  switch (kind) {
    case 'date':
      return { condition: 'between', value: '', valueTo: '' };
    case 'number':
      return { condition: 'gt', value: '', valueTo: '' };
    case 'text':
      return { condition: 'contains', value: '' };
    case 'dropdown':
      return { condition: 'eq', value: '', selected: [] };
    case 'attachment':
      return { condition: 'has', value: '' };
  }
}

function isColumnFilterActive(kind: ColumnFilterKind, spec?: ColumnFilterSpec): boolean {
  if (!spec) return false;
  switch (kind) {
    case 'date':
      return spec.condition === 'between'
        ? Boolean(spec.value?.trim() || spec.valueTo?.trim())
        : Boolean(spec.value?.trim());
    case 'number':
      return spec.condition === 'between'
        ? Boolean(spec.value?.trim() || spec.valueTo?.trim())
        : Boolean(spec.value?.trim());
    case 'text':
      if (spec.condition === 'empty' || spec.condition === 'notEmpty') return true;
      return Boolean(spec.value?.trim());
    case 'dropdown':
      if (spec.condition === 'in') return Boolean(spec.selected && spec.selected.length > 0);
      return Boolean(spec.value);
    case 'attachment':
      if (spec.condition === 'has' || spec.condition === 'none') return true;
      return Boolean(spec.value?.trim());
  }
}

function extractDateKey(ts: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(ts);
  if (m) return m[1];
  const dt = new Date(ts);
  if (Number.isNaN(dt.getTime())) return '';
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function evalDateFilter(d: string, spec: ColumnFilterSpec): boolean {
  const from = spec.value?.trim() || '';
  const to = spec.valueTo?.trim() || '';
  if (spec.condition === 'between') return (!from || (Boolean(d) && d >= from)) && (!to || (Boolean(d) && d <= to));
  if (!from) return true;
  if (!d) return spec.condition === 'neq';
  if (spec.condition === 'eq') return d === from;
  if (spec.condition === 'neq') return d !== from;
  if (spec.condition === 'gt') return d > from;
  if (spec.condition === 'gte') return d >= from;
  if (spec.condition === 'lt') return d < from;
  if (spec.condition === 'lte') return d <= from;
  return true;
}

function evalTextFilter(rawText: string, spec: ColumnFilterSpec): boolean {
  const raw = rawText.trim();
  const lower = raw.toLowerCase();
  const needle = (spec.value || '').trim().toLowerCase();
  if (spec.condition === 'empty') return raw === '';
  if (spec.condition === 'notEmpty') return raw !== '';
  if (!needle) return true;
  if (spec.condition === 'contains') return lower.includes(needle);
  if (spec.condition === 'notContains') return !lower.includes(needle);
  if (spec.condition === 'eq') return lower === needle;
  if (spec.condition === 'neq') return lower !== needle;
  if (spec.condition === 'startsWith') return lower.startsWith(needle);
  if (spec.condition === 'endsWith') return lower.endsWith(needle);
  return true;
}

function evalDropdownFilter(val: string, spec: ColumnFilterSpec): boolean {
  if (spec.condition === 'in') {
    const list = spec.selected ?? [];
    return list.length === 0 || list.includes(val);
  }
  const target = spec.value ?? '';
  if (!target) return true;
  return spec.condition === 'neq' ? val !== target : val === target;
}

function evalNumberFilter(numVal: number | null, spec: ColumnFilterSpec): boolean {
  if (numVal === null || !Number.isFinite(numVal)) return false;
  const aCents = Math.round(numVal * 100);
  if (spec.condition === 'between') {
    const hasMin = Boolean(spec.value?.trim());
    const hasMax = Boolean(spec.valueTo?.trim());
    const min = hasMin ? Number(spec.value) : -Infinity;
    const max = hasMax ? Number(spec.valueTo) : Infinity;
    if ((hasMin && !Number.isFinite(min)) || (hasMax && !Number.isFinite(max))) return true;
    return (!hasMin || aCents >= Math.round(min * 100)) && (!hasMax || aCents <= Math.round(max * 100));
  }
  if (!spec.value?.trim()) return true;
  const target = Number(spec.value);
  if (!Number.isFinite(target)) return true;
  const tCents = Math.round(target * 100);
  if (spec.condition === 'eq') return aCents === tCents;
  if (spec.condition === 'neq') return aCents !== tCents;
  if (spec.condition === 'gt') return aCents > tCents;
  if (spec.condition === 'gte') return aCents >= tCents;
  if (spec.condition === 'lt') return aCents < tCents;
  if (spec.condition === 'lte') return aCents <= tCents;
  return true;
}

function matchesColumnFilter(
  col: RegisterColumnKey,
  spec: ColumnFilterSpec,
  e: ExpenseRecord,
  db: ExpenseDb,
): boolean {
  switch (col) {
    case 'Date':
      return evalDateFilter(e.date, spec);
    case 'Amount':
      return evalNumberFilter(Number(e.amount), spec);
    case 'Comments':
      return evalTextFilter(e.comments || '', spec);
    case 'Proof / Bill Attachment': {
      if (spec.condition === 'has') return Boolean(e.attachment);
      if (spec.condition === 'none') return !e.attachment;
      const needle = (spec.value || '').trim().toLowerCase();
      if (!needle) return true;
      return (e.attachment?.name || '').toLowerCase().includes(needle);
    }
    case 'Store':
    case 'Scope':
    case 'Category':
    case 'Subcategory':
    case 'Paid Via':
    case 'Status': {
      const val =
        col === 'Store'
          ? e.scope === 'Business'
            ? 'Business / Owner'
            : e.storeName
          : col === 'Scope'
            ? e.scope
            : col === 'Category'
              ? e.categoryName
              : col === 'Subcategory'
                ? e.subcategoryName || '-'
                : col === 'Paid Via'
                  ? e.paidVia
                  : recordLocked(db, e)
                    ? 'Locked'
                    : e.status;
      return evalDropdownFilter(val, spec);
    }
  }
}

function matchesActivityColumnFilter(
  col: ActivityColumnKey,
  spec: ColumnFilterSpec,
  l: ExpenseActivity,
): boolean {
  switch (col) {
    case 'Time':
      return evalDateFilter(extractDateKey(l.at), spec);
    case 'Actor':
      return evalDropdownFilter(l.actor || '', spec);
    case 'Category':
      return evalDropdownFilter(l.category || '', spec);
    case 'Details':
      return evalTextFilter(l.text || '', spec);
    case 'Before':
      return evalTextFilter(l.before || '', spec);
    case 'After':
      return evalTextFilter(l.after || '', spec);
    case 'Reason':
      return evalTextFilter(l.reason || '', spec);
  }
}

function matchesDashSummaryFilter(
  col: DashSummaryColumnKey,
  spec: ColumnFilterSpec,
  r: DashSummaryRow,
): boolean {
  switch (col) {
    case 'Store / Business':
      return evalDropdownFilter(r.storeName, spec);
    case 'Category':
      return evalDropdownFilter(r.category, spec);
    case 'Subcategory':
      return evalDropdownFilter(r.subcategory, spec);
    case 'Expense Amount (\u20B9)':
      return evalNumberFilter(r.expenseAmount, spec);
    case 'Total Expenses':
      return evalNumberFilter(r.isFirstForStore ? r.total : null, spec);
    case 'Cash Out':
      return evalNumberFilter(r.isFirstForStore ? r.cashOut : null, spec);
    case 'Bank / UPI Out':
      return evalNumberFilter(r.isFirstForStore ? r.bankOut : null, spec);
    case 'Salary Advance':
      return evalNumberFilter(r.isFirstForStore ? r.salaryAdvance : null, spec);
  }
}

function FilterFunnelIcon({ active = false }: { active?: boolean }): ReactNode {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
  );
}

interface ColumnFilterPopoverProps<K extends string = RegisterColumnKey> {
  col: K;
  meta: ColumnFilterMeta;
  anchorEl: HTMLButtonElement;
  initialSpec?: ColumnFilterSpec;
  options?: string[];
  onApply: (col: K, spec: ColumnFilterSpec | null) => void;
  onClear: (col: K) => void;
  onClose: () => void;
}

function ColumnFilterPopover<K extends string = RegisterColumnKey>({
  col,
  meta,
  anchorEl,
  initialSpec,
  options = [],
  onApply,
  onClear,
  onClose,
}: ColumnFilterPopoverProps<K>): ReactNode {
  const [draft, setDraft] = useState<ColumnFilterSpec>(() =>
    initialSpec
      ? { ...initialSpec, selected: initialSpec.selected ? [...initialSpec.selected] : [] }
      : defaultFilterSpec(meta.kind),
  );
  const [err, setErr] = useState('');
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number }>(() => {
    const rect = anchorEl.getBoundingClientRect();
    const width = Math.min(284, Math.max(220, window.innerWidth - 16));
    const left = Math.min(Math.max(8, rect.left - 8), window.innerWidth - width - 8);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(200, Math.min(390, openUp ? spaceAbove : spaceBelow));
    const top = openUp ? Math.max(8, rect.top - Math.min(300, maxHeight) - 6) : rect.bottom + 6;
    return { top, left, width, maxHeight };
  });

  useEffect(() => {
    const updatePosition = (): void => {
      const rect = anchorEl.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        onClose();
        return;
      }
      const width = Math.min(284, Math.max(220, window.innerWidth - 16));
      const left = Math.min(Math.max(8, rect.left - 8), window.innerWidth - width - 8);
      const popH = popRef.current?.offsetHeight || 260;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < popH && spaceAbove > spaceBelow;
      const maxHeight = Math.max(180, Math.min(390, openUp ? spaceAbove : spaceBelow));
      const top = openUp ? Math.max(8, rect.top - Math.min(popH, maxHeight) - 6) : rect.bottom + 6;
      setPos({ top, left, width, maxHeight });
    };
    updatePosition();

    const onDown = (ev: MouseEvent): void => {
      const target = ev.target as Node | null;
      if (anchorEl.contains(target) || popRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        onClose();
      }
    };
    const onScroll = (ev: Event): void => {
      if (popRef.current?.contains(ev.target as Node)) return;
      updatePosition();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchorEl, onClose]);

  const handleSubmit = (): void => {
    setErr('');
    if (meta.kind === 'date' && draft.condition === 'between') {
      const from = draft.value?.trim() || '';
      const to = draft.valueTo?.trim() || '';
      if (from && to && from > to) {
        setErr('Start Date must be on or before End Date.');
        return;
      }
    }
    if (meta.kind === 'number') {
      if (draft.condition === 'between') {
        const hasMin = Boolean(draft.value?.trim());
        const hasMax = Boolean(draft.valueTo?.trim());
        const min = Number(draft.value);
        const max = Number(draft.valueTo);
        if ((hasMin && !Number.isFinite(min)) || (hasMax && !Number.isFinite(max))) {
          setErr('Enter valid numeric amounts.');
          return;
        }
        if (hasMin && hasMax && min > max) {
          setErr('Minimum amount must be less than or equal to maximum.');
          return;
        }
      } else if (draft.value?.trim() && !Number.isFinite(Number(draft.value))) {
        setErr('Enter a valid numeric amount.');
        return;
      }
    }
    if (!isColumnFilterActive(meta.kind, draft)) {
      onApply(col, null);
      return;
    }
    onApply(col, draft);
  };

  const handleConditionChange = (nextCond: AnyColumnCondition): void => {
    setErr('');
    setDraft(prev => ({
      ...prev,
      condition: nextCond,
    }));
  };

  const toggleMultiValue = (val: string): void => {
    setErr('');
    setDraft(prev => {
      const current = prev.selected ?? [];
      const exists = current.includes(val);
      return {
        ...prev,
        selected: exists ? current.filter(x => x !== val) : [...current, val],
      };
    });
  };

  const hideTextValue =
    (meta.kind === 'text' && (draft.condition === 'empty' || draft.condition === 'notEmpty')) ||
    (meta.kind === 'attachment' && (draft.condition === 'has' || draft.condition === 'none'));

  const node = (
    <div
      ref={popRef}
      className="exp-col-filter-pop"
      role="dialog"
      aria-label={meta.title}
      style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
      onKeyDown={ev => {
        if (ev.key === 'Enter' && (ev.target as HTMLElement).tagName === 'INPUT') {
          ev.preventDefault();
          handleSubmit();
        }
      }}
    >
      <div className="exp-cf-head">
        <strong>{meta.title}</strong>
        <span className="exp-cf-head-ico">
          <FilterFunnelIcon active={isColumnFilterActive(meta.kind, initialSpec)} />
        </span>
      </div>

      <label className="exp-cf-fld">
        <span>Condition</span>
        <select
          aria-label={`${col} filter condition`}
          value={draft.condition}
          onChange={e => handleConditionChange(e.target.value as AnyColumnCondition)}
        >
          {CONDITION_OPTIONS[meta.kind].map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      {meta.kind === 'date' && draft.condition === 'between' && (
        <div className="exp-cf-range">
          <label className="exp-cf-fld">
            <span>Start Date</span>
            <input
              type="date"
              aria-label="Start Date"
              value={draft.value || ''}
              onChange={e => { setErr(''); setDraft(p => ({ ...p, value: e.target.value })); }}
            />
          </label>
          <label className="exp-cf-fld">
            <span>End Date</span>
            <input
              type="date"
              aria-label="End Date"
              value={draft.valueTo || ''}
              onChange={e => { setErr(''); setDraft(p => ({ ...p, valueTo: e.target.value })); }}
            />
          </label>
        </div>
      )}

      {meta.kind === 'date' && draft.condition !== 'between' && (
        <label className="exp-cf-fld">
          <span>{meta.valueLabel}</span>
          <input
            type="date"
            aria-label={meta.valueLabel}
            value={draft.value || ''}
            onChange={e => { setErr(''); setDraft(p => ({ ...p, value: e.target.value })); }}
          />
        </label>
      )}

      {meta.kind === 'number' && draft.condition === 'between' && (
        <div className="exp-cf-range">
          <label className="exp-cf-fld">
            <span>Min Amount ({'\u20B9'})</span>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              aria-label="Min Amount"
              value={draft.value || ''}
              onChange={e => { setErr(''); setDraft(p => ({ ...p, value: e.target.value })); }}
            />
          </label>
          <label className="exp-cf-fld">
            <span>Max Amount ({'\u20B9'})</span>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="5000"
              aria-label="Max Amount"
              value={draft.valueTo || ''}
              onChange={e => { setErr(''); setDraft(p => ({ ...p, valueTo: e.target.value })); }}
            />
          </label>
        </div>
      )}

      {meta.kind === 'number' && draft.condition !== 'between' && (
        <label className="exp-cf-fld">
          <span>{meta.valueLabel}</span>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="1000"
            aria-label={meta.valueLabel}
            value={draft.value || ''}
            onChange={e => { setErr(''); setDraft(p => ({ ...p, value: e.target.value })); }}
          />
        </label>
      )}

      {(meta.kind === 'text' || meta.kind === 'attachment') && !hideTextValue && (
        <label className="exp-cf-fld">
          <span>{meta.valueLabel}</span>
          <input
            type="text"
            placeholder={meta.kind === 'attachment' ? 'Enter file name...' : 'Enter text...'}
            aria-label={meta.valueLabel}
            value={draft.value || ''}
            onChange={e => { setErr(''); setDraft(p => ({ ...p, value: e.target.value })); }}
          />
        </label>
      )}

      {meta.kind === 'dropdown' && draft.condition !== 'in' && (
        <label className="exp-cf-fld">
          <span>{meta.valueLabel}</span>
          <select
            aria-label={meta.valueLabel}
            value={draft.value || ''}
            onChange={e => { setErr(''); setDraft(p => ({ ...p, value: e.target.value })); }}
          >
            <option value="">Select {meta.valueLabel.toLowerCase()}</option>
            {options.map(opt => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      )}

      {meta.kind === 'dropdown' && draft.condition === 'in' && (
        <div className="exp-cf-fld">
          <div className="exp-cf-multi-head">
            <span>Select Values ({(draft.selected ?? []).length})</span>
            {options.length > 0 && (
              <button
                type="button"
                className="exp-cf-link"
                onClick={() =>
                  setDraft(p => ({
                    ...p,
                    selected: (p.selected ?? []).length === options.length ? [] : [...options],
                  }))
                }
              >
                {(draft.selected ?? []).length === options.length ? 'Uncheck all' : 'Check all'}
              </button>
            )}
          </div>
          <div className="exp-cf-checklist" role="group" aria-label={`Select ${meta.valueLabel} values`}>
            {options.length === 0 ? (
              <span className="exp-cf-empty">No options available</span>
            ) : (
              options.map(opt => {
                const checked = (draft.selected ?? []).includes(opt);
                return (
                  <label key={opt} className={`exp-cf-checkitem${checked ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMultiValue(opt)}
                    />
                    <span>{opt}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}

      {err && <p className="exp-cf-err" role="alert">{err}</p>}

      <div className="exp-cf-foot">
        <button type="button" className="exp-cf-clear" onClick={() => onClear(col)}>
          Clear
        </button>
        <button type="button" className="exp-cf-apply" onClick={handleSubmit}>
          Apply
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}

function useColumnFilterState<K extends string>(
  columnMeta: Record<K, ColumnFilterMeta>,
  onFilterChange?: () => void,
) {
  const [filters, setFilters] = useState<Partial<Record<K, ColumnFilterSpec>>>({});
  const [openFilter, setOpenFilter] = useState<{ col: K; anchorEl: HTMLButtonElement } | null>(null);

  const activeEntries = useMemo(
    () =>
      (Object.entries(filters) as [K, ColumnFilterSpec][]).filter(
        ([col, spec]) => Boolean(spec && col in columnMeta && isColumnFilterActive(columnMeta[col].kind, spec)),
      ),
    [filters, columnMeta],
  );

  const hasActive = activeEntries.length > 0;

  const toggle = (col: K, btn: HTMLButtonElement): void => {
    setOpenFilter(prev => (prev?.col === col ? null : { col, anchorEl: btn }));
  };

  const apply = (col: K, spec: ColumnFilterSpec | null): void => {
    setFilters(prev => {
      const next = { ...prev };
      if (!spec) {
        delete next[col];
      } else {
        next[col] = spec;
      }
      return next;
    });
    setOpenFilter(null);
    onFilterChange?.();
  };

  const clear = (col: K): void => {
    apply(col, null);
  };

  const clearAll = (): void => {
    setFilters({});
    setOpenFilter(null);
    onFilterChange?.();
  };

  const renderHead = (label: string, displayOverride?: string): ReactNode => {
    const displayLabel = displayOverride ?? label;
    if (!(label in columnMeta)) {
      return <span className="exp-th-label">{displayLabel}</span>;
    }
    const colKey = label as K;
    const active = isColumnFilterActive(columnMeta[colKey].kind, filters[colKey]);
    const isOpen = openFilter?.col === colKey;
    return (
      <div className="exp-th-inner">
        <span className="exp-th-label">{displayLabel}</span>
        <button
          type="button"
          className={`exp-th-filter-btn${active ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}
          aria-label={`Filter ${displayLabel}`}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          title={active ? `${displayLabel} filter active` : `Filter ${displayLabel}`}
          onClick={ev => toggle(colKey, ev.currentTarget)}
        >
          <FilterFunnelIcon active={active} />
        </button>
      </div>
    );
  };

  return {
    filters,
    openFilter,
    activeEntries,
    hasActive,
    apply,
    clear,
    clearAll,
    close: () => setOpenFilter(null),
    renderHead,
  };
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
  const [closingBreakdownOpen, setClosingBreakdownOpen] = useState(false);
  const visibleStores = useMemo(
    () => [
      ...stores.filter(s => canAccessStore(actor, s.id)),
      ...(actor.isOwner ? [{ id: BUSINESS_ID, name: 'Business / Owner' }] : []),
    ],
    [stores, actor],
  );
  const storeAllowed = (id:string) => visibleStores.some(s=>s.id===id);
  const mayRead = (e:ExpenseRecord) => mayReadExpense(actor,e);
  const tabAllowed = (t:ExpenseTab) => actor.isOwner || t==='register' || (t==='closing' && actor.canLock);
  const effectiveStoreId = storeFilter || (!actor.isOwner ? visibleStores[0]?.id || '' : '');
  const defaultInlineStore =
    (effectiveStoreId && effectiveStoreId !== BUSINESS_ID ? effectiveStoreId : '') ||
    visibleStores.find(s => s.id !== BUSINESS_ID)?.id ||
    '';
  const [inlineStore, setInlineStore] = useState<string>(defaultInlineStore);
  const [inlineScope, setInlineScope] = useState<'Store' | 'Business'>('Store');
  const [inlineDate, setInlineDate] = useState<string>(todayStr());
  const [inlineCategory, setInlineCategory] = useState<string>('');
  const [inlineSubcategory, setInlineSubcategory] = useState<string>('');
  const [inlineAmount, setInlineAmount] = useState<string>('');
  const [inlinePaidVia, setInlinePaidVia] = useState<string>(paymentMethods[0] || 'Cash');
  const [inlineComments, setInlineComments] = useState<string>('');
  const [inlineAttachment, setInlineAttachment] = useState<File | null>(null);
  const [inlineStatus, setInlineStatus] = useState<ExpenseStatus>('Submitted');
  const [inlineErr, setInlineErr] = useState<string>('');
  const inlineFileRef = useRef<HTMLInputElement | null>(null);
  const [regSearch, setRegSearch] = useState('');
  const [colFilters, setColFilters] = useState<RegisterColumnFilters>({});
  const [openColFilter, setOpenColFilter] = useState<{ col: RegisterColumnKey; anchorEl: HTMLButtonElement } | null>(null);
  const [actSearch, setActSearch] = useState('');
  const [actColFilters, setActColFilters] = useState<ActivityColumnFilters>({});
  const [openActColFilter, setOpenActColFilter] = useState<{ col: ActivityColumnKey; anchorEl: HTMLButtonElement } | null>(null);
  const storeScoped = (storeId: string) => actor.isOwner ? (!storeFilter || storeFilter === storeId) : canAccessStore(actor, storeId);

  const useApplied = tab==='reports';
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

  const allAccessibleExpenses = useMemo(
    () =>
      db.expenses
        .filter(e => mayReadExpense(actor, e))
        .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt)),
    [db.expenses, actor],
  );

  const activeColFilterEntries = useMemo(
    () =>
      (Object.entries(colFilters) as [RegisterColumnKey, ColumnFilterSpec][]).filter(
        ([col, spec]) => Boolean(spec && isColumnFilterActive(FILTERABLE_COLUMNS[col].kind, spec)),
      ),
    [colFilters],
  );

  const hasActiveRegisterFilters = activeColFilterEntries.length > 0 || regSearch.trim() !== '';

  const registerExpenses = useMemo(() => {
    const needle = regSearch.trim().toLowerCase();
    return allAccessibleExpenses.filter(e => {
      if (needle) {
        const storeLabel = e.scope === 'Business' ? 'Business / Owner' : e.storeName;
        const statusLabel = recordLocked(db, e) ? 'Locked' : e.status;
        const haystack = [
          fmtDate(e.date),
          e.date,
          storeLabel,
          e.scope,
          e.categoryName,
          e.subcategoryName || '',
          e.comments || '',
          e.paidVia,
          e.paymentAccount || '',
          String(e.amount),
          e.attachment?.name || '',
          statusLabel,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      for (const [col, spec] of activeColFilterEntries) {
        if (!matchesColumnFilter(col, spec, e, db)) return false;
      }
      return true;
    });
  }, [allAccessibleExpenses, regSearch, activeColFilterEntries, db]);

  const registerDropdownOptions = useMemo((): Partial<Record<RegisterColumnKey, string[]>> => {
    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    return {
      Store: uniqSort([
        ...visibleStores.map(s => (s.id === BUSINESS_ID ? 'Business / Owner' : s.name)),
        ...allAccessibleExpenses.map(e => (e.scope === 'Business' ? 'Business / Owner' : e.storeName)),
      ]),
      Scope: ['Store', 'Business'],
      Category: uniqSort([
        ...db.categories.map(c => c.name),
        ...allAccessibleExpenses.map(e => e.categoryName),
      ]),
      Subcategory: uniqSort([
        ...db.subcategories.map(s => s.name),
        ...allAccessibleExpenses.map(e => e.subcategoryName || '-'),
      ]),
      'Paid Via': uniqSort([
        ...paymentMethods,
        ...allAccessibleExpenses.map(e => e.paidVia),
      ]),
      Status: ['Submitted', 'Draft', 'Locked'],
    };
  }, [visibleStores, allAccessibleExpenses, db.categories, db.subcategories, paymentMethods]);

  const clearAllRegisterFilters = (): void => {
    setColFilters({});
    setRegSearch('');
    setOpenColFilter(null);
  };

  const toggleColumnFilter = (col: RegisterColumnKey, btn: HTMLButtonElement): void => {
    setOpenColFilter(prev => (prev?.col === col ? null : { col, anchorEl: btn }));
  };

  const applyColumnFilter = (col: RegisterColumnKey, spec: ColumnFilterSpec | null): void => {
    setColFilters(prev => {
      const next = { ...prev };
      if (!spec) {
        delete next[col];
      } else {
        next[col] = spec;
      }
      return next;
    });
    setOpenColFilter(null);
  };

  const clearColumnFilter = (col: RegisterColumnKey): void => {
    applyColumnFilter(col, null);
  };

  const allAccessibleLogs = useMemo(
    () => db.logs.filter(l => actor.isOwner || !l.storeId || canAccessStore(actor, l.storeId)),
    [db.logs, actor],
  );

  const activeActFilterEntries = useMemo(
    () =>
      (Object.entries(actColFilters) as [ActivityColumnKey, ColumnFilterSpec][]).filter(
        ([col, spec]) => Boolean(spec && isColumnFilterActive(ACTIVITY_FILTERABLE_COLUMNS[col].kind, spec)),
      ),
    [actColFilters],
  );

  const hasActiveActivityFilters = activeActFilterEntries.length > 0 || actSearch.trim() !== '';

  const filteredActivityLogs = useMemo(() => {
    const needle = actSearch.trim().toLowerCase();
    return allAccessibleLogs.filter(l => {
      if (needle) {
        const haystack = [l.at, l.actor, l.category, l.text, l.before || '', l.after || '', l.reason || '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      for (const [col, spec] of activeActFilterEntries) {
        if (!matchesActivityColumnFilter(col, spec, l)) return false;
      }
      return true;
    });
  }, [allAccessibleLogs, actSearch, activeActFilterEntries]);

  const activityDropdownOptions = useMemo((): Partial<Record<ActivityColumnKey, string[]>> => {
    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    return {
      Actor: uniqSort(allAccessibleLogs.map(l => l.actor || '')),
      Category: uniqSort(allAccessibleLogs.map(l => l.category || '')),
    };
  }, [allAccessibleLogs]);

  const clearAllActivityFilters = (): void => {
    setActColFilters({});
    setActSearch('');
    setOpenActColFilter(null);
  };

  const toggleActivityColumnFilter = (col: ActivityColumnKey, btn: HTMLButtonElement): void => {
    setOpenActColFilter(prev => (prev?.col === col ? null : { col, anchorEl: btn }));
  };

  const applyActivityColumnFilter = (col: ActivityColumnKey, spec: ColumnFilterSpec | null): void => {
    setActColFilters(prev => {
      const next = { ...prev };
      if (!spec) {
        delete next[col];
      } else {
        next[col] = spec;
      }
      return next;
    });
    setOpenActColFilter(null);
  };

  const clearActivityColumnFilter = (col: ActivityColumnKey): void => {
    applyActivityColumnFilter(col, null);
  };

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

  const inlineFormStoreId = inlineScope === 'Business' ? BUSINESS_ID : inlineStore;
  const inlineSelectedCategory = db.categories.find(c => c.id === inlineCategory);
  const inlineIsAdvance = Boolean(
    inlineSelectedCategory && isAdvance({ categoryId: inlineSelectedCategory.id, categoryName: inlineSelectedCategory.name }),
  );
  const inlineCategories = db.categories.filter(c => c.active);
  const inlineSubcats = db.subcategories.filter(s => s.categoryId === inlineCategory && s.active);
  const inlineEmployeeOptions = useMemo(
    () => getEmployeesForAdvances(inlineScope === 'Business' ? undefined : inlineFormStoreId),
    [inlineScope, inlineFormStoreId],
  );
  const openInlinePreview = (file: File) => {
    const url = URL.createObjectURL(file);
    if (preview) releaseAttachmentUrl(preview.url);
    setPreview({
      attachment: { id: `inline_${file.lastModified}`, name: file.name, type: file.type, size: file.size },
      url,
    });
  };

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
  const handleInlineCreate = async (): Promise<void> => {
    setInlineErr('');
    if (!actor.isOwner && !actor.canCreate) { setInlineErr('You do not have permission to create expenses.'); return; }
    if (saving.current) return;
    if (inlineScope === 'Business' && !actor.isOwner) { setInlineErr('Business expenses require administrative access.'); return; }
    const store = visibleStores.find(s => s.id === inlineFormStoreId);
    if (!store) { setInlineErr('Store is required.'); return; }
    if (!validDate(inlineDate) || inlineDate > todayStr() || !canReviewDate(actor, inlineDate)) { setInlineErr('Select a valid permitted expense date.'); return; }
    if (isLocked(db, store.id, inlineDate)) { setInlineErr('This store/date is locked. Unlock before making changes.'); return; }
    if (inlineScope === 'Store' && inlineFormStoreId === BUSINESS_ID) { setInlineErr('Select an individual store.'); return; }
    if (!inlineCategory) { setInlineErr('Category is required.'); return; }
    const cat = db.categories.find(c => c.id === inlineCategory && c.active);
    if (!cat) { setInlineErr('Invalid or inactive category.'); return; }
    const amount = Number(inlineAmount);
    if (!Number.isFinite(amount) || amount < 0.01 || !Number.isSafeInteger(Math.round(amount * 100))) { setInlineErr('Enter a valid amount greater than 0.'); return; }
    let subName: string;
    const subIdInitial = inlineSubcategory;
    let subId = subIdInitial;
    let employeeId = '';
    if (inlineIsAdvance) {
      const emp = inlineEmployeeOptions.find(e => e.id === inlineSubcategory);
      if (!emp) { setInlineErr('Select an employee for Salary Advance.'); return; }
      subName = `${emp.name}${emp.code ? ` (${emp.code})` : ''}`;
      subId = `emp_${emp.id}`;
      employeeId = emp.id;
    } else {
      const sub = db.subcategories.find(s => s.id === inlineSubcategory && s.active);
      if (inlineSubcategory && (!sub || sub.categoryId !== cat.id)) { setInlineErr('Invalid subcategory.'); return; }
      subName = sub?.name || '';
    }
    if (!paymentMethods.includes(inlinePaidVia)) { setInlineErr('Payment source is required.'); return; }

    let savedAttachment: ExpenseAttachment | undefined;
    if (inlineAttachment) {
      try {
        savedAttachment = await saveAttachmentFile(inlineAttachment);
      } catch (err) {
        setInlineErr(err instanceof Error ? err.message : 'Attachment could not be stored.');
        return;
      }
    }

    const now = new Date().toISOString();
    const record: ExpenseRecord = {
      id: uid(),
      date: inlineDate,
      storeId: store.id,
      storeName: store.name,
      scope: inlineScope,
      categoryId: cat.id,
      categoryName: cat.name,
      subcategoryId: subId,
      subcategoryName: subName,
      comments: inlineComments.trim(),
      paidVia: inlinePaidVia,
      paymentAccount: inlineScope === 'Business' ? '' : undefined,
      payrollPending: inlineIsAdvance ? true : undefined,
      payrollSyncStatus: inlineIsAdvance ? 'Pending' : undefined,
      payrollSyncError: undefined,
      amount: Math.round(amount * 100) / 100,
      attachment: savedAttachment,
      status: inlineStatus,
      locked: inlineStatus === 'Locked',
      createdBy: actor.name,
      createdAt: now,
      updatedBy: actor.name,
      updatedAt: now,
      ...(employeeId ? { employeeId } : {}),
    };

    saving.current = true;
    const ok = setDb(d => {
      if (isLocked(d, record.storeId, record.date)) throw new Error('Selected date is locked.');
      const next = { ...d, expenses: [record, ...d.expenses] };
      const snapshot = (e: ExpenseRecord) => JSON.stringify({ ...e, attachment: e.attachment?.name });
      return log(next, actor.name, 'Expense', `Created expense ${record.categoryName} (${money(record.amount)})`, {
        storeId: record.storeId,
        date: record.date,
        after: snapshot(record),
      });
    });
    saving.current = false;
    if (!ok) {
      if (savedAttachment?.id) void deleteAttachment(savedAttachment.id).catch(() => { /* best-effort cleanup */ });
      return;
    }

    const syncResult = inlineIsAdvance ? syncSalaryAdvancesToPayroll(loadDb()) : { error: undefined };
    setInlineStore(defaultInlineStore);
    setInlineScope('Store');
    setInlineDate(todayStr());
    setInlineCategory('');
    setInlineSubcategory('');
    setInlineAmount('');
    setInlinePaidVia(paymentMethods[0] || 'Cash');
    setInlineComments('');
    setInlineAttachment(null);
    if (inlineFileRef.current) inlineFileRef.current.value = '';
    setInlineStatus('Submitted');
    setInlineErr('');
    setToast(
      inlineIsAdvance
        ? syncResult.error
          ? 'Expense saved. Sync failed: ' + syncResult.error
          : 'Expense saved. Payroll synchronized.'
        : 'Expense saved.',
    );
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
  const dashStoreCols = useTableColumns('expenses_dash_stores', ['Store / Business','Category','Subcategory','Expense Amount (₹)','Total Expenses','Cash Out','Bank / UPI Out','Salary Advance'], { required: ['Store / Business','Total Expenses'], adaptivePopover: true });
  const dashRecentCols = useTableColumns('expenses_dash_recent', ['Date','Store','Category','Subcategory','Amount','Paid Via','Status'], { required: ['Date','Category','Amount','Status'], adaptivePopover: true });
  const registerCols = useTableColumns('expenses_register', ['Date','Store','Scope','Category','Subcategory','Comments','Paid Via','Amount','Proof / Bill Attachment','Status','Actions'], { required: ['Date','Category','Amount','Status','Actions'], adaptivePopover: true });
  const catCols = useTableColumns('expenses_categories', ['Category','Status','Actions'], { required: ['Category','Status','Actions'], adaptivePopover: true });
  const subCols = useTableColumns('expenses_subcategories', ['Category','Subcategory','Status','Actions'], { required: ['Category','Subcategory','Status','Actions'], adaptivePopover: true });
  const closingCols = useTableColumns('expenses_closing', ['Metric','Amount'], { required: ['Metric','Amount'], adaptivePopover: true });
  const lockAuditCols = useTableColumns('expenses_lock_audit', ['Time','Actor','Action','Details'], { required: ['Time','Action','Details'], adaptivePopover: true });
  const reportCols = useTableColumns('expenses_report', ['Date','Store','Scope','Category','Subcategory','Amount','Paid Via','Status'], { required: ['Date','Store','Amount'], adaptivePopover: true });
  const periodCols = useTableColumns('expenses_periods', ['From','To','Status','Actor','Reason','Actions'], {required:['From','To','Status','Actions'], adaptivePopover: true });
  const activityCols = useTableColumns('expenses_activity', ['Time','Actor','Category','Details','Before','After','Reason'], { required: ['Time','Category','Details'], adaptivePopover: true });

  const dashSumFilterState = useColumnFilterState(DASH_SUMMARY_FILTERABLE_COLUMNS, () => setDashStorePage(1));
  const dashRecFilterState = useColumnFilterState(FILTERABLE_COLUMNS);
  const reportFilterState = useColumnFilterState(FILTERABLE_COLUMNS);

  const scopedDropdownOptions = useMemo((): Partial<Record<RegisterColumnKey, string[]>> => {
    const uniqSort = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    return {
      Store: uniqSort([
        ...visibleStores.map(s => (s.id === BUSINESS_ID ? 'Business / Owner' : s.name)),
        ...allAccessibleExpenses.map(e => (e.scope === 'Business' ? 'Business / Owner' : e.storeName)),
      ]),
      Scope: ['Store', 'Business'],
      Category: uniqSort([
        ...db.categories.map(c => c.name),
        ...allAccessibleExpenses.map(e => e.categoryName),
      ]),
      Subcategory: uniqSort([
        ...db.subcategories.map(s => s.name),
        ...allAccessibleExpenses.map(e => e.subcategoryName || '-'),
      ]),
      'Paid Via': uniqSort([
        ...paymentMethods,
        ...allAccessibleExpenses.map(e => e.paidVia),
      ]),
      Status: ['Submitted', 'Draft', 'Locked'],
    };
  }, [visibleStores, allAccessibleExpenses, db.categories, db.subcategories, paymentMethods]);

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
    const flatSummaryRows: DashSummaryRow[] = visibleStores
      .filter(s => storeScoped(s.id))
      .flatMap(s => {
        const ex = dayExpenses.filter(e => (s.id === BUSINESS_ID ? e.scope === 'Business' : e.scope === 'Store' && e.storeId === s.id));
        const t = calcTotals(ex);
        const cats = [
          ...ex
            .reduce((m, e) => {
              const key = `${e.categoryId}||${e.subcategoryId || '-'}`;
              const cur = m.get(key) || { category: e.categoryName || '-', sub: e.subcategoryName || '-', amount: 0 };
              cur.amount += Number(e.amount) || 0;
              m.set(key, cur);
              return m;
            }, new Map<string, { category: string; sub: string; amount: number }>())
            .values(),
        ].sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category) || a.sub.localeCompare(b.sub));

        if (cats.length === 0) {
          return [
            {
              key: `${s.id}::empty`,
              storeName: s.name,
              category: '-',
              subcategory: '-',
              expenseAmount: 0,
              isFirstForStore: true,
              total: t.total,
              cashOut: t.cashOut,
              bankOut: t.bankOut,
              salaryAdvance: t.salaryAdvance,
            },
          ];
        }

        return cats.map((c, idx) => ({
          key: `${s.id}::${c.category}::${c.sub}::${idx}`,
          storeName: s.name,
          category: c.category,
          subcategory: c.sub,
          expenseAmount: c.amount,
          isFirstForStore: idx === 0,
          total: t.total,
          cashOut: t.cashOut,
          bankOut: t.bankOut,
          salaryAdvance: t.salaryAdvance,
        }));
      });

    const filteredSummaryRows = flatSummaryRows.filter(r => {
      for (const [col, spec] of dashSumFilterState.activeEntries) {
        if (!matchesDashSummaryFilter(col, spec, r)) return false;
      }
      return true;
    });

    const uniqSortDash = (items: string[]): string[] =>
      [...new Set(items.filter(v => v !== ''))].sort((a, b) => a.localeCompare(b));
    const dashSumDropdownOptions: Partial<Record<DashSummaryColumnKey, string[]>> = {
      'Store / Business': uniqSortDash(flatSummaryRows.map(r => r.storeName)),
      Category: uniqSortDash(flatSummaryRows.map(r => r.category)),
      Subcategory: uniqSortDash(flatSummaryRows.map(r => r.subcategory)),
    };

    const sumPageSize = 10;
    const sumTotalPages = Math.max(1, Math.ceil(filteredSummaryRows.length / sumPageSize));
    const sumPage = Math.min(dashStorePage, sumTotalPages);
    const sumStart = (sumPage - 1) * sumPageSize;
    const sumPaged = filteredSummaryRows.slice(sumStart, sumStart + sumPageSize);
    const sumCols: { key: string; render: (r: DashSummaryRow) => ReactNode }[] = [
      { key: 'Store / Business', render: r => r.storeName },
      { key: 'Category', render: r => r.category },
      { key: 'Subcategory', render: r => r.subcategory },
      { key: 'Expense Amount (₹)', render: r => money(r.expenseAmount) },
      { key: 'Total Expenses', render: r => (r.isFirstForStore ? money(r.total) : '-') },
      { key: 'Cash Out', render: r => (r.isFirstForStore ? money(r.cashOut) : '-') },
      { key: 'Bank / UPI Out', render: r => (r.isFirstForStore ? money(r.bankOut) : '-') },
      { key: 'Salary Advance', render: r => (r.isFirstForStore ? money(r.salaryAdvance) : '-') },
    ];
    const visibleSumCols = dashStoreCols.visibleIndices.map(i => sumCols[i]).filter(Boolean);

    const dashRecentMatched = visibleExpenses.filter(e => {
      for (const [col, spec] of dashRecFilterState.activeEntries) {
        if (!matchesColumnFilter(col, spec, e, db)) return false;
      }
      return true;
    });
    const dashRecentPaged = dashRecentMatched.slice(0, 8);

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
        {/* Temporarily disabled: Daily Collection summary card
        <Stat label="Daily Collection" value={money(totalCollection)} icon={<Icon name="dashboard" size={18} />} tone="info" sub="From sample order snapshots" />
        */}
        <Stat label="Operating Expenses" value={money(totals.operating)} icon={<Icon name="register" size={18} />} tone="bad" sub={`${totals.count} expense entries`} />
        <Stat label="Salary Advance" value={money(totals.salaryAdvance)} icon={<Icon name="reports" size={18} />} tone="warn" sub="Tracked separately" />
        <Stat label="Net Store Cash Movement" value={money(netCash)} icon={<Icon name="check" size={18} />} tone={netCash >= 0 ? 'ok' : 'bad'} sub={`Cash out ${money(cashExpenseOut)} | Bank out ${money(nonCashExpenseOut)}`} />
      </div>
      <Card
        title="Store / Business Summary"
        icon={<Icon name="branches" size={18} />}
        right={
          <div className="att-inline">
            {dashSumFilterState.hasActive && (
              <button type="button" className="exp-clear-all-btn" onClick={dashSumFilterState.clearAll}>
                <Icon name="reset" size={13} />
                <span>Clear All Filters ({dashSumFilterState.activeEntries.length})</span>
              </button>
            )}
            <span className="exp-count-pill">{filteredSummaryRows.length} records</span>
            {dashStoreCols.control}
          </div>
        }
      >
        {flatSummaryRows.length===0 ? <p className="att-empty">No stores found.</p> : (
          <div className="att-tbl-wrap exp-register-tbl">
            <div className="att-scroll">
              <table>
                <thead>
                  <tr>{visibleSumCols.map(c => <th key={c.key}>{dashSumFilterState.renderHead(c.key)}</th>)}</tr>
                </thead>
                <tbody>
                  {filteredSummaryRows.length === 0 ? (
                    <tr>
                      <td colSpan={visibleSumCols.length} className="exp-table-empty-cell">
                        <span>No store summary rows match the active filters.</span>
                        <button type="button" className="exp-cf-link" onClick={dashSumFilterState.clearAll}>Clear All Filters</button>
                      </td>
                    </tr>
                  ) : (
                    sumPaged.map(r=>(
                      <tr key={r.key}>{visibleSumCols.map(c=><td key={c.key}>{c.render(r)}</td>)}</tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {filteredSummaryRows.length > 0 && (
              <div className="att-pag" role="navigation" aria-label="Table pagination">
                <div className="att-pag-size"><span>Rows per page:</span><select className="att-pag-select" aria-label="Rows per page" value={sumPageSize} disabled><option value={sumPageSize}>{sumPageSize}</option></select></div>
                <span className="att-pag-range">{sumStart + 1}–{Math.min(sumStart + sumPageSize, filteredSummaryRows.length)} of {filteredSummaryRows.length}</span>
                <div className="att-pag-ctrl">
                  <button type="button" className="att-pag-icon-btn" disabled={sumPage <= 1} onClick={()=>setDashStorePage(1)} aria-label="First page" title="First page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg></button>
                  <button type="button" className="att-pag-icon-btn" disabled={sumPage <= 1} onClick={()=>setDashStorePage(sumPage-1)} aria-label="Previous page" title="Previous page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg></button>
                  <button type="button" className="att-pag-icon-btn" disabled={sumPage >= sumTotalPages} onClick={()=>setDashStorePage(sumPage+1)} aria-label="Next page" title="Next page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg></button>
                  <button type="button" className="att-pag-icon-btn" disabled={sumPage >= sumTotalPages} onClick={()=>setDashStorePage(sumTotalPages)} aria-label="Last page" title="Last page"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg></button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
      <Card
        title="Recent Expenses"
        icon={<Icon name="activity" size={18} />}
        right={
          <div className="att-inline">
            {dashRecFilterState.hasActive && (
              <button type="button" className="exp-clear-all-btn" onClick={dashRecFilterState.clearAll}>
                <Icon name="reset" size={13} />
                <span>Clear All Filters ({dashRecFilterState.activeEntries.length})</span>
              </button>
            )}
            <span className="exp-count-pill">{dashRecentMatched.length} records</span>
            {dashRecentCols.control}
            <button type="button" className="mini" onClick={()=>setTab('register')}>Open Register</button>
          </div>
        }
      >
        {visibleExpenses.length === 0 ? (
          <p className="att-empty">No expenses yet.</p>
        ) : dashRecentPaged.length === 0 ? (
          <div className="att-tbl-wrap exp-register-tbl">
            <div className="att-scroll">
              <table>
                <thead>
                  <tr>
                    {dashRecentCols.visibleHead.map((label, colIdx) => (
                      <th key={`${label}-${colIdx}`}>
                        {dashRecFilterState.renderHead(label, label === 'Amount' ? 'Amount (\u20B9)' : label)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={dashRecentCols.visibleHead.length} className="exp-table-empty-cell">
                      <span>No recent expenses match the active filters.</span>
                      <button type="button" className="exp-cf-link" onClick={dashRecFilterState.clearAll}>Clear All Filters</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <Tbl
            className="exp-register-tbl"
            renderHead={label => dashRecFilterState.renderHead(label, label === 'Amount' ? 'Amount (\u20B9)' : label)}
            head={dashRecentCols.visibleHead}
            rows={dashRecentCols.filterRows(
              dashRecentPaged.map(e => [
                fmtDate(e.date),
                e.scope === 'Business' ? 'Business / Owner' : e.storeName,
                e.categoryName,
                e.subcategoryName || '-',
                money(e.amount),
                e.paidVia,
                <Badge t={recordLocked(db, e) ? 'Locked' : e.status} />,
              ] as ReactNode[]),
            )}
            empty="No recent expenses match the active filters."
          />
        )}
      </Card>
      {dashSumFilterState.openFilter && tab === 'dashboard' && (
        <ColumnFilterPopover
          key={`dash-sum-${dashSumFilterState.openFilter.col}`}
          col={dashSumFilterState.openFilter.col}
          meta={DASH_SUMMARY_FILTERABLE_COLUMNS[dashSumFilterState.openFilter.col]}
          anchorEl={dashSumFilterState.openFilter.anchorEl}
          initialSpec={dashSumFilterState.filters[dashSumFilterState.openFilter.col]}
          options={dashSumDropdownOptions[dashSumFilterState.openFilter.col]}
          onApply={dashSumFilterState.apply}
          onClear={dashSumFilterState.clear}
          onClose={dashSumFilterState.close}
        />
      )}
      {dashRecFilterState.openFilter && tab === 'dashboard' && (
        <ColumnFilterPopover
          key={`dash-rec-${dashRecFilterState.openFilter.col}`}
          col={dashRecFilterState.openFilter.col}
          meta={FILTERABLE_COLUMNS[dashRecFilterState.openFilter.col]}
          anchorEl={dashRecFilterState.openFilter.anchorEl}
          initialSpec={dashRecFilterState.filters[dashRecFilterState.openFilter.col]}
          options={scopedDropdownOptions[dashRecFilterState.openFilter.col]}
          onApply={dashRecFilterState.apply}
          onClear={dashRecFilterState.clear}
          onClose={dashRecFilterState.close}
        />
      )}
    </>
  );
  };
  const renderRegister = () => {
    const storeSelectOptions = visibleStores.filter(s => s.id !== BUSINESS_ID);
    const colClassName = (_colIdx: number, label: string): string => {
      const m: Record<string, string> = {
        Date: 'exp-col-date',
        Store: 'exp-col-store',
        Scope: 'exp-col-scope',
        Category: 'exp-col-category',
        Subcategory: 'exp-col-subcategory',
        Comments: 'exp-col-comments',
        'Paid Via': 'exp-col-paid',
        Amount: 'exp-col-amount',
        'Proof / Bill Attachment': 'exp-col-proof',
        Status: 'exp-col-status',
        Actions: 'exp-col-actions',
      };
      return m[label] || '';
    };
    const renderRegisterHead = (label: string): ReactNode => {
      const displayLabel = label === 'Amount' ? 'Amount (\u20B9)' : label;
      if (label === 'Actions' || !(label in FILTERABLE_COLUMNS)) {
        return <span className="exp-th-label">{displayLabel}</span>;
      }
      const colKey = label as RegisterColumnKey;
      const spec = colFilters[colKey];
      const active = isColumnFilterActive(FILTERABLE_COLUMNS[colKey].kind, spec);
      const isOpen = openColFilter?.col === colKey;
      return (
        <div className="exp-th-inner">
          <span className="exp-th-label">{displayLabel}</span>
          <button
            type="button"
            className={`exp-th-filter-btn${active ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}
            aria-label={`Filter ${displayLabel}`}
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            title={active ? `${displayLabel} filter active` : `Filter ${displayLabel}`}
            onClick={ev => toggleColumnFilter(colKey, ev.currentTarget)}
          >
            <FilterFunnelIcon active={active} />
          </button>
        </div>
      );
    };
    return (
      <>
        {actor.canCreate && (
          <section className="exp-add-card" aria-label="Add Expense">
            <div className="exp-add-head">
              <div className="exp-add-head-left">
                <span className="exp-add-plus-badge" aria-hidden="true">+</span>
                <h3>Add Expense</h3>
              </div>
              <div className="exp-add-head-hint">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
                <span>Fill in the details below to add a new expense</span>
              </div>
            </div>
            <div className="exp-add-body">
              <div className="exp-add-grid">
                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Store <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
                    </span>
                    {inlineScope === 'Business' ? (
                      <select value={BUSINESS_ID} disabled aria-label="Store">
                        <option value={BUSINESS_ID}>Business / Owner</option>
                      </select>
                    ) : (
                      <select value={inlineStore} onChange={e => setInlineStore(e.target.value)} aria-label="Store">
                        {storeSelectOptions.length === 0 && <option value="">Select store</option>}
                        {storeSelectOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    )}
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Expense Date <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
                    </span>
                    <input type="date" value={inlineDate} min={actor.isOwner ? undefined : earliestReviewDate()} max={todayStr()} onChange={e => setInlineDate(e.target.value)} />
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Expense Scope <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /></svg>
                    </span>
                    <select
                      value={inlineScope}
                      onChange={e => {
                        const next = e.target.value === 'Business' ? 'Business' : 'Store';
                        setInlineScope(next);
                        if (next === 'Store' && (!inlineStore || inlineStore === BUSINESS_ID)) {
                          setInlineStore(defaultInlineStore);
                        }
                        if (inlineIsAdvance) setInlineSubcategory('');
                      }}
                    >
                      <option value="Store">Store Expense</option>
                      {actor.isOwner && <option value="Business">Business / Owner Expense</option>}
                    </select>
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Expense Category <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
                    </span>
                    <select value={inlineCategory} onChange={e => { setInlineCategory(e.target.value); setInlineSubcategory(''); }}>
                      <option value="">Select category</option>
                      {inlineCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">{inlineIsAdvance ? 'Employee (Salary Advance)' : 'Expense Subcategory'} <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
                    </span>
                    <select value={inlineSubcategory} disabled={!inlineCategory} onChange={e => setInlineSubcategory(e.target.value)}>
                      <option value="">{inlineIsAdvance ? 'Select employee' : 'Select subcategory'}</option>
                      {inlineIsAdvance
                        ? inlineEmployeeOptions.map(emp => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}{emp.code ? ` (${emp.code})` : ''}
                          </option>
                        ))
                        : inlineSubcats.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Expense Amount (₹) <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico exp-rupee-ico" aria-hidden="true">₹</span>
                    <input type="number" min="0" step="0.01" placeholder="2000" value={inlineAmount} onChange={e => setInlineAmount(e.target.value)} />
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Payment Method <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
                    </span>
                    <select value={inlinePaidVia} onChange={e => setInlinePaidVia(e.target.value)}>
                      {paymentMethods.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                </label>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Comments / Note</span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                    </span>
                    <input
                      type="text"
                      value={inlineComments}
                      maxLength={500}
                      placeholder="Enter expense comments (optional)"
                      onChange={e => setInlineComments(e.target.value)}
                    />
                  </div>
                </label>

                <div className="exp-add-fld">
                  <span className="exp-add-lbl">Attachment / Evidence</span>
                  <input
                    ref={inlineFileRef}
                    type="file"
                    className="exp-file-hidden"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={e => {
                      const file = e.target.files?.[0] ?? null;
                      setInlineAttachment(file);
                    }}
                  />
                  <div className="exp-ctrl-wrap exp-file-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
                    </span>
                    <button type="button" className="exp-file-btn" onClick={() => inlineFileRef.current?.click()}>Choose File</button>
                    <span className="exp-file-name" title={inlineAttachment ? inlineAttachment.name : 'No file chosen'}>
                      {inlineAttachment ? inlineAttachment.name : 'No file chosen'}
                    </span>
                    {inlineAttachment && (
                      <div className="exp-file-actions">
                        <button type="button" className="exp-file-mini" title="Preview attachment" aria-label="Preview attachment" onClick={() => openInlinePreview(inlineAttachment)}>
                          <Icon name="eye" size={13} />
                        </button>
                        <button
                          type="button"
                          className="exp-file-mini"
                          title="Remove attachment"
                          aria-label="Remove attachment"
                          onClick={() => {
                            setInlineAttachment(null);
                            if (inlineFileRef.current) inlineFileRef.current.value = '';
                          }}
                        >
                          <Icon name="close" size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                  <span className="exp-file-hint">PDF, JPG, JPEG or PNG (Max 5 MB)</span>
                </div>

                <label className="exp-add-fld">
                  <span className="exp-add-lbl">Expense Status <span className="exp-req">*</span></span>
                  <div className="exp-ctrl-wrap">
                    <span className="exp-ctrl-ico" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>
                    </span>
                    <select value={inlineStatus} onChange={e => setInlineStatus(e.target.value as ExpenseStatus)}>
                      <option value="Submitted">Submitted</option>
                      <option value="Draft">Draft</option>
                      <option value="Locked">Locked</option>
                    </select>
                  </div>
                </label>

                <div className="exp-add-submit-wrap">
                  <button type="button" className="exp-add-btn" onClick={() => void handleInlineCreate()}>+ Add Expense</button>
                </div>
              </div>
              {inlineErr && <p className="exp-err" role="alert">{inlineErr}</p>}
            </div>
          </section>
        )}

        <Card
          title="Daily Expense Register"
          icon={<Icon name="register" size={18} />}
          right={
            <div className="att-inline">
              {hasActiveRegisterFilters && (
                <button type="button" className="exp-clear-all-btn" onClick={clearAllRegisterFilters}>
                  <Icon name="reset" size={13} />
                  <span>
                    Clear All Filters
                    {activeColFilterEntries.length > 0 ? ` (${activeColFilterEntries.length})` : ''}
                  </span>
                </button>
              )}
              <span className="exp-count-pill">{registerExpenses.length} records</span>
              {registerCols.control}
            </div>
          }
        >
          <div className="exp-reg-toolbar">
            <div className="exp-reg-search-wrap">
              <Icon name="search" size={14} />
              <input
                aria-label="Search expenses"
                type="search"
                className="exp-reg-search"
                value={regSearch}
                placeholder="Search store, category, subcategory, comments, amount..."
                onChange={e => setRegSearch(e.target.value)}
              />
            </div>
            {activeColFilterEntries.length > 0 && (
              <div className="exp-reg-active-chips" aria-label="Active column filters">
                {activeColFilterEntries.map(([col]) => (
                  <span key={col} className="exp-filter-chip">
                    <span>{col === 'Amount' ? 'Amount (\u20B9)' : col}</span>
                    <button
                      type="button"
                      className="exp-filter-chip-x"
                      aria-label={`Remove ${col} filter`}
                      title={`Remove ${col} filter`}
                      onClick={() => clearColumnFilter(col)}
                    >
                      <Icon name="close" size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {allAccessibleExpenses.length === 0 ? (
            <div className="exp-empty-state">
              <div className="exp-empty-art" aria-hidden="true">
                <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                  <circle cx="32" cy="34" r="26" fill="#eff6ff" />
                  <rect x="20" y="14" width="24" height="32" rx="4" fill="#ffffff" stroke="#93c5fd" strokeWidth="2" />
                  <rect x="26" y="10" width="12" height="6" rx="2" fill="#dbeafe" stroke="#60a5fa" strokeWidth="1.5" />
                  <line x1="25" y1="24" x2="39" y2="24" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" />
                  <line x1="25" y1="30" x2="35" y2="30" stroke="#bfdbfe" strokeWidth="2" strokeLinecap="round" />
                  <line x1="25" y1="36" x2="33" y2="36" stroke="#bfdbfe" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="41" cy="41" r="8" fill="#2563eb" />
                  <path d="M37.5 41l2.3 2.3 4.7-4.7" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <p className="exp-empty-title">No expenses found for selected filters.</p>
              <p className="exp-empty-sub">Add an expense using the form above to get started.</p>
            </div>
          ) : registerExpenses.length === 0 ? (
            <div className="att-tbl-wrap exp-register-tbl">
              <div className="att-scroll">
                <table>
                  <thead>
                    <tr>
                      {registerCols.visibleHead.map((label, colIdx) => (
                        <th key={`${label}-${colIdx}`} className={colClassName(colIdx, label)}>
                          {renderRegisterHead(label)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={registerCols.visibleHead.length} className="exp-table-empty-cell">
                        <span>No expenses match the active filters.</span>
                        {hasActiveRegisterFilters && (
                          <button type="button" className="exp-cf-link" onClick={clearAllRegisterFilters}>
                            Clear All Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Tbl
              className="exp-register-tbl"
              colClassName={colClassName}
              renderHead={label => renderRegisterHead(label)}
              head={registerCols.visibleHead}
              rows={registerCols.filterRows(registerExpenses.map(e => [
                fmtDate(e.date),
                e.scope === 'Business' ? 'Business / Owner' : e.storeName,
                e.scope,
                e.categoryName,
                e.subcategoryName || '-',
                <span className="exp-comments" title={e.comments || ''}>{e.comments || '-'}</span>,
                e.paidVia + (e.paymentAccount ? ' / ' + e.paymentAccount : ''),
                <span className="exp-amount">
                  {money(e.amount)}
                  {isAdvance(e) && e.payrollSyncStatus && (
                    <span className={getPayrollStatusTag(e.payrollSyncStatus).class}>{getPayrollStatusTag(e.payrollSyncStatus).text}</span>
                  )}
                </span>,
                e.attachment ? (
                  <div className="att-inline exp-proof-cell">
                    <span className="exp-attach-name" title={e.attachment.name}>{e.attachment.name}</span>
                    <button type="button" className="mini" title="View attachment" aria-label={`View ${e.attachment.name}`} onClick={() => { if (e.attachment) void openPreview(e.attachment); }}><Icon name="eye" size={14} /></button>
                    <button type="button" className="mini" title="Download attachment" aria-label={`Download ${e.attachment.name}`} onClick={() => { if (e.attachment) void downloadProof(e.attachment); }}><Icon name="download" size={14} /></button>
                  </div>
                ) : <span className="muted">No proof</span>,
                <Badge t={recordLocked(db, e) ? 'Locked' : e.status} />,
                <div className="att-inline exp-actions">
                  <button type="button" className="mini" disabled={!actor.isOwner || recordLocked(db, e)} onClick={() => openEdit(e)}>Edit</button>
                  <button type="button" className="mini" disabled={!actor.isOwner || recordLocked(db, e)} onClick={() => deleteExpense(e)}>Delete</button>
                </div>,
              ] as ReactNode[]))}
              empty="No expenses match the active filters."
            />
          )}
        </Card>

        {openColFilter && tab === 'register' && (
          <ColumnFilterPopover
            key={openColFilter.col}
            col={openColFilter.col}
            meta={FILTERABLE_COLUMNS[openColFilter.col]}
            anchorEl={openColFilter.anchorEl}
            initialSpec={colFilters[openColFilter.col]}
            options={registerDropdownOptions[openColFilter.col]}
            onApply={applyColumnFilter}
            onClear={clearColumnFilter}
            onClose={() => setOpenColFilter(null)}
          />
        )}

        {/* Temporarily commented out informational banner:
        <div className="exp-info-banner" role="note">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" /></svg>
          <span>{actor.isOwner ? 'Administrators can correct open records.' : 'Only the latest five calendar days of assigned store expenses are available.'} Locked or finalized records cannot be changed.</span>
        </div>
        */}
      </>
    );
  };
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
    // Temporarily unused while Lock/Unlock UI actions are commented out (preserved for future restoration):
    // const closing = closingFor(db, targetStoreId, dateFilter);
    // const lockDisabledReason = !targetStoreId ? 'Select a store.' : finalized ? 'Period is finalized.' : !accessible ? 'Selected store/date is not accessible.' : locked ? (!actor.canUnlock ? 'Owner or EXPENSE_UNLOCK permission required.' : '') : (!actor.canLock ? 'You do not have permission to lock this day.' : '');
    const closingSummaryRows: ReactNode[][] = [
      // Temporarily commented out: Total Daily Collection summary row
      // [<span className="exp-fin-label"><span className="exp-dot exp-dot-info" aria-hidden="true" />Total Daily Collection</span>, <span className="exp-fin-amount exp-fin-info">{money(collection)}</span>],
      // [<span className="exp-fin-label"><span className="exp-dot exp-dot-info" aria-hidden="true" />Cash Collection</span>, <span className="exp-fin-amount exp-fin-info">{money(cashIn)}</span>],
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
          {/* Temporarily commented out: Lock Day / Unlock Day action controls
          <div className="att-inline">
            <button type="button" className={locked ? 'mini' : 'primary'} onClick={()=>toggleLock(targetStoreId, targetStoreName, dateFilter)} disabled={!targetStoreId || !accessible || finalized || (locked?!actor.canUnlock:!actor.canLock)} title={lockDisabledReason || undefined}>{finalized?'Finalized':locked?'Unlock (Owner)':'Lock Day'}</button>
            {lockDisabledReason && <span className="exp-muted">{lockDisabledReason}</span>}
          </div>
          */}
        </div>
        <div className="att-stats exp-stats">
          {/* Temporarily commented out: Total Daily Collection summary card
          <Stat label="Total Daily Collection" value={money(collection)} icon={<Icon name="dashboard" size={18} />} tone="info" sub="Sample estimate" />
          */}
          <Stat label="Total Operating Expenses" value={money(t.operating)} icon={<Icon name="register" size={18} />} tone="bad" />
          <Stat label="Total Daily Cash Outflow" value={money(cashOut)} icon={<Icon name="reports" size={18} />} tone="warn" sub="Cash-paid expenses only" />
          <Stat label="Net Store Cash Movement" value={money(cashIn - cashOut)} icon={<Icon name="check" size={18} />} tone={(cashIn-cashOut)>=0?'ok':'bad'} />
        </div>
        {/* Original title: "Daily Account Closing" */}
        <Card title="Daily Account Review" icon={<Icon name="lock" size={18} />} right={<div className="att-inline">{closingCols.control}</div>}>
          <div className="exp-closing-summary" id="exp-closing-breakdown">
            <Tbl head={closingCols.visibleHead} rows={closingCols.filterRows(closingSummaryRows)} rowClassName={(_r,i)=>{ const last=closingCols.filterRows(closingSummaryRows).length-1; if(i===last-1) return `exp-fin-net ${netCashMovement>=0?'is-pos':'is-neg'}`; if(i===last) return `exp-fin-net ${netBusinessAmount>=0?'is-pos':'is-neg'}`; return closingBreakdownOpen && i>1 && i<6 ? 'exp-fin-child' : ''; }} />
          </div>
          {/* <p className="exp-muted">Formula: Net Store Cash Movement = Cash Collection - Store-funded Cash Outflow. Bank/UPI and owner-funded amounts are shown in breakdown and are not deducted as physical store cash. Net cash movement is not business profit.</p> */}
        </Card>
        {/* Temporarily commented out: Daily Correction / Lock / Audit card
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
        */}
        {/* Temporarily commented out: Financial Period Finalization & Lock/Unlock card
        {actor.canFinalize && <Card title="Financial Period Finalization" icon={<Icon name="lock" size={18} />} right={periodCols.control}>
          <div className="att-inline"><span>{targetStoreName}</span><input aria-label="Period start" type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)}/><input aria-label="Period end" type="date" value={dateTo} min={dateFilter} max={todayStr()} onChange={e=>setDateTo(e.target.value)}/><button className="primary" type="button" onClick={finalize}>Finalize Period</button></div>
          <Tbl head={periodCols.visibleHead} rows={periodCols.filterRows((db.periods||[]).filter(p=>p.storeId===targetStoreId).map(p=>[p.from,p.to,p.finalized?'Finalized':'Reopened',p.actor,p.reason||'-',p.finalized?<button className="mini" type="button" onClick={()=>reopen(p.id)}>Reopen</button>:'-'] as ReactNode[]))} empty="No finalized periods." />
        </Card>}
        */}
      </>
    );
  };

  const renderReports = () => {
    const reportFiltered = visibleExpenses.filter(e => {
      for (const [col, spec] of reportFilterState.activeEntries) {
        if (!matchesColumnFilter(col, spec, e, db)) return false;
      }
      return true;
    });
    return (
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
        <Card
          title="Expense Report"
          icon={<Icon name="reports" size={18} />}
          right={
            <div className="att-inline">
              {reportFilterState.hasActive && (
                <button type="button" className="exp-clear-all-btn" onClick={reportFilterState.clearAll}>
                  <Icon name="reset" size={13} />
                  <span>Clear All Filters ({reportFilterState.activeEntries.length})</span>
                </button>
              )}
              <span className="exp-count-pill">{reportFiltered.length} records</span>
              {reportCols.control}
            </div>
          }
        >
          {visibleExpenses.length === 0 ? (
            <p className="att-empty">No report rows.</p>
          ) : reportFiltered.length === 0 ? (
            <div className="att-tbl-wrap exp-register-tbl">
              <div className="att-scroll">
                <table>
                  <thead>
                    <tr>
                      {reportCols.visibleHead.map((label, colIdx) => (
                        <th key={`${label}-${colIdx}`}>
                          {reportFilterState.renderHead(label, label === 'Amount' ? 'Amount (\u20B9)' : label)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={reportCols.visibleHead.length} className="exp-table-empty-cell">
                        <span>No report rows match the active filters.</span>
                        <button type="button" className="exp-cf-link" onClick={reportFilterState.clearAll}>Clear All Filters</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Tbl
              className="exp-register-tbl"
              renderHead={label => reportFilterState.renderHead(label, label === 'Amount' ? 'Amount (\u20B9)' : label)}
              head={reportCols.visibleHead}
              rows={reportCols.filterRows(
                reportFiltered.map(e => [
                  fmtDate(e.date),
                  e.scope === 'Business' ? 'Business / Owner' : e.storeName,
                  e.scope,
                  e.categoryName,
                  e.subcategoryName || '-',
                  money(e.amount),
                  e.paidVia,
                  <Badge t={recordLocked(db, e) ? 'Locked' : e.status} />,
                ] as ReactNode[]),
              )}
              empty="No report rows match the active filters."
            />
          )}
        </Card>
        {reportFilterState.openFilter && tab === 'reports' && (
          <ColumnFilterPopover
            key={`rep-${reportFilterState.openFilter.col}`}
            col={reportFilterState.openFilter.col}
            meta={FILTERABLE_COLUMNS[reportFilterState.openFilter.col]}
            anchorEl={reportFilterState.openFilter.anchorEl}
            initialSpec={reportFilterState.filters[reportFilterState.openFilter.col]}
            options={scopedDropdownOptions[reportFilterState.openFilter.col]}
            onApply={reportFilterState.apply}
            onClear={reportFilterState.clear}
            onClose={reportFilterState.close}
          />
        )}
      </>
    );
  };

  const renderActivity = () => {
    const renderActivityHead = (label: string): ReactNode => {
      if (!(label in ACTIVITY_FILTERABLE_COLUMNS)) {
        return <span className="exp-th-label">{label}</span>;
      }
      const colKey = label as ActivityColumnKey;
      const spec = actColFilters[colKey];
      const active = isColumnFilterActive(ACTIVITY_FILTERABLE_COLUMNS[colKey].kind, spec);
      const isOpen = openActColFilter?.col === colKey;
      return (
        <div className="exp-th-inner">
          <span className="exp-th-label">{label}</span>
          <button
            type="button"
            className={`exp-th-filter-btn${active ? ' is-active' : ''}${isOpen ? ' is-open' : ''}`}
            aria-label={`Filter ${label}`}
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            title={active ? `${label} filter active` : `Filter ${label}`}
            onClick={ev => toggleActivityColumnFilter(colKey, ev.currentTarget)}
          >
            <FilterFunnelIcon active={active} />
          </button>
        </div>
      );
    };

    return (
      <>
        <Card
          title="Activity History"
          icon={<Icon name="activity" size={18} />}
          right={
            <div className="att-inline">
              {hasActiveActivityFilters && (
                <button type="button" className="exp-clear-all-btn" onClick={clearAllActivityFilters}>
                  <Icon name="reset" size={13} />
                  <span>
                    Clear All Filters
                    {activeActFilterEntries.length > 0 ? ` (${activeActFilterEntries.length})` : ''}
                  </span>
                </button>
              )}
              <span className="exp-count-pill">{filteredActivityLogs.length} records</span>
              {activityCols.control}
            </div>
          }
        >
          <div className="exp-reg-toolbar">
            <div className="exp-reg-search-wrap">
              <Icon name="search" size={14} />
              <input
                aria-label="Search activity logs"
                type="search"
                className="exp-reg-search"
                value={actSearch}
                placeholder="Search actor, category, details, reason..."
                onChange={e => setActSearch(e.target.value)}
              />
            </div>
            {activeActFilterEntries.length > 0 && (
              <div className="exp-reg-active-chips" aria-label="Active activity filters">
                {activeActFilterEntries.map(([col]) => (
                  <span key={col} className="exp-filter-chip">
                    <span>{col}</span>
                    <button
                      type="button"
                      className="exp-filter-chip-x"
                      aria-label={`Remove ${col} filter`}
                      title={`Remove ${col} filter`}
                      onClick={() => clearActivityColumnFilter(col)}
                    >
                      <Icon name="close" size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {allAccessibleLogs.length === 0 ? (
            <p className="att-empty">No activity yet.</p>
          ) : filteredActivityLogs.length === 0 ? (
            <div className="att-tbl-wrap exp-register-tbl">
              <div className="att-scroll">
                <table>
                  <thead>
                    <tr>
                      {activityCols.visibleHead.map((label, colIdx) => (
                        <th key={`${label}-${colIdx}`}>{renderActivityHead(label)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={activityCols.visibleHead.length} className="exp-table-empty-cell">
                        <span>No activity records match the active filters.</span>
                        {hasActiveActivityFilters && (
                          <button type="button" className="exp-cf-link" onClick={clearAllActivityFilters}>
                            Clear All Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Tbl
              className="exp-register-tbl"
              renderHead={label => renderActivityHead(label)}
              head={activityCols.visibleHead}
              rows={activityCols.filterRows(
                filteredActivityLogs.map((l: ExpenseActivity) => [
                  l.at,
                  l.actor,
                  l.category,
                  l.text,
                  l.before ? <details><summary>View</summary><pre className="exp-audit-json">{l.before}</pre></details> : '-',
                  l.after ? <details><summary>View</summary><pre className="exp-audit-json">{l.after}</pre></details> : '-',
                  l.reason || '-',
                ] as ReactNode[]),
              )}
              empty="No activity records match the active filters."
            />
          )}
        </Card>

        {openActColFilter && tab === 'activity' && (
          <ColumnFilterPopover
            key={openActColFilter.col}
            col={openActColFilter.col}
            meta={ACTIVITY_FILTERABLE_COLUMNS[openActColFilter.col]}
            anchorEl={openActColFilter.anchorEl}
            initialSpec={actColFilters[openActColFilter.col]}
            options={activityDropdownOptions[openActColFilter.col]}
            onApply={applyActivityColumnFilter}
            onClear={clearActivityColumnFilter}
            onClose={() => setOpenActColFilter(null)}
          />
        )}
      </>
    );
  };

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
          <div className="att-inline"><span className="exp-demo-badge" title="Isolated sample-data preview. Live financial APIs are not connected."></span><span className="exp-head-date"><Icon name="calendarCheck" size={14} /><span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span></span></div>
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
      {/* Temporarily commented out: Unlock Day modal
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
      */}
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




