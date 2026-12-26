import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  clampDateNotFuture,
  localTodayIso,
  updateDateRangeFrom,
  updateDateRangeTo,
  validateExpenseDateRange,
  type ApiExpenseActivityRecord,
  type ApiExpenseRecord,
} from './expenseMappers';

export type RegisterColumnKey =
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

export type ActivityColumnKey =
  | 'Date'
  | 'Time'
  | 'Actor'
  | 'Action'
  | 'Module'
  | 'Store / Business'
  | 'Description'
  | 'Reason';

export type DashSummaryColumnKey =
  | 'Store / Business'
  | 'Category'
  | 'Subcategory'
  | 'Expense Amount (\u20B9)'
  | 'Total Expenses'
  | 'Cash Out'
  | 'Bank / UPI Out'
  | 'Salary Advance';

export type ColumnFilterKind = 'date' | 'number' | 'text' | 'dropdown' | 'attachment';

export type DateCondition = 'between' | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';
export type NumberCondition = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between';
export type TextCondition = 'contains' | 'notContains' | 'eq' | 'neq' | 'startsWith' | 'endsWith' | 'empty' | 'notEmpty';
export type DropdownCondition = 'eq' | 'neq' | 'in';
export type AttachmentCondition = 'has' | 'none' | 'contains';
export type AnyColumnCondition =
  | DateCondition
  | NumberCondition
  | TextCondition
  | DropdownCondition
  | AttachmentCondition;

export interface ColumnFilterSpec {
  condition: AnyColumnCondition;
  value?: string;
  valueTo?: string;
  selected?: string[];
}

export type RegisterColumnFilters = Partial<Record<RegisterColumnKey, ColumnFilterSpec>>;

export interface ColumnFilterMeta {
  kind: ColumnFilterKind;
  title: string;
  valueLabel: string;
}

export interface DashSummaryRow {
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

export const FILTERABLE_COLUMNS: Record<RegisterColumnKey, ColumnFilterMeta> = {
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

export const DASH_SUMMARY_FILTERABLE_COLUMNS: Record<DashSummaryColumnKey, ColumnFilterMeta> = {
  'Store / Business': { kind: 'dropdown', title: 'Filter Store / Business', valueLabel: 'Store / Business' },
  Category: { kind: 'dropdown', title: 'Filter Category', valueLabel: 'Category' },
  Subcategory: { kind: 'dropdown', title: 'Filter Subcategory', valueLabel: 'Subcategory' },
  'Expense Amount (\u20B9)': { kind: 'number', title: 'Filter Expense Amount', valueLabel: 'Expense Amount (\u20B9)' },
  'Total Expenses': { kind: 'number', title: 'Filter Total Expenses', valueLabel: 'Total Expenses (\u20B9)' },
  'Cash Out': { kind: 'number', title: 'Filter Cash Out', valueLabel: 'Cash Out (\u20B9)' },
  'Bank / UPI Out': { kind: 'number', title: 'Filter Bank / UPI Out', valueLabel: 'Bank / UPI Out (\u20B9)' },
  'Salary Advance': { kind: 'number', title: 'Filter Salary Advance', valueLabel: 'Salary Advance (\u20B9)' },
};

export const ACTIVITY_FILTERABLE_COLUMNS: Record<ActivityColumnKey, ColumnFilterMeta> = {
  Date: { kind: 'date', title: 'Filter Date', valueLabel: 'Date' },
  Time: { kind: 'text', title: 'Filter Time', valueLabel: 'Time' },
  Actor: { kind: 'dropdown', title: 'Filter Actor', valueLabel: 'Actor' },
  Action: { kind: 'dropdown', title: 'Filter Action', valueLabel: 'Action' },
  Module: { kind: 'dropdown', title: 'Filter Module', valueLabel: 'Module' },
  'Store / Business': { kind: 'dropdown', title: 'Filter Store / Business', valueLabel: 'Store / Business' },
  Description: { kind: 'text', title: 'Filter Description', valueLabel: 'Description' },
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

export function isColumnFilterActive(kind: ColumnFilterKind, spec?: ColumnFilterSpec): boolean {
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

function evalDateFilter(d: string, spec: ColumnFilterSpec): boolean {
  const from = spec.value?.trim() || '';
  const to = spec.valueTo?.trim() || '';
  if (spec.condition === 'between') {
    return (!from || (Boolean(d) && d >= from)) && (!to || (Boolean(d) && d <= to));
  }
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

export function matchesRegisterColumnFilter(
  col: RegisterColumnKey,
  spec: ColumnFilterSpec,
  e: ApiExpenseRecord,
): boolean {
  switch (col) {
    case 'Date':
      return evalDateFilter(e.date, spec);
    case 'Amount':
      return evalNumberFilter(Number(e.amount), spec);
    case 'Comments':
      return evalTextFilter(e.comments || '', spec);
    case 'Proof / Bill Attachment': {
      if (spec.condition === 'has') return Boolean(e.attachment?.knownPresent);
      if (spec.condition === 'none') return !e.attachment?.knownPresent;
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
                  : e.locked
                    ? 'Locked'
                    : e.status;
      return evalDropdownFilter(val, spec);
    }
  }
}

export function matchesActivityColumnFilter(
  col: ActivityColumnKey,
  spec: ColumnFilterSpec,
  l: ApiExpenseActivityRecord,
): boolean {
  switch (col) {
    case 'Date':
      return evalDateFilter(l.isoDate || l.logDate, spec);
    case 'Time':
      return evalTextFilter(l.timeLabel || l.at || '', spec);
    case 'Actor':
      return evalDropdownFilter(l.actor || '', spec);
    case 'Action':
      return evalDropdownFilter(l.action || '', spec);
    case 'Module':
      return evalDropdownFilter(l.moduleLabel || l.category || '', spec);
    case 'Store / Business':
      return evalDropdownFilter(l.storeName || '', spec);
    case 'Description':
      return evalTextFilter(l.text || '', spec);
    case 'Reason':
      return evalTextFilter(l.reason || '', spec);
  }
}

export function matchesDashSummaryFilter(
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

export function FilterFunnelIcon({ active = false }: { active?: boolean }): ReactNode {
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

export function ColumnFilterPopover<K extends string = RegisterColumnKey>({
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
    const rect = anchorEl?.getBoundingClientRect?.();
    if (!rect) {
      return { top: 0, left: 8, width: 260, maxHeight: 300 };
    }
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
      const rect = anchorEl?.getBoundingClientRect?.();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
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
      if (anchorEl?.contains?.(target) || popRef.current?.contains(target)) return;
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

  const maxFilterDate = localTodayIso();

  const handleSubmit = (): void => {
    setErr('');
    if (meta.kind === 'date') {
      if (draft.condition === 'between') {
        const rangeErr = validateExpenseDateRange(draft.value || '', draft.valueTo || '', maxFilterDate);
        if (rangeErr) {
          setErr(rangeErr);
          return;
        }
      } else {
        const singleErr = validateExpenseDateRange(draft.value || '', '', maxFilterDate);
        if (singleErr) {
          setErr(singleErr);
          return;
        }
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
          onChange={e => {
            setErr('');
            setDraft(prev => ({ ...prev, condition: e.target.value as AnyColumnCondition }));
          }}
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
              max={draft.valueTo && draft.valueTo < maxFilterDate ? draft.valueTo : maxFilterDate}
              onChange={e => {
                setErr('');
                const next = updateDateRangeFrom(e.target.value, draft.valueTo || '', maxFilterDate);
                setDraft(p => ({ ...p, value: next.from, valueTo: next.to }));
              }}
            />
          </label>
          <label className="exp-cf-fld">
            <span>End Date</span>
            <input
              type="date"
              aria-label="End Date"
              value={draft.valueTo || ''}
              min={draft.value || undefined}
              max={maxFilterDate}
              onChange={e => {
                setErr('');
                const next = updateDateRangeTo(draft.value || '', e.target.value, maxFilterDate);
                setDraft(p => ({ ...p, valueTo: next.to }));
              }}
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
            max={maxFilterDate}
            onChange={e => {
              setErr('');
              setDraft(p => ({ ...p, value: clampDateNotFuture(e.target.value, maxFilterDate) }));
            }}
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

export function useColumnFilterState<K extends string>(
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
