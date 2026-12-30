import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode, TouchEvent as ReactTouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../../context/LanguageContext';
import type { AttendanceDb, ExportFormat, IconName, TblProps } from './attendance.types';
import { exportTabularData, printSheet } from './attendanceEngine';

const ICON_PATHS: Record<IconName, ReactNode> = {
  calendarCheck: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" />
    </>
  ),
  chevronsLeft: <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />,
  chevronsRight: <path d="m13 17 5-5-5-5M6 17l5-5-5-5" />,
  dashboard: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  notifications: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ),
  register: (
    <>
      <rect x="4" y="4" width="16" height="18" rx="2" />
      <path d="M9 2h6v4H9zM8 11h8M8 15h8M8 19h5" />
    </>
  ),
  daily: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  tracking: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  regularize: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M9 15l2 2 4-4" />
    </>
  ),
  overtime: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  shifts: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </>
  ),
  leave: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M10 15h4M12 13v4" />
    </>
  ),
  holidays: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M12 13l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.3z" />
    </>
  ),
  branches: (
    <>
      <rect x="4" y="3" width="10" height="18" rx="1" />
      <path d="M14 9h5a1 1 0 0 1 1 1v11M8 7h2M8 11h2M8 15h2M17 13h.01M17 17h.01" />
    </>
  ),
  reports: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  payroll: (
    <>
      <path d="m12 2 9 4.5-9 4.5-9-4.5z" />
      <path d="m3 12 9 4.5 9-4.5M3 17.5 12 22l9-4.5" />
    </>
  ),
  activity: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  plane: <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />,
  listAlert: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9h10M7 13h10M7 17h6" />
    </>
  ),
  chevLeft: <path d="m15 18-6-6 6-6" />,
  chevRight: <path d="m9 18 6-6-6-6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 18 6-6-6-6" />,
  printer: (
    <>
      <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </>
  ),
  upload: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </>
  ),
  send: (
    <>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </>
  ),
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  unlock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </>
  ),
  edit: (
    <>
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </>
  ),
  pencil: (
    <>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </>
  ),
  eye: (
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.35-4.35" />
    </>
  ),
  reset: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

export function Badge({ t }: { t: string }): ReactNode {
  return <span className={`att-badge t-${t.toLowerCase().replace(/[^a-z]/g, '')}`}>{t}</span>;
}

export function Card({ title, icon, children, right }: { title?: string; icon?: ReactNode; children: ReactNode; right?: ReactNode }): ReactNode {
  return (
    <section className="att-card">
      {(title || right) && (
        <header>
          <div className="att-card-title">
            {icon && <span className="att-card-ico">{icon}</span>}
            {title && <h3>{title}</h3>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone = '', icon, sub }: { label: string; value: ReactNode; tone?: string; icon?: ReactNode; sub?: string }): ReactNode {
  return (
    <div className={`att-stat ${tone}`}>
      {icon && <div className="att-stat-ico">{icon}</div>}
      <div className="att-stat-body">
        <span>{label}</span>
        <b>{value}</b>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

export function ProgressRing({ percent, label }: { percent: number; label: string }): ReactNode {
  const { t } = useLanguage();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="att-stat att-stat-ring">
      <div className="att-ring-wrap">
        <svg className="att-ring" width="44" height="44" viewBox="0 0 44 44" aria-label={`${label}: ${clamped}%`}>
          <circle className="att-ring-bg" cx="22" cy="22" r={r} strokeWidth="4.5" fill="none" />
          <circle
            className="att-ring-fg"
            cx="22"
            cy="22"
            r={r}
            strokeWidth="4.5"
            fill="none"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <strong className="att-ring-pct">{clamped}%</strong>
      </div>
      <div className="att-stat-body">
        <span>{label} {t('staff_rate', 'Rate')}</span>
        <b className="att-ring-val">{clamped}%</b>
      </div>
    </div>
  );
}

export function Fld({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <label className="att-fld">
      <span>{label}</span>
      {children}
    </label>
  );
}

const PAGE_SIZES = [5, 10, 20, 50];

function PagSelect({
  value,
  options,
  onChange,
}: {
  value: number;
  options: number[];
  onChange: (n: number) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const toggle = (): void => {
    if (open) {
      setOpen(false);
      return;
    }
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;
    const width = Math.min(Math.max(rect.width, 76), vw - pad * 2);
    const left = Math.min(Math.max(pad, rect.left), vw - width - pad);
    const estH = options.length * 32 + 10;
    const openUp = vh - rect.bottom - pad < estH && rect.top - pad > vh - rect.bottom - pad;
    const top = openUp ? Math.max(pad, rect.top - estH - 4) : rect.bottom + 4;
    setPos({ top, left, width });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent): void => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = (e: Event): void => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onResize = (): void => setOpen(false);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`att-pag-select att-pag-btn${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label="Rows per page"
        onClick={toggle}
      >
        <span>{value}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && pos && createPortal(
        <div className="att att-pag-portal">
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label="Rows per page"
            className="att-pag-menu"
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            {options.map(sz => (
              <button
                key={sz}
                type="button"
                role="option"
                aria-selected={sz === value}
                className={`att-pag-opt${sz === value ? ' is-selected' : ''}`}
                onClick={() => {
                  onChange(sz);
                  setOpen(false);
                  btnRef.current?.focus();
                }}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

function useTableColumnResize(storageKey: string | undefined, enabled: boolean) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [resizingCol, setResizingCol] = useState<string | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>(() => {
    if (!enabled || !storageKey || typeof window === 'undefined') return {};
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, number>;
        }
      }
    } catch {
      /* ignore malformed storage */
    }
    return {};
  });

  useEffect(() => {
    if (!enabled || !storageKey || typeof window === 'undefined') return;
    try {
      if (Object.keys(widths).length === 0) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, JSON.stringify(widths));
    } catch {
      /* ignore storage quota errors */
    }
  }, [enabled, storageKey, widths]);

  useEffect(() => () => { cleanupRef.current?.(); }, []);

  const onResizeStart = (
    e: ReactMouseEvent<HTMLSpanElement> | ReactTouchEvent<HTMLSpanElement>,
    colName: string,
  ): void => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    cleanupRef.current?.();

    const startX = 'touches' in e && e.touches.length > 0
      ? e.touches[0].clientX
      : ('clientX' in e ? e.clientX : 0);
    const isRtl = typeof document !== 'undefined' &&
      (document.dir === 'rtl' || document.body?.classList?.contains('rtl-layout'));

    const measured: Record<string, number> = {};
    scrollRef.current?.querySelectorAll('thead th[data-col-name]').forEach(th => {
      const name = th.getAttribute('data-col-name');
      if (name) measured[name] = widths[name] || Math.round(th.getBoundingClientRect().width);
    });

    const startWidth = measured[colName] || widths[colName] || 130;
    const minW = 64;
    const maxW = 720;
    setResizingCol(colName);

    const onMove = (ev: globalThis.MouseEvent | globalThis.TouchEvent): void => {
      const x = 'touches' in ev && ev.touches.length > 0
        ? ev.touches[0].clientX
        : ('clientX' in ev ? ev.clientX : undefined);
      if (typeof x !== 'number') return;
      if ('touches' in ev) ev.preventDefault();
      const delta = isRtl ? startX - x : x - startX;
      const nextWidth = Math.max(minW, Math.min(maxW, Math.round(startWidth + delta)));
      setWidths(prev => ({ ...measured, ...prev, [colName]: nextWidth }));
    };

    const cleanup = (): void => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      cleanupRef.current = null;
    };

    const onEnd = (): void => {
      setResizingCol(null);
      cleanup();
    };

    cleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
  };

  const resetCol = (colName: string): void => {
    if (!enabled) return;
    setWidths(prev => {
      if (!(colName in prev)) return prev;
      const copy = { ...prev };
      delete copy[colName];
      return copy;
    });
  };

  return { scrollRef, widths, resizingCol, onResizeStart, resetCol };
}

export function Tbl({
  head,
  rows,
  rowClasses,
  empty = 'Nothing to show yet.',
  defaultPageSize = 10,
  visibleIndices,
  className,
  renderHead,
  colClassName,
  tableStyle,
  renderExpandedRow,
  resizable = false,
  resizeKey,
}: TblProps): ReactNode {
  const { t } = useLanguage();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const { scrollRef, widths, resizingCol, onResizeStart, resetCol } = useTableColumnResize(resizeKey, resizable);
  useEffect(() => {
    setPage(1);
  }, [rows.length]);
  if (!rows.length) return <p className="att-empty">{empty}</p>;
  const activeIndices = visibleIndices && visibleIndices.length > 0 ? visibleIndices : head.map((_, idx) => idx);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, rows.length);
  const pagedRows = rows.slice(startIdx, endIdx);
  const hasCustomWidths = resizable && activeIndices.some(colIdx => (widths[head[colIdx]] ?? 0) > 0);
  const totalResizedWidth = hasCustomWidths
    ? activeIndices.reduce((sum, colIdx) => sum + (widths[head[colIdx]] || 130), 0)
    : undefined;
  const mergedTableStyle = hasCustomWidths && totalResizedWidth
    ? { ...tableStyle, width: `${totalResizedWidth}px`, minWidth: '100%' }
    : tableStyle;

  return (
    <div className={`att-tbl-wrap${className ? ` ${className}` : ''}`}>
      <div
        ref={scrollRef}
        className={`att-scroll${resizable ? ' is-resizable' : ''}${resizingCol ? ' is-col-resizing' : ''}`}
      >
        <table className={hasCustomWidths ? 'is-resized' : undefined} style={mergedTableStyle}>
          {hasCustomWidths && (
            <colgroup>
              {activeIndices.map(colIdx => (
                <col key={`${head[colIdx]}-${colIdx}`} style={{ width: `${widths[head[colIdx]] || 130}px` }} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr>
              {activeIndices.map(colIdx => {
                const label = head[colIdx];
                const customW = hasCustomWidths ? (widths[label] || 130) : undefined;
                return (
                  <th
                    key={`${label}-${colIdx}`}
                    data-col-name={label}
                    className={colClassName?.(colIdx, label)}
                    style={customW ? { width: `${customW}px`, minWidth: `${customW}px` } : undefined}
                  >
                    <span className="att-th-label">
                      {renderHead ? renderHead(label, colIdx) : label}
                    </span>
                    {resizable && (
                      <span
                        className={`att-col-resizer${resizingCol === label ? ' is-resizing' : ''}`}
                        onMouseDown={e => onResizeStart(e, label)}
                        onTouchStart={e => onResizeStart(e, label)}
                        onDoubleClick={e => { e.stopPropagation(); resetCol(label); }}
                        onClick={e => e.stopPropagation()}
                        title="Drag to resize column • Double-click to reset"
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Resize ${label} column`}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((r, i) => {
              const absIdx = startIdx + i;
              const rowCls = rowClasses?.[absIdx] || undefined;
              const expanded = renderExpandedRow?.(absIdx);
              return (
                <Fragment key={absIdx}>
                  <tr className={rowCls}>
                    {activeIndices.map(colIdx => (
                      <td key={colIdx} className={colClassName?.(colIdx, head[colIdx])}>
                        {r[colIdx]}
                      </td>
                    ))}
                  </tr>
                  {expanded && (
                    <tr className="att-expanded-row">
                      <td colSpan={activeIndices.length}>{expanded}</td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="att-pag" role="navigation" aria-label="Table pagination">
        <div className="att-pag-size">
          <span>{t('staff_rows_per_page', 'Rows per page:')}</span>
          <PagSelect
            value={pageSize}
            options={PAGE_SIZES}
            onChange={sz => {
              setPageSize(sz);
              setPage(1);
            }}
          />
        </div>
        <span className="att-pag-range">
          {startIdx + 1}–{endIdx} {t('staff_of', 'of')} {rows.length}
        </span>
        <div className="att-pag-ctrl">
          <button type="button" className="att-pag-icon-btn" disabled={safePage <= 1} onClick={() => setPage(1)} aria-label="First page" title="First page">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg>
          </button>
          <button type="button" className="att-pag-icon-btn" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page" title="Previous page">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg>
          </button>
          <button type="button" className="att-pag-icon-btn" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} aria-label="Next page" title="Next page">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg>
          </button>
          <button type="button" className="att-pag-icon-btn" disabled={safePage >= totalPages} onClick={() => setPage(totalPages)} aria-label="Last page" title="Last page">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmpSelect({ db, value, onChange, all }: { db: AttendanceDb; value: string; onChange: (v: string) => void; all?: boolean }): ReactNode {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}>
      {all && <option value="">All employees</option>}
      {db.employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
    </select>
  );
}

export function Approve({ onOk, onNo }: { onOk: () => void; onNo: () => void }): ReactNode {
  return (
    <span className="att-btns">
      <button type="button" className="ok" onClick={onOk}>Approve</button>
      <button type="button" className="no" onClick={onNo}>Reject</button>
    </span>
  );
}

export function LockedBanner({ month, onUnlock }: { month: string; onUnlock: (reason: string) => void }): ReactNode {
  const [reason, setReason] = useState('');
  return (
    <div className="att-banner warn">
      <div className="att-banner-msg">
        <Icon name="lock" size={16} />
        <span>Attendance for <strong>{month}</strong> is locked. Unlock to edit or mark records.</span>
      </div>
      <div className="att-inline">
        <input
          value={reason}
          onChange={e => setReason(e.target.value)}
          placeholder="Unlock reason (optional)"
          aria-label="Reason to unlock attendance"
        />
        <button
          type="button"
          className="primary"
          onClick={() => {
            onUnlock(reason.trim() || 'Quick unlock from attendance view');
            setReason('');
          }}
        >
          <Icon name="unlock" size={14} /> Unlock Attendance
        </button>
      </div>
    </div>
  );
}

export function ExportBar({
  filenameBase,
  title,
  head,
  rows,
  onAfterExport,
}: {
  filenameBase: string;
  title: string;
  head: string[];
  rows: (string | number)[][];
  onAfterExport?: (fmt: ExportFormat) => void;
}): ReactNode {
  const { t } = useLanguage();
  const run = (format: ExportFormat): void => {
    exportTabularData(format, filenameBase, title, head, rows);
    onAfterExport?.(format);
  };
  return (
    <div className="att-export-bar no-print" role="group" aria-label="Report export and print options">
      <button
        type="button"
        className="mini att-export-btn"
        onClick={() => run('csv')}
        disabled={!rows.length}
        title="Download CSV report"
      >
        <Icon name="download" size={14} />
        <span>CSV</span>
      </button>
      <button
        type="button"
        className="mini att-export-btn"
        onClick={() => run('xlsx')}
        disabled={!rows.length}
        title="Download Excel report"
      >
        <Icon name="download" size={14} />
        <span>Excel</span>
      </button>
      <button
        type="button"
        className="mini att-export-btn"
        onClick={() => run('pdf')}
        disabled={!rows.length}
        title="Download PDF report"
      >
        <Icon name="download" size={14} />
        <span>PDF</span>
      </button>
      <button
        type="button"
        className="mini att-export-btn"
        onClick={() => printSheet()}
        disabled={!rows.length}
        title="Print report"
      >
        <Icon name="printer" size={14} />
        <span>{t('staff_print', 'Print')}</span>
      </button>
    </div>
  );
}
