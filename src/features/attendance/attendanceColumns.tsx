import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { computeVisibleIndices } from './attendanceEngine';

const STORAGE_PREFIX = 'washdoor_att_cols_';

interface StoredColPref {
  visible: string[];
  known: string[];
}

export interface UseTableColumnsOptions {
  required?: readonly string[];
  /** Column labels always kept visible in the table without appearing in Manage Columns or its count. */
  excluded?: readonly string[];
  /** Optional initial subset of visible columns when no user preference has been saved yet. */
  defaultVisible?: readonly string[];
  /** Keep popover inside viewport and recalculate on scroll/resize. */
  adaptivePopover?: boolean;
}

export interface UseTableColumnsResult {
  control: ReactNode;
  visibleIndices: number[];
  visibleHead: string[];
  filterRows: <T>(rows: readonly (readonly T[])[]) => T[][];
}

function readColPref(tableId: string): StoredColPref | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${tableId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredColPref>;
    if (!Array.isArray(parsed.visible) || !Array.isArray(parsed.known)) return null;
    return {
      visible: parsed.visible.filter((v): v is string => typeof v === 'string'),
      known: parsed.known.filter((v): v is string => typeof v === 'string'),
    };
  } catch {
    return null;
  }
}

function writeColPref(tableId: string, pref: StoredColPref): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${tableId}`, JSON.stringify(pref));
  } catch {
    /* ignore storage quota errors */
  }
}

function resolveColPref(
  namedLabels: readonly string[],
  requiredSet: ReadonlySet<string>,
  stored: StoredColPref | null,
  defaultVisibleSet: ReadonlySet<string> | null
): StoredColPref {
  if (!stored) {
    const initialVisible = defaultVisibleSet
      ? namedLabels.filter(label => requiredSet.has(label) || defaultVisibleSet.has(label))
      : [...namedLabels];
    return {
      visible: initialVisible.length > 0 ? initialVisible : [...namedLabels],
      known: [...namedLabels],
    };
  }
  const visible = namedLabels.filter(
    label =>
      requiredSet.has(label) ||
      stored.visible.includes(label) ||
      !stored.known.includes(label)
  );
  return {
    visible: visible.length > 0 ? visible : [...namedLabels],
    known: [...namedLabels],
  };
}

interface ColumnPickerProps {
  namedLabels: readonly string[];
  requiredSet: ReadonlySet<string>;
  visibleList: readonly string[];
  onToggleColumn: (label: string) => void;
  onToggleAll: () => void;
  onReset: () => void;
  adaptivePopover?: boolean;
}

function ColumnPicker({
  namedLabels,
  requiredSet,
  visibleList,
  onToggleColumn,
  onToggleAll,
  onReset,
  adaptivePopover = false,
}: ColumnPickerProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);
  const [fixedPos, setFixedPos] = useState<{ top?: number; bottom?: number; left: number; width: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const visibleSet = new Set(visibleList);
  const totalCount = namedLabels.length;
  const visibleCount = visibleList.length;
  const allSelected = visibleCount === totalCount;

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (ev: MouseEvent): void => {
      const target = ev.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if (popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleEsc = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !adaptivePopover) return undefined;
    const updatePosition = (): void => {
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const margin = 8;
      const popoverW = Math.min(304, window.innerWidth - margin * 2);
      const estHeight = Math.min(420, 160 + namedLabels.length * 38);
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const shouldOpenUp = spaceBelow < Math.min(estHeight, 280) && spaceAbove > spaceBelow;
      const availableHeight = Math.max(180, (shouldOpenUp ? spaceAbove : spaceBelow) - 8);
      const left = Math.min(Math.max(margin, rect.right - popoverW), window.innerWidth - popoverW - margin);
      const finalMax = Math.floor(Math.min(estHeight, availableHeight, window.innerHeight - margin * 2));
      setAlignLeft(left !== Math.max(margin, rect.right - popoverW));
      setOpenUp(shouldOpenUp);
      setMaxHeight(finalMax);
      setFixedPos(shouldOpenUp
        ? { bottom: Math.max(margin, window.innerHeight - rect.top + 8), left, width: popoverW }
        : { top: Math.max(margin, rect.bottom + 8), left, width: popoverW });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePosition) : null;
    const main = wrapRef.current?.closest('.att-main');
    const side = wrapRef.current?.closest('.att')?.querySelector('.att-side');
    if (ro && main) ro.observe(main);
    if (ro && side) ro.observe(side);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      ro?.disconnect();
    };
  }, [open, adaptivePopover, namedLabels.length]);

  const handleToggleOpen = (): void => {
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const boundEl = wrapRef.current.closest('.att-main, .att-card');
      const boundLeft = boundEl ? boundEl.getBoundingClientRect().left + 8 : 8;
      const popoverW = Math.min(304, window.innerWidth - 32);
      const estHeight = Math.min(410, 152 + namedLabels.length * 38);
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 72;
      const fitsOpeningLeftward = rect.right - popoverW >= boundLeft;
      setAlignLeft(!fitsOpeningLeftward && rect.left + popoverW <= window.innerWidth - 12);
      setOpenUp(spaceBelow < estHeight && spaceAbove > spaceBelow);
      if (adaptivePopover) {
        const margin = 8;
        const shouldOpenUp = spaceBelow < Math.min(estHeight, 280) && spaceAbove > spaceBelow;
        const availableHeight = Math.max(180, (shouldOpenUp ? spaceAbove : spaceBelow) - 8);
        const width = Math.min(304, window.innerWidth - margin * 2);
        const left = Math.min(Math.max(margin, rect.right - width), window.innerWidth - width - margin);
        setMaxHeight(Math.floor(Math.min(estHeight, availableHeight, window.innerHeight - 16)));
        setFixedPos(shouldOpenUp
          ? { bottom: Math.max(margin, window.innerHeight - rect.top + 8), left, width }
          : { top: Math.max(margin, rect.bottom + 8), left, width });
      } else {
        setMaxHeight(undefined);
        setFixedPos(null);
      }
    } else if (open) {
      setFixedPos(null);
    }
    setOpen(prev => !prev);
  };

  return (
    <div ref={wrapRef} className="att-col-wrap no-print">
      <button
        type="button"
        className={`att-col-btn${open ? ' open' : ''}`}
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Configure visible columns"
      >
        <svg className="att-col-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <line x1="9" y1="3" x2="9" y2="21" />
          <line x1="15" y1="3" x2="15" y2="21" />
        </svg>
        <span>Columns</span>
        <span className={`att-col-pill${allSelected ? ' muted' : ''}`}>{visibleCount}</span>
        <svg className="att-col-chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (() => {
        const popover = (
        <div
          ref={popRef}
          className={`att-col-popover${alignLeft ? ' align-left' : ''}${openUp ? ' open-up' : ''}${adaptivePopover ? ' is-adaptive is-fixed-pos' : ''}`}
          role="dialog"
          aria-label="Manage table columns"
          style={adaptivePopover && fixedPos ? { position: 'fixed', top: fixedPos.top, bottom: fixedPos.bottom, left: fixedPos.left, right: 'auto', width: fixedPos.width, maxHeight: maxHeight ?? undefined } : (adaptivePopover && maxHeight ? { maxHeight } : undefined)}
          onClick={e => e.stopPropagation()}
        >
          <div className="att-col-pop-head">
            <div className="att-col-pop-title-grp">
              <span className="att-col-pop-title">Manage Columns</span>
              <span className="att-col-pop-sub">Choose which columns to display</span>
            </div>
            <div className="att-col-pop-actions">
              <span className="att-col-count-pill">{visibleCount}/{totalCount}</span>
              <button
                type="button"
                className="att-col-all-btn"
                onClick={onToggleAll}
              >
                {allSelected ? 'Clear' : 'Select All'}
              </button>
            </div>
          </div>

          <div className="att-col-list">
            <div className="att-col-sec">Table Columns</div>
            {namedLabels.map(label => {
              const isRequired = requiredSet.has(label);
              const isChecked = isRequired || visibleSet.has(label);
              return (
                <button
                  key={label}
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  className={`att-col-item${isChecked ? ' is-checked' : ''}${isRequired ? ' is-fixed' : ''}`}
                  onClick={() => {
                    if (!isRequired) onToggleColumn(label);
                  }}
                  title={isRequired ? `${label} is a required column` : `Toggle ${label}`}
                >
                  <span className="att-col-item-left">
                    <span className={`att-col-check${isChecked ? ' checked' : ''}${isRequired ? ' is-fixed' : ''}`}>
                      {isChecked && (
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </span>
                    <span className="att-col-label">{label}</span>
                  </span>
                  {isRequired && (
                    <span className="att-col-req">
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      Required
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="att-col-pop-foot">
            <button type="button" className="att-col-reset" onClick={onReset}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              Reset
            </button>
            <button type="button" className="att-col-apply" onClick={() => setOpen(false)}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Apply Columns
            </button>
          </div>
        </div>
        );
        return adaptivePopover && typeof document !== 'undefined' ? createPortal(popover, document.body) : popover;
      })()}
    </div>
  );
}

/** Manages per-table visible columns with localStorage persistence and synced header/cell filtering. */
export function useTableColumns(
  tableId: string,
  head: readonly string[],
  options?: UseTableColumnsOptions
): UseTableColumnsResult {
  const [overrides, setOverrides] = useState<Record<string, StoredColPref>>({});

  const excludedList = options?.excluded ?? [];
  const excludedSet = new Set(excludedList);
  const namedLabels = head.filter(h => h.trim() !== '' && !excludedSet.has(h));
  const explicitReqs = (options?.required ?? []).filter(r => namedLabels.includes(r));
  const requiredList = explicitReqs.length > 0 ? explicitReqs : namedLabels.slice(0, 1);
  const requiredSet = new Set(requiredList);
  const defaultVisibleSet = options?.defaultVisible ? new Set(options.defaultVisible) : null;

  const stored = overrides[tableId] ?? readColPref(tableId);
  const resolved = resolveColPref(namedLabels, requiredSet, stored, defaultVisibleSet);

  const updatePref = (nextVisible: string[]): void => {
    const ordered = namedLabels.filter(l => requiredSet.has(l) || nextVisible.includes(l));
    const nextPref: StoredColPref = {
      visible: ordered.length > 0 ? ordered : [...namedLabels],
      known: [...namedLabels],
    };
    writeColPref(tableId, nextPref);
    setOverrides(prev => ({ ...prev, [tableId]: nextPref }));
  };

  const handleToggleColumn = (label: string): void => {
    if (requiredSet.has(label)) return;
    const isCurrentlyVisible = resolved.visible.includes(label);
    const next = isCurrentlyVisible
      ? resolved.visible.filter(l => l !== label)
      : [...resolved.visible, label];
    updatePref(next);
  };

  const handleToggleAll = (): void => {
    if (resolved.visible.length === namedLabels.length) {
      updatePref(requiredList);
    } else {
      updatePref([...namedLabels]);
    }
  };

  const handleReset = (): void => {
    const resetVisible = defaultVisibleSet
      ? namedLabels.filter(l => requiredSet.has(l) || defaultVisibleSet.has(l))
      : [...namedLabels];
    updatePref(resetVisible.length > 0 ? resetVisible : [...namedLabels]);
  };

  const visibleIndices = computeVisibleIndices(head, resolved.visible, excludedList);

  const visibleHead = visibleIndices.map(idx => head[idx]);
  const filterRows = <T,>(rows: readonly (readonly T[])[]): T[][] =>
    rows.map(row => visibleIndices.map(idx => row[idx]));

  const control = namedLabels.length > 0 ? (
    <ColumnPicker
      namedLabels={namedLabels}
      requiredSet={requiredSet}
      visibleList={resolved.visible}
      onToggleColumn={handleToggleColumn}
      onToggleAll={handleToggleAll}
      onReset={handleReset}
      adaptivePopover={options?.adaptivePopover}
    />
  ) : null;

  return { control, visibleIndices, visibleHead, filterRows };
}
