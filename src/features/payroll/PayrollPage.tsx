import { useTableColumns } from '../attendance/attendanceColumns';
import { isValidElement, useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, TouchEvent as ReactTouchEvent } from 'react';
import './payroll.css';
import { sanitizeNumericAmountInput } from '../staff-management/staffValidation';
import {
  WORK_FIELDS,
  ZA,
  ZW,
  autoComputeAbsent,
  calcRow,
  formatBaseCalculationStep,
  r2,
  workKey as k,
} from './payrollCalc';
import type {
  Adj,
  Kind,
  Model,
  PayrollDb as Db,
  PayrollEmployee as Employee,
  Period,
  Row,
  Rules,
  WorkVals,
} from './payroll.types';
import { exportTabularData } from '../attendance/attendanceEngine';
import {
  createPeriod,
  createSalaryPayment,
  createShift,
  deleteAdjustmentOverrides,
  deletePeriod,
  deleteSalaryPayment,
  deleteShift,
  downloadPayslipPdfByEmployee,
  downloadPayslipPdfById,
  exportMonthlyRegister,
  finalizePeriod,
  getMonthlyRegister,
  importAttendanceWorkRecords,
  reopenPeriod,
  resetWorkRecord,
  updatePayRules,
  updateShift,
  upsertAdjustment,
  upsertAdjustmentOverrides,
  upsertWorkRecord,
  type ShiftResponse,
  type WorkRecordResponse,
} from '../../services/payrollApiService';
import {
  createEmptyPayrollState,
  extractPayrollError,
  fetchPayrollStateFromApi,
  mapMonthlyRegisterRow,
  type HydratedPayrollState,
} from '../../services/payrollHydrationService';

import {
  AdvanceRepaymentsPanel,
  DeductionLedgerPanel,
  EmployeeAdvancesPanel,
  FinanceAuditLogsPanel,
  PfEsiPanel,
  SalarySubTabsBar,
  usePayrollFinanceStore,
  type PayrollFinanceStore,
} from './PayrollFinanceTabs';

/* ---------- types ---------- */
interface AskOpts { title: string; text: string; yes?: string; danger?: boolean; info?: boolean }
type Ask = (o: AskOpts, run?: () => void) => void;
interface V {
  state: HydratedPayrollState;
  db: Db;
  finance: PayrollFinanceStore;
  runApi: (task: () => Promise<void>, successMessage: string, preferredPeriodId?: string) => Promise<boolean>;
  reload: (preferredPeriodId?: string) => Promise<void>;
  notify: (msg: string) => void;
  p: Period;
  rows: Row[];
  all: Row[];
  emps: Employee[];
  locked: boolean;
  ask: Ask;
  go: (tab: string) => void;
  branch: string;
  setBranch: (v: string) => void;
  q: string;
  setQ: (v: string) => void;
}

/* ---------- helpers ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => iso(new Date());
const dateOf = (d: string) => new Date(`${d}T00:00:00`);
const addDays = (d: string, n: number) => { const x = dateOf(d); x.setDate(x.getDate() + n); return iso(x); };
const dayCount = (a: string, b: string) => Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 86400000) + 1;
const monthRange = (d: string): [string, string] => { const x = dateOf(d); return [iso(new Date(x.getFullYear(), x.getMonth(), 1)), iso(new Date(x.getFullYear(), x.getMonth() + 1, 0))]; };
const RS = '\u20B9';
const money = (n: number) => `${RS}${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const plabel = (p: Period) => `${p.start} to ${p.end}`;

const MODELS: Model[] = ['monthly', 'weekly', 'daily', 'hourly', 'garment', 'delivery', 'contract'];
const MODEL_NAME: Record<Model, string> = { monthly: 'Monthly salary', weekly: 'Weekly salary', daily: 'Daily wage', hourly: 'Hourly rate', garment: 'Garment-based', delivery: 'Delivery-based', contract: 'Contract' };
const METHODS = ['Cash', 'Bank Transfer', 'UPI', 'Cheque'];

const triggerBlobDownload = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

/* ---------- payroll calculation ---------- */
function rowsOf(state: HydratedPayrollState, p: Period | null): Row[] {
  if (!p) return [];
  if (state.calculatedRows.length > 0) return state.calculatedRows;
  const raw = p.status === 'Finalized' && p.snapshot ? p.snapshot : state.db.employees.map(e => calcRow(state.db, p, e));
  return raw.map(r => {
    const paid = r2(state.db.payments.filter(x => x.periodId === p.id && x.empId === r.empId).reduce((s, x) => s + x.amount, 0));
    return { ...r, paid, outstanding: Math.max(0, r2(r.net - paid)) };
  });
}
const sumOf = (rows: Row[], f: (r: Row) => number) => r2(rows.reduce((a, r) => a + f(r), 0));

/* ---------- API state hook ---------- */
function useDb() {
  const [state, setState] = useState<HydratedPayrollState>(() => createEmptyPayrollState());
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const activePeriodIdRef = useRef('');

  const reload = useCallback(async (preferredPeriodId?: string): Promise<void> => {
    setLoading(true);
    setError('');
    try {
      const targetId = preferredPeriodId ?? (activePeriodIdRef.current || undefined);
      const next = await fetchPayrollStateFromApi(targetId);
      activePeriodIdRef.current = next.db.activeId;
      setState(next);
    } catch (err) {
      setError(extractPayrollError(err, 'Failed to load Payroll data from backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const runApi = useCallback(
    async (task: () => Promise<void>, successMessage: string, preferredPeriodId?: string): Promise<boolean> => {
      try {
        await task();
        await reload(preferredPeriodId);
        if (successMessage) setToast(successMessage);
        return true;
      } catch (err) {
        const msg = extractPayrollError(err, 'Failed to save payroll changes.');
        setToast(msg);
        return false;
      }
    },
    [reload],
  );

  return { state, db: state.db, runApi, reload, toast, notify: setToast, loading, error };
}

function download(name: string, head: string[], rows: (string | number)[][]) {
  const csv = [head, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  triggerBlobDownload(new Blob([csv], { type: 'text/csv' }), name);
}

/* ---------- small UI parts ---------- */
const IC: Record<string, string> = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2 .8 3.5 2.6 3.5 5.7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  up: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  down: '<path d="M3 7l6 6 4-4 8 8M15 17h6v-6"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  bars: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  printer: '<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 14h2"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevronsLeft: '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>',
  chevronsRight: '<path d="m13 17 5-5-5-5M6 17l5-5-5-5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
};
const Icon = ({ n, size = 18 }: { n: string; size?: number }) => (
  <svg className="pay-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: IC[n] ?? '' }} />
);
const Badge = ({ t }: { t: string }) => <span className={`pay-badge t-${t.toLowerCase().replace(/[^a-z]/g, '')}`}>{t}</span>;
const Card = ({ title, children, right, className }: { title?: string; children: ReactNode; right?: ReactNode; className?: string }) => (
  <section className={`pay-card${className ? ` ${className}` : ''}`}>{(title || right) && <header><h3>{title}</h3>{right}</header>}{children}</section>
);
const Stat = ({ label, value, tone = '', icon, note, onClick }: { label: string; value: ReactNode; tone?: string; icon: string; note?: string; onClick?: () => void }) => (
  <div className={`pay-stat ${tone}${onClick ? ' click' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}>
    <i className="tile"><Icon n={icon} size={20} /></i><div className="body"><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>
  </div>
);
const Fld = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => <label className={`pay-fld${wide ? ' wide' : ''}`}><span>{label}</span>{children}</label>;
const sanitizePayrollNumericInput = (raw: string): string =>
  sanitizeNumericAmountInput(raw).replace(/^0{2,}(?=\.)/, '0');

const guardDecimalKeyDown = (
  e: ReactKeyboardEvent<HTMLInputElement>,
  currentValue: string,
): void => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.length > 1) return;
  if (/^[0-9]$/.test(e.key)) return;
  if (e.key === '.') {
    const selStart = e.currentTarget.selectionStart ?? 0;
    const selEnd = e.currentTarget.selectionEnd ?? 0;
    const selectedHasDot = currentValue.slice(selStart, selEnd).includes('.');
    if (!currentValue.includes('.') || selectedHasDot) return;
  }
  e.preventDefault();
};

const NumIn = ({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) => {
  const [txt, setTxt] = useState(() => String(value ?? 0));
  useEffect(() => {
    setTxt(prev => {
      const prevNum = Number(prev);
      if (prev !== '' && !prev.endsWith('.') && Number.isFinite(prevNum) && prevNum === value) return prev;
      return String(value ?? 0);
    });
  }, [value]);
  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={txt}
      onFocus={e => e.target.select()}
      onKeyDown={e => guardDecimalKeyDown(e, txt)}
      onChange={e => {
        const cleaned = sanitizePayrollNumericInput(e.target.value);
        setTxt(cleaned);
        const parsed = Number(cleaned);
        onChange(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
      }}
      onBlur={() => {
        const parsed = Number(txt);
        const safe = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
        setTxt(String(safe));
      }}
    />
  );
};
const TINTS = ['#2563eb', '#7c4dcc', '#1d8a52', '#d0600f', '#0e8aa6', '#b83a6b'];
const Emp = ({ name, code }: { name: string; code: string }) => {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => (w[0] ?? '').toUpperCase()).join('') || '?';
  const c = TINTS[[...code].reduce((s, ch) => s + ch.charCodeAt(0), 0) % TINTS.length] as string;
  return (
    <div className="pay-emp"><i style={{ background: `color-mix(in srgb, ${c} 15%, transparent)`, color: c }}>{ini}</i><div><b>{name}</b><small>{code}</small></div></div>
  );
};
const isNumeric = (c: ReactNode): boolean => {
  if (typeof c === 'number') return true;
  if (typeof c === 'string') return c.startsWith(RS);
  if (isValidElement(c)) { const ch = (c.props as { children?: ReactNode }).children; return typeof ch === 'string' && ch.startsWith(RS); }
  return false;
};
const PAGE = 10;
function useColumnResize(storageKey: string | undefined, enabled: boolean) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [resizingCol, setResizingCol] = useState<string | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>(() => {
    if (!enabled || !storageKey) return {};
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, number>;
      }
    } catch { /* ignore malformed storage */ }
    return {};
  });

  useEffect(() => {
    if (!enabled || !storageKey) return;
    try {
      if (Object.keys(widths).length === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(widths));
    } catch { /* ignore storage quota errors */ }
  }, [enabled, storageKey, widths]);

  useEffect(() => () => { cleanupRef.current?.(); }, []);

  const onResizeStart = (e: ReactMouseEvent<HTMLSpanElement> | ReactTouchEvent<HTMLSpanElement>, colName: string) => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    cleanupRef.current?.();

    const startX = 'touches' in e && e.touches.length > 0 ? e.touches[0].clientX : ('clientX' in e ? e.clientX : 0);
    const isRtl = typeof document !== 'undefined' && (document.dir === 'rtl' || document.body?.classList?.contains('rtl-layout'));

    const measured: Record<string, number> = {};
    scrollRef.current?.querySelectorAll('thead th[data-col-name]').forEach(th => {
      const name = th.getAttribute('data-col-name');
      if (name) measured[name] = widths[name] || Math.round(th.getBoundingClientRect().width);
    });

    const startWidth = measured[colName] || widths[colName] || 130;
    const minW = 64;
    const maxW = 720;
    setResizingCol(colName);

    const onMove = (ev: globalThis.MouseEvent | globalThis.TouchEvent) => {
      const x = 'touches' in ev && ev.touches.length > 0 ? ev.touches[0].clientX : ('clientX' in ev ? ev.clientX : undefined);
      if (typeof x !== 'number') return;
      if ('touches' in ev) ev.preventDefault();
      const delta = isRtl ? startX - x : x - startX;
      const nextWidth = Math.max(minW, Math.min(maxW, Math.round(startWidth + delta)));
      setWidths(prev => ({ ...measured, ...prev, [colName]: nextWidth }));
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      cleanupRef.current = null;
    };
    const onEnd = () => {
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

  const resetCol = (colName: string) => {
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

type TableColState = ReturnType<typeof useTableColumns>;
interface TblViewProps {
  head: string[];
  rows: ReactNode[][];
  foot?: ReactNode[];
  empty?: string;
  fit?: boolean;
  sheet?: boolean;
  noPage?: boolean;
  redCols?: string[];
  className?: string;
  colState?: TableColState;
  resizable?: boolean;
  resizeKey?: string;
}
function TblView({ head, rows, foot, empty = 'Nothing to show yet.', fit, sheet, noPage, redCols, className, colState, resizable = false, resizeKey }: TblViewProps) {
  const [pg, setPg] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE);
  const { scrollRef, widths, resizingCol, onResizeStart, resetCol } = useColumnResize(resizeKey, resizable);

  if (!rows.length) return <p className="pay-empty">{empty}</p>;

  const activeIndices = noPage || !colState ? head.map((_, idx) => idx) : colState.visibleIndices;
  const activeHead = noPage || !colState ? head : colState.visibleHead;

  const numeric = activeHead.map((_, j) => {
    const origIdx = activeIndices[j];
    return rows.every(r => isNumeric(r[origIdx]) || r[origIdx] === '' || r[origIdx] === '-') && rows.some(r => isNumeric(r[origIdx]));
  });
  const cls = (j: number) => [numeric[j] ? 'num' : '', redCols?.includes(activeHead[j] ?? '') ? 'col-bad' : ''].filter(Boolean).join(' ') || undefined;

  const hasCustomWidths = resizable && activeHead.some(h => (widths[h] ?? 0) > 0);
  const totalResizedWidth = hasCustomWidths
    ? activeHead.reduce((sum, h) => sum + (widths[h] || 130), 0)
    : undefined;

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(pg, pages);
  const lo = noPage ? 0 : (cur - 1) * pageSize;
  const shown = noPage ? rows : rows.slice(lo, lo + pageSize);
  const displayRows = noPage || !colState ? shown : colState.filterRows(shown);
  const displayFoot = foot ? (noPage ? foot : activeIndices.map(idx => foot[idx])) : undefined;

  return (
    <>
      <div
        ref={scrollRef}
        className={`pay-scroll${fit ? ' fit' : ''}${sheet ? ' sheet' : ''}${resizable ? ' is-resizable' : ''}${resizingCol ? ' is-col-resizing' : ''}${className ? ` ${className}` : ''}`}
      >
        <table
          className={hasCustomWidths ? 'is-resized' : undefined}
          style={hasCustomWidths && totalResizedWidth ? { width: `${totalResizedWidth}px`, minWidth: '100%' } : undefined}
        >
          {hasCustomWidths && (
            <colgroup>
              {activeHead.map(h => (
                <col key={h} style={{ width: `${widths[h] || 130}px` }} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr>
              {activeHead.map((h, j) => {
                const customW = hasCustomWidths ? (widths[h] || 130) : undefined;
                return (
                  <th
                    key={`${h}-${j}`}
                    data-col-name={h}
                    className={cls(j)}
                    style={customW ? { width: `${customW}px`, minWidth: `${customW}px` } : undefined}
                  >
                    <span className="pay-th-label">{h}</span>
                    {resizable && (
                      <span
                        className={`pay-col-resizer${resizingCol === h ? ' is-resizing' : ''}`}
                        onMouseDown={e => onResizeStart(e, h)}
                        onTouchStart={e => onResizeStart(e, h)}
                        onDoubleClick={e => { e.stopPropagation(); resetCol(h); }}
                        onClick={e => e.stopPropagation()}
                        title="Drag to resize column • Double-click to reset"
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Resize ${h} column`}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>{displayRows.map((r, i) => <tr key={lo + i}>{r.map((c, j) => <td key={j} className={cls(j)}>{c}</td>)}</tr>)}</tbody>
          {displayFoot && <tfoot><tr>{displayFoot.map((c, j) => <td key={j} className={cls(j)}>{c}</td>)}</tr></tfoot>}
        </table>
      </div>
      {!noPage && (
        <div className="pay-pager pay-pager2 no-print">
          <label className="pay-rpp">Rows per page:
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPg(1); }}>
              {[10, 15, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <span className="pay-range">{lo + 1}&ndash;{Math.min(lo + pageSize, rows.length)} of {rows.length}</span>
          <div className="pay-pgbtns">
            <button className="mini" aria-label="First page" disabled={cur === 1} onClick={() => setPg(1)}>&laquo;</button>
            <button className="mini" aria-label="Previous page" disabled={cur === 1} onClick={() => setPg(cur - 1)}>&lsaquo;</button>
            <button className="mini" aria-label="Next page" disabled={cur === pages} onClick={() => setPg(cur + 1)}>&rsaquo;</button>
            <button className="mini" aria-label="Last page" disabled={cur === pages} onClick={() => setPg(pages)}>&raquo;</button>
          </div>
        </div>
      )}
    </>
  );
}
function Tbl({ head, rows, foot, empty = 'Nothing to show yet.', fit, sheet, noPage, redCols, colKey, colState }: { head: string[]; rows: ReactNode[][]; foot?: ReactNode[]; empty?: string; fit?: boolean; sheet?: boolean; noPage?: boolean; redCols?: string[]; colKey?: string; colState?: TableColState }) {
  const tableId = `pay_${(colKey || head.join('_')).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  const requiredCols = head.includes('Employee') ? ['Employee'] : head.slice(0, 1);
  const excludedCols = head.includes('Action') ? ['Action'] : [];
  const internalColState = useTableColumns(tableId, head, {
    required: requiredCols,
    excluded: excludedCols,
  });
  const activeColState = colState ?? internalColState;

  if (!rows.length) return <p className="pay-empty">{empty}</p>;

  return (
    <>
      {!colState && !noPage && head.length > 2 && (
        <div className="pay-col-bar no-print">
          {activeColState.control}
        </div>
      )}
      <TblView head={head} rows={rows} foot={foot} empty={empty} fit={fit} sheet={sheet} noPage={noPage} redCols={redCols} colState={activeColState} />
    </>
  );
}
const Locked = ({ p, go }: { p: Period; go: (t: string) => void }) => (
  <div className="pay-lock"><Icon n="lock" size={16} /><span>This period ({plabel(p)}) is finalized and locked. Reopen it to make changes.</span><button className="mini" onClick={() => go('periods')}>Go to Payroll Period</button></div>
);
const Preview = ({ items }: { items: [string, string][] }) => (
  <dl className="pay-preview">{items.map(([a, b], i) => <div key={a} className={i === items.length - 1 ? 'last' : ''}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
);

/* ---------- side drawer and confirm dialog ---------- */
function useEscape(fn: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') fn(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [fn]);
}
function Drawer({ title, sub, onClose, children, foot }: { title: string; sub?: string; onClose: () => void; children: ReactNode; foot: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="pay-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="pay-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className="iconbtn" onClick={onClose} aria-label="Close"><Icon n="x" size={16} /></button></header>
        <div className="body">{children}</div>
        <footer>{foot}</footer>
      </aside>
    </div>
  );
}
function Dialog({ o, onYes, onNo }: { o: AskOpts; onYes: () => void; onNo: () => void }) {
  useEscape(onNo);
  return (
    <div className="pay-overlay center" onMouseDown={e => { if (e.target === e.currentTarget) onNo(); }}>
      <div className="pay-dialog" role="alertdialog" aria-modal="true" aria-label={o.title}>
        <i className={`tile${o.danger ? ' bad' : ''}`}><Icon n={o.danger ? 'alert' : o.info ? 'info' : 'checkc'} size={22} /></i>
        <h3>{o.title}</h3>
        <p>{o.text}</p>
        <div className="pay-inline end">
          {!o.info && <button className="mini" autoFocus={!!o.danger} onClick={onNo}>Cancel</button>}
          <button className={`primary${o.danger ? ' danger' : ''}`} autoFocus={!o.danger} onClick={onYes}>{o.yes ?? 'OK'}</button>
        </div>
      </div>
    </div>
  );
}

function BreakdownCard({
  breakdownTab,
  setBreakdownTab,
  branchRows,
  modelRows,
}: {
  breakdownTab: 'branch' | 'model';
  setBreakdownTab: (tab: 'branch' | 'model') => void;
  branchRows: ReactNode[][];
  modelRows: ReactNode[][];
}) {
  const isBranch = breakdownTab === 'branch';
  const head = isBranch
    ? ['Branch', 'Staff', 'Gross', 'Net', 'Paid', 'Outstanding']
    : ['Pay model', 'Staff', 'Gross', 'Net', 'Paid', 'Outstanding'];
  const rows = isBranch ? branchRows : modelRows;
  const empty = isBranch ? 'No branches yet.' : 'No employees match the filters.';
  const branchCols = useTableColumns('pay_branch_staff_gross_net_paid_outstanding', ['Branch', 'Staff', 'Gross', 'Net', 'Paid', 'Outstanding'], {
    required: ['Branch'],
  });
  const modelCols = useTableColumns('pay_pay_model_staff_gross_net_paid_outstanding', ['Pay model', 'Staff', 'Gross', 'Net', 'Paid', 'Outstanding'], {
    required: ['Pay model'],
  });
  const colState = isBranch ? branchCols : modelCols;

  return (
    <Card
      className="pay-breakdown-card"
      title={isBranch ? 'By branch' : 'By pay model'}
      right={
        <div className="pay-breakdown-controls">
          <div className="pay-breakdown-tabs" role="tablist" aria-label="Payroll breakdown view">
            <button
              type="button"
              role="tab"
              aria-selected={isBranch}
              className={isBranch ? 'is-active' : undefined}
              onClick={() => setBreakdownTab('branch')}
            >
              By branch
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isBranch}
              className={!isBranch ? 'is-active' : undefined}
              onClick={() => setBreakdownTab('model')}
            >
              By pay model
            </button>
          </div>
          {colState.control}
        </div>
      }
    >
      <TblView
        key={breakdownTab}
        head={head}
        rows={rows}
        empty={empty}
        fit
        resizable
        resizeKey={isBranch ? 'washdoor_pay_col_widths_dashboard_branch' : 'washdoor_pay_col_widths_dashboard_model'}
        className="pay-breakdown-scroll"
        colState={colState}
      />
    </Card>
  );
}

/* ---------- 1. dashboard ---------- */
function PDashboard({ state, db, rows, p, all, go }: V) {
  const isUnfiltered = rows.length === all.length;
  const rawDash = isUnfiltered ? state.dashboard : null;
  const dashMatchesRows = rawDash
    ? Math.abs(r2(rawDash.grossPay) - sumOf(all, r => r.gross)) <= 0.05 &&
      Math.abs(r2(rawDash.netPayable) - sumOf(all, r => r.net)) <= 0.05
    : false;
  const dash = dashMatchesRows ? rawDash : null;
  const empCount = dash ? dash.employeeCount : rows.length;
  const grossPay = dash ? r2(dash.grossPay) : sumOf(rows, r => r.gross);
  const totalDed = dash ? r2(dash.deductions) : sumOf(rows, r => r.deductions);
  const net = dash ? r2(dash.netPayable) : sumOf(rows, r => r.net);
  const paid = dash ? r2(dash.paid) : sumOf(rows, r => r.paid);
  const out = dash ? r2(dash.outstanding) : sumOf(rows, r => r.outstanding);
  const pct = net > 0 ? Math.round((paid / net) * 100) : 0;

  const group = (keys: string[], pick: (r: Row) => string) => keys.map(g => {
    const l = rows.filter(r => pick(r) === g);
    return [g, l.length, money(sumOf(l, r => r.gross)), money(sumOf(l, r => r.net)), money(sumOf(l, r => r.paid)), money(sumOf(l, r => r.outstanding))];
  });
  const fin = p.status === 'Finalized';
  const withWork = all.filter(r => db.work[k(p.id, r.empId)]).length;
  const fully = all.filter(r => r.net > 0 && r.outstanding === 0).length;
  const outAll = sumOf(all, r => r.outstanding);
  const steps: { t: string; d: string; done: boolean; tab: string; cta: string }[] = [
    { t: 'Enter work and attendance', d: all.length ? `${withWork} of ${all.length} employees have work data.` : 'Add employees in Staff Management first.', done: all.length > 0 && withWork === all.length, tab: all.length ? 'work' : 'employees', cta: all.length ? 'Open' : 'View' },
    { t: 'Check earnings and deductions', d: 'Review overtime, bonus, advances and net salary.', done: fin, tab: 'structure', cta: 'Review' },
    { t: 'Finalize the payroll', d: fin ? `Locked on ${p.finalizedAt ?? ''}.` : 'Lock the figures before paying salaries.', done: fin, tab: 'periods', cta: 'Finalize' },
    { t: 'Pay salaries', d: fin ? `${fully} of ${all.length} employees fully paid.` : 'Available after the payroll is finalized.', done: fin && all.length > 0 && outAll === 0, tab: 'payments', cta: 'Pay' },
  ];
  const [breakdownTab, setBreakdownTab] = useState<'branch' | 'model'>('branch');
  const cur = steps.findIndex(s => !s.done);
  return (
    <>
      <div className="pay-stats">
        <Stat label="Employees" value={empCount} icon="users" onClick={() => go('employees')} note={`${db.branches.length} branches, ${new Set(rows.map(r => r.model)).size} pay models`} />
        <Stat label="Gross salary" value={money(grossPay)} icon="up" tone="info" onClick={() => go('structure')} note={`Deductions ${money(totalDed)}`} />
        <Stat label="Net payable" value={money(net)} icon="wallet" onClick={() => go('structure')} note={`Period ${plabel(p)}`} />
        <Stat label="Paid salary" value={money(paid)} icon="checkc" tone="ok" onClick={() => go('payments')} note={`${pct}% of net payable`} />
        <Stat label="Outstanding salary" value={money(out)} icon="hourglass" tone={out > 0 ? 'bad' : 'ok'} onClick={() => go('payments')} note={out > 0 ? 'Still to be paid' : 'Nothing pending'} />
      </div>
      <div className="pay-grid2">
        <Card title="What to do next" right={<span className="pay-count">{steps.filter(s => s.done).length} of {steps.length} done</span>}>
          <ol className="pay-steps">
            {steps.map((s, i) => (
              <li key={s.t} className={s.done ? 'done' : i === cur ? 'now' : ''}>
                <i>{s.done ? <Icon n="check" size={14} /> : i + 1}</i>
                <div><b>{s.t}</b><span>{s.d}</span></div>
                {!s.done && <button className={i === cur ? 'primary' : 'mini'} onClick={() => go(s.tab)}>{s.cta}</button>}
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Payment progress">
          <div className="pay-prog"><div><b>{money(paid)} paid</b><span>of {money(net)}</span></div><div className="track"><i style={{ width: `${pct}%` }} /></div></div>
          <p className="pay-note">{fin ? (out > 0 ? `${money(out)} is still to be paid for this period.` : 'All salaries for this period are paid.') : 'Finalize the payroll to start recording payments.'}</p>
        </Card>
      </div>
      <BreakdownCard
        breakdownTab={breakdownTab}
        setBreakdownTab={setBreakdownTab}
        branchRows={group(db.branches, r => r.branch)}
        modelRows={group(MODELS.filter(m => rows.some(r => r.model === m)), r => r.model).map(r => [MODEL_NAME[r[0] as Model], ...r.slice(1)])}
      />
    </>
  );
}

/* ---------- 2. payroll period ---------- */
const PERIOD_HEAD = ['Start date', 'End date', 'Days', 'Status', 'Finalized on', 'Action'];

function PPeriods({ state, db, runApi, reload, notify, p, all, ask }: V) {
  const periodCols = useTableColumns('pay_start_date_end_date_days_status_finalized_on_action', PERIOD_HEAD, {
    required: ['Start date'],
    excluded: ['Action'],
  });
  const today = todayStr();
  const [cs, ce] = monthRange(today);
  const [ns, setNs] = useState(cs);
  const [ne, setNe] = useState(ce);
  const [err, setErr] = useState('');
  const create = async () => {
    if (!ns || !ne || ns > ne) return setErr('The start date must be on or before the end date.');
    const clash = db.periods.find(x => ns <= x.end && ne >= x.start);
    if (clash) return setErr(`These dates overlap the existing period ${plabel(clash)}.`);
    setErr('');
    try {
      const created = await createPeriod({ startDate: ns, endDate: ne });
      await reload(created.id);
      notify(`Payroll period created: ${ns} to ${ne}`);
    } catch (e) {
      setErr(extractPayrollError(e, 'Failed to create payroll period.'));
    }
  };
  const missing = state.missingWorkEmployeeIds.length || all.filter(r => !db.work[k(p.id, r.empId)]).length;
  const finalize = () => ask({
    title: 'Finalize this payroll?',
    text: `${plabel(p)}: ${all.length} employees, gross ${money(sumOf(all, r => r.gross))}, net payable ${money(sumOf(all, r => r.net))}. The figures will be locked and you can then record payments.`,
    yes: 'Finalize payroll',
  }, () => {
    void runApi(
      () => finalizePeriod(p.id).then(() => undefined),
      `Payroll finalized: ${plabel(p)}`,
      p.id,
    );
  });
  const reopen = (x: Period) => ask({
    title: 'Reopen this period?',
    text: `${plabel(x)} will be unlocked so you can edit work data, earnings and deductions again.`,
    yes: 'Reopen',
  }, () => {
    void reopenPeriod(x.id, 'Reopened from Payroll UI')
      .then(async () => {
        await reload(x.id);
        notify(`Payroll reopened: ${plabel(x)}`);
      })
      .catch(e => {
        const msg = extractPayrollError(e, 'Cannot reopen this finalized period.');
        setErr(msg);
        notify(msg);
      });
  });
  const removePeriod = (x: Period) => ask({
    title: 'Delete open payroll period?',
    text: `Delete open period ${plabel(x)}? This cannot be undone.`,
    yes: 'Delete period',
    danger: true,
  }, () => {
    void runApi(
      () => deletePeriod(x.id),
      `Deleted period: ${plabel(x)}`,
      x.id === p.id ? undefined : p.id,
    );
  });
  const hasPeriods = db.periods.length > 0 && Boolean(p.id);
  return (
    <>
      <Card title="Payroll periods" right={db.periods.length > 0 ? periodCols.control : undefined}>
        <Tbl head={PERIOD_HEAD}
          colState={periodCols}
          empty="No payroll periods yet. Create one below."
          rows={[...db.periods].sort((a, b) => b.start.localeCompare(a.start)).map(x => [x.start, x.end, dayCount(x.start, x.end), <Badge t={x.status} />, x.finalizedAt ?? '-',
            <span className="pay-btns">
              {x.id === p.id ? <Badge t="Selected" /> : <button className="mini" onClick={() => { void reload(x.id); }}>Select</button>}
              {x.status === 'Finalized'
                ? <button className="mini" onClick={() => reopen(x)}>Reopen</button>
                : <button className="mini" onClick={() => removePeriod(x)}>Delete</button>}
            </span>])} />
      </Card>
      <div className="pay-grid2">
        <Card title="Finalize payroll">
          {hasPeriods ? (
            <>
              <p className="pay-note">Selected period: <b>{plabel(p)}</b> <Badge t={p.status} /></p>
              <div className="pay-sum">
                <span>Employees <b>{all.length}</b></span><span>Gross <b>{money(sumOf(all, r => r.gross))}</b></span>
                <span>Deductions <b>{money(sumOf(all, r => r.deductions))}</b></span><span>Net payable <b>{money(sumOf(all, r => r.net))}</b></span>
              </div>
              {p.status === 'Open' && missing > 0 && <div className="pay-lock tight"><Icon n="alert" size={16} /><span>{missing} employee{missing > 1 ? 's have' : ' has'} no work data yet and will get zero base pay.</span></div>}
              <p className="pay-note">Finalizing saves the figures as they are today and locks work, earnings and deductions. Payments can then be recorded.</p>
              <button className="primary with-ic" disabled={p.status === 'Finalized' || all.length === 0} onClick={finalize}><Icon n="lock" size={16} />{p.status === 'Finalized' ? 'Already finalized' : 'Finalize payroll'}</button>
            </>
          ) : (
            <p className="pay-empty">Create a payroll period first to finalize salary runs.</p>
          )}
        </Card>
        <Card title="Create a new period">
          <div className="pay-form">
            <Fld label="Start date"><input type="date" value={ns} onChange={e => setNs(e.target.value)} /></Fld>
            <Fld label="End date"><input type="date" min={ns} value={ne} onChange={e => setNe(e.target.value)} /></Fld>
          </div>
          <div className="pay-inline">
            <button className="mini" onClick={() => { setNs(cs); setNe(ce); }}>This month</button>
            <button className="mini" onClick={() => { const [a, b] = monthRange(addDays(cs, -1)); setNs(a); setNe(b); }}>Last month</button>
            <button className="primary with-ic push" onClick={() => { void create(); }}><Icon n="plus" size={16} />Create period</button>
          </div>
          {err && <p className="pay-err" role="alert">{err}</p>}
        </Card>
      </div>
    </>
  );
}

/* ---------- 3. employees (view only — authoritative Staff Management directory) ---------- */
const EMP_DIR_HEAD = ['Employee', 'Department', 'Branch', 'Pay model', 'Base rate', 'Allowance', 'OT rate', 'Pay mode'];
function PEmployees({ emps }: V) {
  const empCols = useTableColumns('pay_employee_directory', EMP_DIR_HEAD, {
    required: ['Employee'],
  });
  const rows = emps.map(e => {
    const dept = e.department?.trim() || 'General';
    const branch = e.branch?.trim() || '-';
    const payMode = e.profile?.payMode || 'Bank Transfer';
    return [
      <Emp name={e.name} code={e.code} />,
      dept,
      branch,
      MODEL_NAME[e.model],
      `${money(e.rate)}${RATE_SUFFIX[e.model]}`,
      money(e.allowance),
      e.otRate > 0 ? `${money(e.otRate)}/hr` : '-',
      payMode,
    ];
  });
  return (
    <Card
      className="pay-breakdown-card pay-emp-card"
      title="Employee Directory (Staff Management)"
      right={
        <div className="pay-breakdown-controls">
          <span className="pay-count">{rows.length} shown</span>
          {empCols.control}
        </div>
      }
    >
      <p className="pay-note" style={{ marginBottom: 12 }}>
        Employee records, branch assignments, departments, compensation rates, and PF/ESI profiles are managed centrally in Staff Management.
      </p>
      <TblView
        fit
        resizable
        resizeKey="washdoor_pay_col_widths_employee_directory"
        className="pay-breakdown-scroll pay-emp-scroll"
        head={EMP_DIR_HEAD}
        rows={rows}
        empty="No employees found in Staff Management."
        colState={empCols}
      />
    </Card>
  );
}

/* ---------- 4. salary structure ---------- */
/* ---------- 4. salary structure ---------- */
/* ---------- 4. salary structure ---------- */
/* ---------- 4. salary structure ---------- */
/* ---------- 4. salary structure ---------- */
const RATE_SUFFIX: Record<Model, string> = {
  monthly: '/month',
  weekly: '/week',
  daily: '/day',
  hourly: '/hr',
  garment: '/garment',
  delivery: '/delivery',
  contract: '/contract',
};

function SheetCellInput({ val, disabled, suffix, onSave }: { val: number; disabled?: boolean; suffix?: string; onSave: (n: number) => void }) {
  const [txt, setTxt] = useState(() => String(val ?? 0));
  const skipCommitRef = useRef(false);
  useEffect(() => {
    setTxt(String(val ?? 0));
    skipCommitRef.current = false;
  }, [val]);
  const digits = Math.max(2, String(txt || '0').replace(/[^0-9.]/g, '').length);

  const commit = () => {
    if (skipCommitRef.current) {
      skipCommitRef.current = false;
      setTxt(String(val ?? 0));
      return;
    }
    const parsed = Number(txt);
    const next = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    setTxt(String(next));
    if (next !== val) onSave(next);
  };

  const input = (
    <input
      type="text"
      inputMode="decimal"
      className="pay-sheet-in"
      disabled={disabled}
      value={txt}
      style={{ minWidth: suffix ? `calc(${digits}ch + 8px)` : `max(44px, calc(${digits}ch + 14px))` }}
      onFocus={e => {
        skipCommitRef.current = false;
        e.currentTarget.select();
      }}
      onChange={e => {
        skipCommitRef.current = false;
        setTxt(sanitizePayrollNumericInput(e.target.value));
      }}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
          return;
        }
        if (e.key === 'Escape') {
          skipCommitRef.current = true;
          setTxt(String(val ?? 0));
          e.currentTarget.blur();
          return;
        }
        guardDecimalKeyDown(e, txt);
      }}
    />
  );

  if (!suffix) return input;
  return (
    <span className={`pay-ratebox${disabled ? ' is-disabled' : ''}`}>
      {input}
      <small>{suffix}</small>
    </span>
  );
}

const SALARY_CALC_HEAD = ['Employee', 'Rate', 'Divisor', 'Present', 'Absent', 'Paid abs.', 'Hrs / Units', 'Base', 'OT hrs', 'OT rate', 'Bonus', 'Allowance', 'Gross', 'PF/ESI', 'Advance', 'Deduction', 'Net'];

const autoImportedPeriods = new Set<string>();

async function clearNonMonthlyPaidWork(
  periodId: string,
  records: WorkRecordResponse[],
  employees: Employee[],
): Promise<void> {
  const modelById = new Map(employees.map(e => [e.id, e.model]));
  const targets = records.filter(w => {
    const m = modelById.get(w.employeeId);
    return m && m !== 'monthly' && Number(w.paidDays ?? 0) > 0;
  });
  await Promise.all(
    targets.map(w =>
      upsertWorkRecord(periodId, w.employeeId, {
        presentDays: Number(w.presentDays ?? 0),
        absentDays: Number(w.absentDays ?? 0),
        paidDays: 0,
        hours: Number(w.hours ?? 0),
        units: Number(w.units ?? 0),
        overrideReason: w.overrideReason ?? undefined,
      }),
    ),
  );
}

async function clearStaleBaseOverride(
  periodId: string,
  empId: string,
  adj: Adj | undefined,
): Promise<void> {
  if (adj?.baseOverride === null || adj?.baseOverride === undefined) return;
  const hasDistinctNetOverride =
    adj.netOverride !== null && adj.netOverride !== undefined && adj.netOverride !== adj.baseOverride;
  const hasOtherOverrides =
    (adj.statutoryOverride !== null && adj.statutoryOverride !== undefined) ||
    hasDistinctNetOverride;
  if (!hasOtherOverrides) {
    await deleteAdjustmentOverrides(periodId, empId);
    return;
  }
  await upsertAdjustmentOverrides(periodId, empId, {
    baseOverride: null,
    statutoryOverride: adj.statutoryOverride ?? null,
    netOverride: hasDistinctNetOverride ? adj.netOverride : null,
  });
}

function PStructure({ db, finance, notify, runApi, reload, p, rows, locked, go }: V) {
  const employeesRef = useRef(db.employees);
  employeesRef.current = db.employees;
  const attemptedPaidClearRef = useRef<Set<string>>(new Set());
  const attemptedBaseClearRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!p.id || locked || autoImportedPeriods.has(p.id)) return;
    autoImportedPeriods.add(p.id);
    void runApi(
      async () => {
        const imported = await importAttendanceWorkRecords(p.id);
        await clearNonMonthlyPaidWork(p.id, imported, employeesRef.current);
      },
      'Attendance imported',
      p.id,
    );
  }, [p.id, locked, runApi]);

  useEffect(() => {
    if (!p.id || locked) return;
    const targets = db.employees.filter(e => {
      if (e.model === 'monthly') return false;
      const key = k(p.id, e.id);
      if (attemptedPaidClearRef.current.has(key)) return false;
      return (db.work[key]?.paid ?? 0) > 0;
    });
    if (!targets.length) return;
    targets.forEach(e => attemptedPaidClearRef.current.add(k(p.id, e.id)));
    void Promise.all(
      targets.map(e => {
        const w = db.work[k(p.id, e.id)]!;
        return upsertWorkRecord(p.id, e.id, {
          presentDays: w.present,
          absentDays: w.absent,
          paidDays: 0,
          hours: w.hours,
          units: w.units,
          overrideReason: w.overrideReason,
        });
      }),
    )
      .then(() => reload(p.id))
      .catch(() => {
        /* fallback hydration already displays paid = 0 for non-monthly open records */
      });
  }, [p.id, locked, db.employees, db.work, reload]);

  useEffect(() => {
    if (!p.id || locked) return;
    const targets = db.employees.filter(e => {
      const key = k(p.id, e.id);
      if (attemptedBaseClearRef.current.has(key)) return false;
      const baseOv = db.adj[key]?.baseOverride;
      return baseOv !== null && baseOv !== undefined;
    });
    if (!targets.length) return;
    targets.forEach(e => attemptedBaseClearRef.current.add(k(p.id, e.id)));
    void Promise.all(
      targets.map(e => clearStaleBaseOverride(p.id, e.id, db.adj[k(p.id, e.id)])),
    )
      .then(() => reload(p.id))
      .catch(() => {
        /* user can retry via the Auto button if backend override cleanup fails */
      });
  }, [p.id, locked, db.employees, db.adj, reload]);

  const [subTab, setSubTab] = useState('sheet');
  const [deptFilter, setDeptFilter] = useState('');
  const calcCols = useTableColumns('pay_salary_calculation_v2', SALARY_CALC_HEAD, {
    required: ['Employee', 'Rate', 'Divisor'],
  });

  const setWork = (r: Row, f: keyof WorkVals, n: number) => {
    const kk = k(p.id, r.empId);
    const old = db.work[kk];
    const emp = db.employees.find(x => x.id === r.empId);
    const isMonthly = emp?.model === 'monthly';
    const isWeekly = emp?.model === 'weekly';
    const weekDiv = Math.max(1, emp?.profile?.weekWorkingDaysDivisor || db.rules.weekDays || 6);
    const expected = isWeekly ? weekDiv : Math.max(1, db.rules.monthDays || 26);
    const periodDays = dayCount(p.start, p.end);
    const vals: WorkVals = {
      ...(old ? { present: old.present, absent: old.absent, paid: old.paid, hours: old.hours, units: old.units } : ZW),
      [f]: Math.max(0, n),
    };
    if (!isMonthly) {
      vals.paid = 0;
    }
    if (emp && (isMonthly || (isWeekly && periodDays <= 7))) {
      if (f === 'absent') {
        vals.present = Math.max(0, r2(expected - vals.absent - vals.paid));
      } else if (f === 'present' || f === 'paid') {
        vals.absent = autoComputeAbsent(emp.model, vals.present, vals.paid, db.rules, vals.absent, emp.profile?.weekWorkingDaysDivisor);
      }
    }
    const curAdj = db.adj[kk];
    void runApi(
      async () => {
        await upsertWorkRecord(p.id, r.empId, {
          presentDays: vals.present,
          absentDays: vals.absent,
          paidDays: vals.paid,
          hours: vals.hours,
          units: vals.units,
          overrideReason: `Salary sheet: ${f} changed from ${r.work[f]} to ${n}`,
        });
        await clearStaleBaseOverride(p.id, r.empId, curAdj);
      },
      `Salary sheet: ${r.name} ${f} updated to ${n}`,
      p.id,
    );
  };

  const setAdj = (
    r: Row,
    f: 'otHours' | 'bonus' | 'allowance' | 'advance' | 'other' | 'baseOverride' | 'statutoryOverride' | 'netOverride',
    n: number | null,
  ) => {
    const kk = k(p.id, r.empId);
    const old = db.adj[kk] ?? ZA;
    const val = n === null || n === undefined ? null : Math.max(0, n);
    if (f === 'baseOverride' || f === 'statutoryOverride' || f === 'netOverride') {
      void runApi(
        () =>
          upsertAdjustmentOverrides(p.id, r.empId, {
            baseOverride: f === 'baseOverride' ? val : old.baseOverride ?? null,
            statutoryOverride: f === 'baseOverride' ? null : (f === 'statutoryOverride' ? val : old.statutoryOverride ?? null),
            netOverride: f === 'netOverride' ? val : null,
          }).then(() => undefined),
        `Salary sheet: ${r.name} ${f} updated`,
        p.id,
      );
      return;
    }
    void runApi(
      () =>
        upsertAdjustment(p.id, r.empId, {
          otHours: f === 'otHours' ? (val ?? 0) : old.otHours,
          bonus: f === 'bonus' ? (val ?? 0) : old.bonus,
          allowance: f === 'allowance' ? val : old.allowance,
          advance: f === 'advance' ? (val ?? 0) : old.advance,
          otherDeduction: f === 'other' ? (val ?? 0) : old.other,
        }).then(() => undefined),
      `Salary sheet: ${r.name} ${f} updated to ${val ?? 'auto'}`,
      p.id,
    );
  };

  const empDept = (e: Employee) => e.department?.trim() || 'General';

  const allDepts = Array.from(
    new Set(
      rows
        .map(r => {
          const emp = db.employees.find(x => x.id === r.empId);
          return emp ? empDept(emp) : '';
        })
        .filter(Boolean),
    ),
  );

  const visibleRows = rows.filter(r => {
    const emp = db.employees.find(x => x.id === r.empId);
    if (!emp) return false;
    if (!deptFilter) return true;
    return empDept(emp).toLowerCase() === deptFilter.toLowerCase();
  });

  const ro = (n: number, tip?: string) => <span className="pay-ro is-amt" title={tip ?? num(n)}>{num(n)}</span>;
  const ed = (cellKey: string, val: number, save: (n: number) => void, suffix?: string) => (
    <SheetCellInput key={cellKey} val={val} disabled={locked} suffix={suffix} onSave={save} />
  );
  const displayRow = (r: Row) => {
    const currentAdj = db.adj[k(p.id, r.empId)] ?? ZA;
    const advInfo = finance.getEmployeeAdvanceInfo(r.empId, r.code);
    const extraOther = finance.getEmployeeOtherDeductions(r.empId, r.code);
    const advanceVal = advInfo.activeIds.length > 0 ? Math.max(r.advance, advInfo.monthlyRecovery) : r.advance;
    const otherVal = r2(r.other + extraOther);
    const hasNetOverride = currentAdj.netOverride !== null && currentAdj.netOverride !== undefined;
    const computedNet = r2(Math.max(0, r.gross - r.statutory - advanceVal - otherVal));
    const netVal = hasNetOverride ? Math.max(0, r2(currentAdj.netOverride as number)) : computedNet;
    const emp = db.employees.find(x => x.id === r.empId);
    const divisorVal = emp?.model === 'weekly'
      ? Math.max(1, emp.profile?.weekWorkingDaysDivisor || db.rules.weekDays || 6)
      : Math.max(1, db.rules.monthDays || 26);
    const absentDed = emp?.model === 'monthly' || emp?.model === 'weekly'
      ? r2((emp.rate / divisorVal) * Math.max(0, r.work.absent))
      : emp?.model === 'daily'
        ? r2(emp.rate * Math.max(0, r.work.absent))
        : 0;
    const statAuto = finance.getStatutoryForGross(r.gross);
    const splitZeroWithTotal = r.statutory > 0 && !(r.pfDeduction ?? 0) && !(r.esiDeduction ?? 0);
    const pfTipVal = splitZeroWithTotal ? statAuto.pfEmp : (r.pfDeduction ?? 0);
    const esiTipVal = splitZeroWithTotal ? statAuto.esiEmp : (r.esiDeduction ?? 0);
    return {
      advanceVal,
      extraOther,
      otherVal,
      netVal,
      divisorVal,
      absentDed,
      pfTipVal,
      esiTipVal,
      advTip: advInfo.activeIds.length > 0 ? `Auto-fetched from ${advInfo.activeIds.join(', ')} (Bal: ${money(advInfo.totalBalance)})` : '',
      advAuto: advInfo.activeIds.length > 0 && advInfo.monthlyRecovery > 0,
      otherAuto: extraOther > 0,
    };
  };

  const tot = (pick: (r: Row) => number) => ro(sumOf(visibleRows, pick), money(sumOf(visibleRows, pick)));
  const totCount = (pick: (r: Row) => number) => ro(sumOf(visibleRows, pick), num(sumOf(visibleRows, pick)));
  const totDisp = (pick: (d: ReturnType<typeof displayRow>) => number) => {
    const s = r2(visibleRows.reduce((acc, r) => acc + pick(displayRow(r)), 0));
    return ro(s, money(s));
  };

  return (
    <>
      <SalarySubTabsBar active={subTab} onChange={setSubTab} />
      {subTab === 'advances' && (
        <EmployeeAdvancesPanel store={finance} employees={db.employees} notify={notify} />
      )}
      {subTab === 'repayments' && (
        <AdvanceRepaymentsPanel store={finance} notify={notify} />
      )}
      {subTab === 'pfesi' && (
        <PfEsiPanel store={finance} rows={rows} periodLabel={plabel(p)} notify={notify} />
      )}
      {subTab === 'deductions' && (
        <DeductionLedgerPanel store={finance} employees={db.employees} rows={rows} periodLabel={plabel(p)} notify={notify} />
      )}
      {subTab === 'advlogs' && (
        <FinanceAuditLogsPanel store={finance} notify={notify} />
      )}
      {subTab === 'sheet' && (
      <>
      {locked && <Locked p={p} go={go} />}
      <section className="pay-card pay-calc-card">
        <header className="pay-calc-head">
          <div className="pay-calc-title">
            <i className="pay-calc-icon" aria-hidden="true"><Icon n="layers" size={19} /></i>
            <div>
              <h3>Salary Calculation</h3>
              <p className="pay-calc-sub">
                Edit attendance or adjustments and press Enter/Tab to recalculate salary automatically. Finalized periods are locked.
              </p>
            </div>
          </div>
          <div className="pay-calc-controls">
            <label className="pay-calc-dept">
              <Icon n="layers" size={14} />
              <select
                aria-label="Filter by department"
                value={deptFilter}
                onChange={e => setDeptFilter(e.target.value)}
              >
                <option value="">All Departments</option>
                {allDepts.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
            {calcCols.control}
          </div>
        </header>
        <Tbl
          sheet
          colKey="salary_calculation"
          colState={calcCols}
          redCols={['Absent', 'PF/ESI', 'Deduction']}
          head={SALARY_CALC_HEAD}
          empty="No employees match the selected department or filters."
          rows={visibleRows.flatMap(r => {
            const e = db.employees.find(x => x.id === r.empId);
            if (!e) return [];
            const deptName = empDept(e);
            const currentAdj = db.adj[k(p.id, r.empId)] ?? ZA;
            const d = displayRow(r);
            const statTip = `PF ${money(d.pfTipVal)} + ESI ${money(d.esiTipVal)}`;
            const absentTip = r.model === 'monthly' || r.model === 'weekly'
              ? (d.absentDed > 0 ? `Absent deduction: ${money(d.absentDed)} (divisor ÷ ${d.divisorVal})` : `Divisor: ÷ ${d.divisorVal}`)
              : r.model === 'daily'
                ? (d.absentDed > 0 ? `Absent impact: ${money(d.absentDed)} (${money(r.rate)}/day × ${r.work.absent})` : `Daily rate: ${money(r.rate)}/day`)
                : `Model: ${MODEL_NAME[r.model]}`;
            const baseStepTip = formatBaseCalculationStep(r, db.rules, e, currentAdj.baseOverride);
            const grossStepTip = `Gross = Base (${money(r.base)}) + OT (${money(r.ot)}) + Bonus (${money(r.bonus)}) + Allowance (${money(r.allowance)}) = ${money(r.gross)}`;
            const netStepTip = currentAdj.netOverride !== null && currentAdj.netOverride !== undefined
              ? `Manual net override: ${money(d.netVal)} (Gross ${money(r.gross)} − PF/ESI ${money(r.statutory)} − Advance ${money(d.advanceVal)} − Deduction ${money(d.otherVal)} = ${money(r2(Math.max(0, r.gross - r.statutory - d.advanceVal - d.otherVal)))})`
              : `Net = Gross (${money(r.gross)}) − PF/ESI (${money(r.statutory)}) − Advance (${money(d.advanceVal)}) − Deduction (${money(d.otherVal)}) = ${money(d.netVal)}`;
            const otTip = r.ot > 0 ? `OT Amount: ${money(r.ot)}` : 'No OT amount';
            const hrsPerDay = Math.max(1, db.rules.hoursPerDay || 8);
            const wkDiv = Math.max(1, e.profile?.weekWorkingDaysDivisor || db.rules.weekDays || 6);
            const moDiv = Math.max(1, db.rules.monthDays || 26);
            const autoHourlyBase = r.model === 'hourly'
              ? r.rate
              : r.model === 'daily'
                ? r.rate / hrsPerDay
                : r.model === 'weekly'
                  ? r.rate / (wkDiv * hrsPerDay)
                  : r.rate / (moDiv * hrsPerDay);
            const otMult = e.profile?.otMultiplier ?? db.rules.otMultiplier ?? 1.5;
            const otRateTip = e.otRate > 0
              ? 'Managed in Staff Management'
              : `Auto OT rate: ${money(r2(autoHourlyBase * otMult))}/hr (${money(r2(autoHourlyBase))}/hr × ${otMult}x)`;

            return [[
              <div className="pay-emp2">
                <b>{r.name}</b>
                <small>{MODEL_NAME[r.model]}</small>
                <small>Dept: {deptName}</small>
              </div>,
              <span
                className="pay-ro is-rate"
                title="Managed in Staff Management"
              >
                {`${money(r.rate)}${RATE_SUFFIX[r.model]}`}
              </span>,
              <span
                className="pay-ro is-divisor"
                title={r.model === 'monthly' ? `Monthly divisor (÷ ${d.divisorVal} days)` : r.model === 'weekly' ? `Weekly divisor (÷ ${d.divisorVal} days)` : 'Per unit / fixed'}
              >
                <span>{r.model === 'monthly' || r.model === 'weekly' ? `÷ ${d.divisorVal}` : r.model === 'daily' ? '1 day' : r.model === 'hourly' ? '1 hr' : r.model === 'contract' ? 'Fixed' : '1 unit'}</span>
                {(r.model === 'monthly' || r.model === 'weekly') && r.rate > 0 && (
                  <small>{money(r2(r.rate / d.divisorVal))}/d</small>
                )}
              </span>,
              ed(`${p.id}-${r.empId}-present-${r.work.present}`, r.work.present, n => setWork(r, 'present', n)),
              <span title={absentTip}>{ed(`${p.id}-${r.empId}-absent-${r.work.absent}`, r.work.absent, n => setWork(r, 'absent', n))}</span>,
              r.model === 'monthly'
                ? ed(`${p.id}-${r.empId}-paid-${r.work.paid}`, r.work.paid, n => setWork(r, 'paid', n))
                : '-',
              r.model === 'hourly'
                ? ed(`${p.id}-${r.empId}-hours-${r.work.hours}`, r.work.hours, n => setWork(r, 'hours', n), 'hr')
                : r.model === 'delivery' || r.model === 'garment'
                  ? ed(
                      `${p.id}-${r.empId}-units-${r.work.units}`,
                      r.work.units,
                      n => setWork(r, 'units', n),
                      r.model === 'delivery' ? 'del' : 'pcs'
                    )
                  : '-',
              <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                <span
                  className="pay-ro is-amt"
                  title={baseStepTip}
                >
                  {num(r.base)}
                </span>
                {!locked && currentAdj.baseOverride !== null && currentAdj.baseOverride !== undefined && (
                  <button
                    type="button"
                    className="mini"
                    title="Manual base override is active — click to recalculate from divisor formula"
                    onClick={() => {
                      void runApi(
                        () => clearStaleBaseOverride(p.id, r.empId, currentAdj),
                        `Reset base override for ${r.name}`,
                        p.id,
                      );
                    }}
                  >
                    Auto
                  </button>
                )}
                {locked && currentAdj.baseOverride !== null && currentAdj.baseOverride !== undefined && (
                  <small style={{ fontSize: 10, color: '#d97706', fontWeight: 700 }}>Override</small>
                )}
              </div>,
              <span title={otTip}>{ed(`${p.id}-${r.empId}-otHours-${r.otHours}`, r.otHours, n => setAdj(r, 'otHours', n))}</span>,
              <span className="pay-ro is-amt" title={otRateTip}>{e.otRate > 0 ? `${money(e.otRate)}/hr` : '-'}</span>,
              ed(`${p.id}-${r.empId}-bonus-${r.bonus}`, r.bonus, n => setAdj(r, 'bonus', n)),
              ed(`${p.id}-${r.empId}-allowance-${r.allowance}`, r.allowance, n => setAdj(r, 'allowance', n)),
              <span
                className="pay-ro is-amt"
                title={grossStepTip}
              >
                {num(r.gross)}
              </span>,
              <span title={statTip}>{ed(`${p.id}-${r.empId}-stat-${r.statutory}`, r.statutory, n => setAdj(r, 'statutoryOverride', n))}</span>,
              <span title={d.advTip || undefined}>
                {ed(`${p.id}-${r.empId}-advance-${d.advanceVal}`, d.advanceVal, n => setAdj(r, 'advance', n))}
                {d.advAuto && <small style={{ display: 'block', fontSize: 10, color: '#2167e8', fontWeight: 700, textAlign: 'right' }}>Auto</small>}
              </span>,
              <span title={d.otherAuto ? 'Includes Deduction Ledger entry' : undefined}>
                {ed(`${p.id}-${r.empId}-other-${d.otherVal}`, d.otherVal, n => {
                  const nextManual = Math.max(0, r2(n - d.extraOther));
                  if (d.extraOther > 0 && n < d.extraOther) {
                    notify(`Includes ${money(d.extraOther)} auto-fetched from Deduction Ledger; manage ledger entries there.`);
                  }
                  if (nextManual !== r.other) setAdj(r, 'other', nextManual);
                })}
                {d.otherAuto && <small style={{ display: 'block', fontSize: 10, color: '#c9434d', fontWeight: 700, textAlign: 'right' }}>Auto</small>}
              </span>,
              <div className="pay-inline">
                <span title={netStepTip}>
                  {ed(`${p.id}-${r.empId}-net-${d.netVal}`, d.netVal, n => {
                    if ((currentAdj.netOverride !== null && currentAdj.netOverride !== undefined) || n !== r2(r.gross - r.statutory - d.advanceVal - d.otherVal)) {
                      setAdj(r, 'netOverride', n);
                    }
                  })}
                </span>
                {!locked && (currentAdj.baseOverride !== null && currentAdj.baseOverride !== undefined || currentAdj.statutoryOverride !== null && currentAdj.statutoryOverride !== undefined || currentAdj.netOverride !== null && currentAdj.netOverride !== undefined) && (
                  <button
                    type="button"
                    className="mini"
                    title="Clear manual overrides"
                    onClick={() => {
                      void runApi(
                        () => deleteAdjustmentOverrides(p.id, r.empId).then(() => undefined),
                        `Cleared salary overrides for ${r.name}`,
                        p.id,
                      );
                    }}
                  >
                    Auto
                  </button>
                )}
              </div>,
            ]];
          })}
          foot={visibleRows.length ? ['Total', '', '', totCount(r => r.work.present), totCount(r => r.work.absent), totCount(r => (r.model === 'monthly' ? r.work.paid : 0)), '', tot(r => r.base), totCount(r => r.otHours), ro(sumOf(visibleRows, r => r.ot), `Total OT Amount: ${money(sumOf(visibleRows, r => r.ot))}`), tot(r => r.bonus), tot(r => r.allowance), tot(r => r.gross), tot(r => r.statutory), totDisp(d => d.advanceVal), totDisp(d => d.otherVal), totDisp(d => d.netVal)] : undefined}
        />
      </section>
      </>
      )}
    </>
  );
}
const WORK_HEAD = ['Employee', 'Present', 'Absent', 'Paid absence', 'Hours', 'CRM units', 'Source', 'Action'];

function PWork({ db, runApi, p, rows, locked, ask, go }: V) {
  const workCols = useTableColumns('pay_employee_present_absent_paid_absence_hours_crm_units_source_action', WORK_HEAD, {
    required: ['Employee'],
    excluded: ['Action'],
  });
  const [sel, setSel] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [draftWork, setDraftWork] = useState<Record<string, string>>({});
  const row = rows.find(r => r.empId === sel);
  const stateOf = (empId: string) => {
    const w = db.work[k(p.id, empId)];
    if (!w) return 'No data';
    const emp = db.employees.find(x => x.id === empId);
    const relevantFields = emp?.model === 'monthly' ? WORK_FIELDS : WORK_FIELDS.filter(([f]) => f !== 'paid');
    return w.overrideReason || relevantFields.some(([f]) => w[f] !== w.src[f]) ? 'Overridden' : 'Synced';
  };
  const doImport = () => {
    ask(
      {
        title: 'Import from Attendance?',
        text: `Import approved Attendance records (present, absent, paid leave, hours, and OT) for ${plabel(p)} from the server?`,
        yes: 'Import',
      },
      () => {
        void runApi(
          async () => {
            const imported = await importAttendanceWorkRecords(p.id);
            await clearNonMonthlyPaidWork(p.id, imported, db.employees);
          },
          `Attendance imported for ${plabel(p)}`,
          p.id,
        );
      },
    );
  };
  const edit = (id: string) => {
    const target = rows.find(r => r.empId === id);
    setSel(id);
    setReason('');
    setErr('');
    if (target) {
      setDraftWork({
        present: String(target.work.present),
        absent: String(target.work.absent),
        paid: String(target.work.paid),
        hours: String(target.work.hours),
        units: String(target.work.units),
      });
    }
  };
  const parseCleanNum = (raw: string) => {
    const cleaned = raw.replace(/^0+(?=\d)/, '');
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const saveDraft = () => {
    if (!row) return;
    const old = db.work[k(p.id, row.empId)];
    const vals: WorkVals = {
      present: parseCleanNum(draftWork.present ?? '0'),
      absent: parseCleanNum(draftWork.absent ?? '0'),
      paid: row.model === 'monthly' ? parseCleanNum(draftWork.paid ?? '0') : 0,
      hours: parseCleanNum(draftWork.hours ?? '0'),
      units: parseCleanNum(draftWork.units ?? '0'),
    };
    const relevantFields = row.model === 'monthly' ? WORK_FIELDS : WORK_FIELDS.filter(([f]) => f !== 'paid');
    const diffs = relevantFields.filter(([f]) => (old ? old[f] : 0) !== vals[f]);
    if (!diffs.length) return setSel('');
    if (old && !reason.trim()) return setErr('Enter a reason for the change.');
    setErr('');
    const curAdj = db.adj[k(p.id, row.empId)];
    void runApi(
      async () => {
        await upsertWorkRecord(p.id, row.empId, {
          presentDays: vals.present,
          absentDays: vals.absent,
          paidDays: vals.paid,
          hours: vals.hours,
          units: vals.units,
          overrideReason: reason.trim() || 'Manual entry from Attendance & Work',
        });
        await clearStaleBaseOverride(p.id, row.empId, curAdj);
      },
      old ? `Work overridden for ${row.name}` : `Work data saved for ${row.name}`,
      p.id,
    ).then(ok => {
      if (ok) {
        setSel('');
        setReason('');
      }
    });
  };
  const maxDays = Math.max(31, dayCount(p.start, p.end));
  const dayOptions = Array.from({ length: maxDays + 1 }, (_, i) => i);
  return (
    <>
      {locked && <Locked p={p} go={go} />}
      <Card
        title={`Attendance and work for ${plabel(p)}`}
        right={
          <div className="pay-breakdown-controls">
            <button className="mini with-ic" disabled={locked || !p.id} onClick={doImport}><Icon n="download" size={15} />Import from Attendance</button>
            {rows.length > 0 && workCols.control}
          </div>
        }
      >
        <Tbl head={WORK_HEAD} colState={workCols} empty="No employees match the filters."
          rows={rows.map(r => {
            const st = stateOf(r.empId);
            return [
              <Emp name={r.name} code={r.code} />,
              r.work.present,
              r.work.absent,
              r.model === 'monthly' ? r.work.paid : '-',
              num(r.work.hours),
              num(r.work.units),
              <Badge t={st} />,
              <span className="pay-btns">
                <button className="mini with-ic" disabled={locked} onClick={() => edit(r.empId)}><Icon n="edit" size={14} />Edit</button>
                {!locked && st === 'Overridden' && (
                  <button
                    className="mini"
                    title="Reset work values back to imported Attendance source"
                    onClick={() => {
                      void runApi(
                        async () => {
                          const resetRec = await resetWorkRecord(p.id, r.empId);
                          await clearNonMonthlyPaidWork(p.id, [resetRec], db.employees);
                          await clearStaleBaseOverride(p.id, r.empId, db.adj[k(p.id, r.empId)]);
                        },
                        `Reset work data for ${r.name}`,
                        p.id,
                      );
                    }}
                  >
                    Reset
                  </button>
                )}
              </span>,
            ];
          })} />
      </Card>
      {row && !locked && (
        <Drawer
          key={sel}
          title={`Work data: ${row.name}`}
          sub={`${row.code} | ${plabel(p)}`}
          onClose={() => setSel('')}
          foot={<><button className="mini" onClick={() => setSel('')}>Cancel</button><button className="primary" onClick={saveDraft}>Save changes</button></>}
        >
          <div className="pay-stack">
            <div className="pay-fld">
              <span>Present days (type or quick-pick)</span>
              <div className="pay-inline">
                <input
                  type="text"
                  inputMode="decimal"
                  style={{ flex: 1 }}
                  value={draftWork.present ?? ''}
                  onKeyDown={e => guardDecimalKeyDown(e, draftWork.present ?? '')}
                  onChange={e => {
                    const cleaned = sanitizePayrollNumericInput(e.target.value);
                    setDraftWork(prev => ({ ...prev, present: cleaned }));
                  }}
                  placeholder="e.g. 26"
                />
                <select
                  aria-label="Quick-pick present days"
                  value={dayOptions.includes(Number(draftWork.present)) ? String(Number(draftWork.present)) : ''}
                  onChange={e => {
                    if (e.target.value !== '') setDraftWork(prev => ({ ...prev, present: e.target.value }));
                  }}
                >
                  <option value="">Quick pick...</option>
                  {dayOptions.map(d => (
                    <option key={d} value={String(d)}>{d} {d === 1 ? 'day' : 'days'}</option>
                  ))}
                </select>
              </div>
            </div>
            {WORK_FIELDS.filter(([f]) => f !== 'present' && (f !== 'paid' || row.model === 'monthly')).map(([f, lbl]) => (
              <Fld key={f} label={lbl}>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftWork[f] ?? ''}
                  onKeyDown={e => guardDecimalKeyDown(e, draftWork[f] ?? '')}
                  onChange={e => {
                    const cleaned = sanitizePayrollNumericInput(e.target.value);
                    setDraftWork(prev => ({ ...prev, [f]: cleaned }));
                  }}
                />
              </Fld>
            ))}
            {db.work[k(p.id, row.empId)] && (
              <Fld label="Reason for the change (required)">
                <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Why is this changed?" />
              </Fld>
            )}
            {(() => {
              const emp = db.employees.find(e => e.id === row.empId);
              const vals: WorkVals = {
                present: parseCleanNum(draftWork.present ?? '0'),
                absent: parseCleanNum(draftWork.absent ?? '0'),
                paid: parseCleanNum(draftWork.paid ?? '0'),
                hours: parseCleanNum(draftWork.hours ?? '0'),
                units: parseCleanNum(draftWork.units ?? '0'),
              };
              const base = emp ? calcRow({ ...db, work: { ...db.work, [k(p.id, row.empId)]: { ...vals, src: vals } } }, p, emp).base : 0;
              return <Preview items={[['Pay model', MODEL_NAME[row.model]], ['Estimated base salary', money(base)]]} />;
            })()}
            {err && <p className="pay-err" role="alert">{err}</p>}
          </div>
        </Drawer>
      )}
    </>
  );
}

/* ---------- 8. salary payments ---------- */
const PAY_BAL_HEAD = ['Employee', 'Net salary', 'Paid', 'Outstanding', 'Status', 'Action'];
const PAY_HIST_HEAD = ['Date', 'Employee', 'Amount', 'Method', 'Reference', 'Action'];

function PPayments({ state, db, runApi, notify, p, rows, all, locked, ask, go }: V) {
  const payBalCols = useTableColumns('pay_employee_net_salary_paid_outstanding_status_action', PAY_BAL_HEAD, {
    required: ['Employee'],
    excluded: ['Action'],
  });
  const payHistCols = useTableColumns('pay_date_employee_amount_method_reference_action', PAY_HIST_HEAD, {
    required: ['Employee'],
    excluded: ['Action'],
  });
  const [payId, setPayId] = useState('');
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState(METHODS[0] as string);
  const [date, setDate] = useState(todayStr());
  const [ref, setRef] = useState('');
  const [err, setErr] = useState('');
  const row = all.find(r => r.empId === payId);
  const openPay = (r: Row) => { setPayId(r.empId); setAmount(r.outstanding); setMethod(METHODS[0] as string); setDate(todayStr()); setRef(''); setErr(''); };
  const close = () => setPayId('');
  const pay = () => {
    if (!row) return;
    const payslipId = row.payslipId ?? state.payslipIdsByEmpId[row.empId];
    if (!payslipId) return setErr('Finalize payroll first so payslip is generated.');
    if (!(amount > 0)) return setErr('Enter an amount greater than zero.');
    if (amount > row.outstanding) return setErr(`The amount is more than the outstanding balance of ${money(row.outstanding)}.`);
    void runApi(
      () =>
        createSalaryPayment(payslipId, {
          amount: r2(amount),
          paymentDate: date,
          paymentMode: method,
          reference: ref.trim() || undefined,
        }).then(() => undefined),
      `Salary paid: ${row.name} ${money(amount)} by ${method}`,
      p.id,
    ).then(ok => {
      if (ok) close();
    });
  };
  const handleDownloadPdf = (r: Row) => {
    const payslipId = r.payslipId ?? state.payslipIdsByEmpId[r.empId];
    void (payslipId ? downloadPayslipPdfById(payslipId) : downloadPayslipPdfByEmployee(p.id, r.empId))
      .then(blob => {
        triggerBlobDownload(blob, `payslip-${r.code}-${p.start}.pdf`);
        notify(`Downloaded payslip PDF for ${r.name}`);
      })
      .catch(e => {
        notify(extractPayrollError(e, 'Failed to download payslip PDF.'));
      });
  };
  const ids = new Set(rows.map(r => r.empId));
  const empOf = (id: string) => { const e = db.employees.find(x => x.id === id); return <Emp name={all.find(r => r.empId === id)?.name ?? e?.name ?? '-'} code={all.find(r => r.empId === id)?.code ?? e?.code ?? ''} />; };
  const net = sumOf(rows, r => r.net), paid = sumOf(rows, r => r.paid), out = sumOf(rows, r => r.outstanding);
  const periodPayments = db.payments.filter(x => x.periodId === p.id && ids.has(x.empId)).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      {!locked && <div className="pay-lock"><Icon n="lock" size={16} /><span>Finalize this period first. Payments are recorded against locked figures so balances stay correct.</span><button className="mini" onClick={() => go('periods')}>Go to Payroll Period</button></div>}
      <div className="pay-stats three">
        <Stat label="Net payable" value={money(net)} icon="wallet" note={`Period ${plabel(p)}`} />
        <Stat label="Paid so far" value={money(paid)} icon="checkc" tone="ok" note={net > 0 ? `${Math.round((paid / net) * 100)}% of net payable` : undefined} />
        <Stat label="Outstanding" value={money(out)} icon="hourglass" tone={out > 0 ? 'bad' : 'ok'} note={out > 0 ? 'Still to be paid' : 'Nothing pending'} />
      </div>
      <Card
        title="Salary balances & payslips"
        right={
          <div className="pay-breakdown-controls">
            <span className="pay-count">{rows.filter(r => r.outstanding > 0).length} to pay</span>
            {rows.length > 0 && payBalCols.control}
          </div>
        }
      >
        <Tbl head={PAY_BAL_HEAD} colState={payBalCols} empty="No employees match the filters."
          rows={rows.map(r => [<Emp name={r.name} code={r.code} />, money(r.net), money(r.paid), money(r.outstanding),
            <Badge t={r.net > 0 && r.outstanding === 0 ? 'Paid' : r.paid > 0 ? 'Partial' : 'Unpaid'} />,
            <span className="pay-btns">
              {r.outstanding > 0 && (
                <button className="primary small" disabled={!locked} title={locked ? '' : 'Finalize the period first'} onClick={() => openPay(r)}>Pay</button>
              )}
              <button className="mini with-ic" disabled={!locked} title={locked ? 'Download Payslip PDF' : 'Finalize the period to download PDF'} onClick={() => handleDownloadPdf(r)}>
                <Icon n="download" size={13} />PDF
              </button>
            </span>])} />
      </Card>
      <Card title="Payment history" right={periodPayments.length > 0 ? payHistCols.control : undefined}>
        <Tbl head={PAY_HIST_HEAD} colState={payHistCols} empty="No payments recorded for this period."
          rows={periodPayments.map(x => [
            x.date,
            empOf(x.empId),
            money(x.amount),
            x.method,
            x.ref || '-',
            <button
              className="mini"
              onClick={() =>
                ask(
                  {
                    title: 'Delete salary payment?',
                    text: `Remove payment of ${money(x.amount)} on ${x.date}?`,
                    yes: 'Delete',
                    danger: true,
                  },
                  () => {
                    void runApi(() => deleteSalaryPayment(x.id), 'Payment removed', p.id);
                  },
                )
              }
            >
              Remove
            </button>,
          ])} />
      </Card>
      {row && (
        <Drawer title={`Pay ${row.name}`} sub={`${row.code} | ${plabel(p)}`} onClose={close}
          foot={<><button className="mini" onClick={close}>Cancel</button><button className="primary" onClick={pay}>Record payment</button></>}>
          <div className="pay-stack" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') pay(); }}>
            <Preview items={[['Net salary', money(row.net)], ['Already paid', money(row.paid)], ['Outstanding', money(row.outstanding)]]} />
            <Fld label="Amount to pay"><NumIn value={amount} onChange={setAmount} /></Fld>
            <div className="pay-inline">
              <button className="mini" onClick={() => setAmount(row.outstanding)}>Full {money(row.outstanding)}</button>
              <button className="mini" onClick={() => setAmount(r2(row.outstanding / 2))}>Half</button>
            </div>
            <div className="pay-fld"><span>Payment method</span>
              <div className="pay-seg" role="group" aria-label="Payment method">{METHODS.map(m => <button key={m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)}>{m}</button>)}</div>
            </div>
            <Fld label="Payment date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Fld>
            <Fld label="Reference (optional)"><input value={ref} onChange={e => setRef(e.target.value)} placeholder="Txn ID, cheque no." /></Fld>
            <p className="pay-hint">Balance after this payment: <b>{money(Math.max(0, r2(row.outstanding - amount)))}</b></p>
            {err && <p className="pay-err" role="alert">{err}</p>}
          </div>
        </Drawer>
      )}
    </>
  );
}

/* ---------- 10. reports and export ---------- */
const REPORT_HEAD = ['ID', 'Employee', 'Branch', 'Pay model', 'Present days', 'Base salary', 'Overtime', 'Bonus', 'Allowances', 'Gross salary', 'Deductions', 'Net salary', 'Paid', 'Outstanding'];

function PReports({ db, notify, p, rows: activeRows, branch, setBranch, q, setQ }: V) {
  const reportCols = useTableColumns('pay_payroll_register', REPORT_HEAD, {
    required: ['ID', 'Employee'],
  });
  const [payModel, setPayModel] = useState<Model | ''>('');
  const [printing, setPrinting] = useState(false);
  const [registerRows, setRegisterRows] = useState<Row[] | null>(null);
  const monthKey = p?.start ? p.start.slice(0, 7) : '';

  useEffect(() => {
    if (!monthKey) {
      setRegisterRows(null);
      return;
    }
    let active = true;
    getMonthlyRegister(monthKey)
      .then(list => {
        if (active && Array.isArray(list) && list.length > 0) {
          setRegisterRows(list.map(mapMonthlyRegisterRow));
        } else if (active) {
          setRegisterRows(null);
        }
      })
      .catch(() => {
        if (active) setRegisterRows(null);
      });
    return () => {
      active = false;
    };
  }, [monthKey, p.status, activeRows.length]);

  const label = (ms: string) => dateOf(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const regTitle = p && p.start ? `Payroll Register - ${label(p.start)}` : 'Payroll Register';
  const filtered = !!(branch || q.trim() || payModel);
  const s = q.trim().toLowerCase();
  const singlePeriodInMonth = db.periods.filter(x => x.start.slice(0, 7) === monthKey).length === 1;
  const baseRows = (registerRows ?? activeRows).map(r => {
    const activeMatch = activeRows.find(a => a.empId === r.empId);
    if (!activeMatch) return r;
    const baseWork = {
      ...r.work,
      present: activeMatch.work.present,
      absent: activeMatch.work.absent,
      paid: activeMatch.work.paid,
    };
    if (singlePeriodInMonth && p.status !== 'Finalized') {
      return {
        ...r,
        work: baseWork,
        base: activeMatch.base,
        ot: activeMatch.ot,
        bonus: activeMatch.bonus,
        allowance: activeMatch.allowance,
        gross: activeMatch.gross,
        statutory: activeMatch.statutory,
        advance: activeMatch.advance,
        other: activeMatch.other,
        deductions: activeMatch.deductions,
        net: activeMatch.net,
        paid: activeMatch.paid,
        outstanding: activeMatch.outstanding,
      };
    }
    return {
      ...r,
      work: baseWork,
    };
  });
  const rows = baseRows
    .filter(r => (!branch || r.branch === branch) && (!s || `${r.name} ${r.code}`.toLowerCase().includes(s)))
    .filter(r => !payModel || r.model === payModel);
  const t = (f: (r: Row) => number) => sumOf(rows, f);
  const head = REPORT_HEAD;
  const exportRows = () =>
    rows.map(r => [r.code, r.name, r.branch, MODEL_NAME[r.model], r.work.present, r.base, r.ot, r.bonus, r.allowance, r.gross, r.deductions, r.net, r.paid, r.outstanding]);
  const handleCsvExport = () => {
    if (!monthKey) return;
    void exportMonthlyRegister(monthKey, 'csv')
      .then(blob => {
        triggerBlobDownload(blob, `payroll-register-${p.start}-to-${p.end}.csv`);
        notify('Payroll register CSV exported.');
      })
      .catch(e => {
        notify(extractPayrollError(e, 'Failed to export payroll register CSV.'));
      });
  };
  const doPrint = () => { setPrinting(true); setTimeout(() => { window.print(); setPrinting(false); }, 150); };
  return (
    <>
      <div className="pay-filters pay-reports-header">
        <label className="search">
          <Icon n="search" size={16} />
          <input size={1} placeholder="Search name or ID..." value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <select aria-label="Branch" value={branch} onChange={e => setBranch(e.target.value)}>
          <option value="">All branches</option>
          {db.branches.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        <select aria-label="Pay model" value={payModel} onChange={e => setPayModel(e.target.value as Model | '')}>
          <option value="">All pay models</option>
          {MODELS.map(m => <option key={m} value={m}>{MODEL_NAME[m]}</option>)}
        </select>
        {filtered && <button className="mini" onClick={() => { setBranch(''); setQ(''); setPayModel(''); }}>Clear</button>}
        {p && p.id && (
          <div className="pay-reports-actions">
            <button className="mini with-ic" onClick={handleCsvExport}><Icon n="download" size={15} />Export CSV</button>
            <button className="mini with-ic" onClick={() => exportTabularData('xlsx', `payroll-register-${p.start}-to-${p.end}`, regTitle, head, exportRows())}><Icon n="download" size={15} />Export Excel</button>
            <button className="mini with-ic" onClick={() => exportTabularData('pdf', `payroll-register-${p.start}-to-${p.end}`, regTitle, head, exportRows())}><Icon n="download" size={15} />Export PDF</button>
            <button className="mini with-ic" onClick={doPrint}><Icon n="printer" size={15} />Print report</button>
          </div>
        )}
      </div>
      {!p || !p.id ? (
        <Card title="Payroll report"><p className="pay-empty">No payroll period exists yet. Create one in Payroll Period to see its report.</p></Card>
      ) : (
        <>
          <div className="pay-stats">
            <Stat label="Gross salary" value={money(t(r => r.gross))} icon="up" tone="info" note={`Base ${money(t(r => r.base))} + OT ${money(t(r => r.ot))}`} />
            <Stat label="Bonus + allowances" value={money(t(r => r.bonus) + t(r => r.allowance))} icon="layers" note={`Bonus ${money(t(r => r.bonus))}`} />
            <Stat label="Deductions" value={money(t(r => r.deductions))} icon="down" tone="warn" />
            <Stat label="Net salary" value={money(t(r => r.net))} icon="wallet" note={`Paid ${money(t(r => r.paid))}`} />
            <Stat label="Outstanding" value={money(t(r => r.outstanding))} icon="hourglass" tone={t(r => r.outstanding) > 0 ? 'bad' : 'ok'} />
          </div>
          <section className="pay-card pay-print">
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <h3>{regTitle}</h3>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span className="pay-mut">Washdoor | {plabel(p)} | {p.status}</span>
                {!printing && reportCols.control}
              </div>
            </header>
            <Tbl noPage={printing} head={head} colState={reportCols} empty="No employees match the filters."
              rows={rows.map(r => [r.code, r.name, r.branch, MODEL_NAME[r.model], r.work.present, money(r.base), money(r.ot), money(r.bonus), money(r.allowance), money(r.gross), money(r.deductions), <b>{money(r.net)}</b>, money(r.paid), money(r.outstanding)])}
              foot={['', 'Total', '', '', '', money(t(r => r.base)), money(t(r => r.ot)), money(t(r => r.bonus)), money(t(r => r.allowance)), money(t(r => r.gross)), money(t(r => r.deductions)), money(t(r => r.net)), money(t(r => r.paid)), money(t(r => r.outstanding))]} />
          </section>
        </>
      )}
    </>
  );
}

/* ---------- 11. activity history ---------- */
const KIND_NAME: Record<Kind, string> = { activity: 'Payroll Activity', override: 'CRM Override', change: 'Payroll Change' };
const KIND_CLS: Record<Kind, string> = { activity: 'c-attendance', override: 'c-overtime', change: 'c-regularization' };
const KIND_ICON: Record<Kind, string> = { activity: 'clock', override: 'layers', change: 'edit' };
const ACTIVITY_HEAD = ['Date & Time', 'Type', 'Details'];

function PActivity({ db }: V) {
  const [kind, setKind] = useState<Kind | ''>('');
  const [q, setQ] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [empFilter, setEmpFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const dateRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const actCols = useTableColumns('pay_activity_history', ACTIVITY_HEAD, {
    required: ['Date & Time'],
  });

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (dateOpen && dateRef.current && target && !dateRef.current.contains(target)) {
        setDateOpen(false);
      }
      if (exportOpen && exportRef.current && target && !exportRef.current.contains(target)) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDateOpen(false);
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [dateOpen, exportOpen]);

  const branchEmployees = branchFilter
    ? db.employees.filter(e => e.branch === branchFilter)
    : [];
  const selectedEmp = empFilter
    ? db.employees.find(e => e.id === empFilter)
    : undefined;
  const fromMs = fromDate ? dateOf(fromDate).getTime() : null;
  const toMs = toDate ? dateOf(toDate).getTime() + 86399999 : null;

  const n = (x: Kind) => db.logs.filter(l => l.kind === x).length;
  const s = q.trim().toLowerCase();
  const list = db.logs.filter(l => {
    if (kind && l.kind !== kind) return false;
    const textLower = l.text.toLowerCase();
    if (s && !textLower.includes(s)) return false;
    if (branchFilter) {
      const branchMatch =
        textLower.includes(branchFilter.toLowerCase()) ||
        branchEmployees.some(
          e => textLower.includes(e.name.trim().toLowerCase()) || textLower.includes(e.code.trim().toLowerCase())
        );
      if (!branchMatch) return false;
    }
    if (selectedEmp) {
      const empMatch =
        textLower.includes(selectedEmp.name.trim().toLowerCase()) ||
        textLower.includes(selectedEmp.code.trim().toLowerCase());
      if (!empMatch) return false;
    }
    if (fromMs !== null && l.ts < fromMs) return false;
    if (toMs !== null && l.ts > toMs) return false;
    return true;
  });

  const dateLabel =
    fromDate && toDate
      ? `${fromDate} – ${toDate}`
      : fromDate
        ? `From ${fromDate}`
        : toDate
          ? `Until ${toDate}`
          : 'Select date range';
  const hasFilters = !!(q.trim() || branchFilter || empFilter || fromDate || toDate);

  const exportHead = ['Date & Time', 'Type', 'Details'];
  const exportRows = () =>
    list.map(l => [
      `${new Date(l.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${new Date(l.ts).toLocaleTimeString('en-US')}`,
      KIND_NAME[l.kind],
      l.text,
    ]);
  const runExport = (fmt: 'csv' | 'xlsx' | 'pdf') => {
    setExportOpen(false);
    const stamp = todayStr();
    if (fmt === 'csv') {
      download(`payroll-activity-${stamp}.csv`, exportHead, exportRows());
    } else {
      exportTabularData(fmt, `payroll-activity-${stamp}`, 'Payroll Activity History', exportHead, exportRows());
    }
  };

  return (
    <section className="pay-card pay-act-card">
      <div className="pay-act-top">
        <div className="pay-seg pay-act-tabs" role="group" aria-label="Filter by type">
          <button className={kind === '' ? 'on' : ''} onClick={() => setKind('')}>All ({db.logs.length})</button>
          {(Object.keys(KIND_NAME) as Kind[]).map(x => (
            <button key={x} className={kind === x ? 'on' : ''} onClick={() => setKind(x)}>
              {KIND_NAME[x]} ({n(x)})
            </button>
          ))}
        </div>
        <span className="pay-count">{list.length} records</span>
      </div>

      <div className="pay-act-filters">
        <label className="search">
          <Icon n="search" size={15} />
          <input
            size={1}
            placeholder="Search by employee, reason or activity..."
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </label>

        <label className="pay-act-select">
          <Icon n="bars" size={14} />
          <select aria-label="All Branches" value={branchFilter} onChange={e => setBranchFilter(e.target.value)}>
            <option value="">All Branches</option>
            {db.branches.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </label>

        <label className="pay-act-select">
          <Icon n="users" size={14} />
          <select aria-label="All Employees" value={empFilter} onChange={e => setEmpFilter(e.target.value)}>
            <option value="">All Employees</option>
            {db.employees.map(e => (
              <option key={e.id} value={e.id}>{e.name} ({e.code})</option>
            ))}
          </select>
        </label>

        <div className="pay-act-popwrap" ref={dateRef}>
          <button
            type="button"
            className={`pay-act-datebtn${fromDate || toDate ? ' is-active' : ''}`}
            onClick={() => setDateOpen(o => !o)}
          >
            <Icon n="calendar" size={14} />
            <span>{dateLabel}</span>
          </button>
          {dateOpen && (
            <div className="pay-act-popover" role="dialog" aria-label="Select date range">
              <div className="pay-act-popfields">
                <Fld label="From">
                  <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} />
                </Fld>
                <Fld label="To">
                  <input type="date" min={fromDate || undefined} value={toDate} onChange={e => setToDate(e.target.value)} />
                </Fld>
              </div>
              <div className="pay-act-popquick">
                <button type="button" className="mini" onClick={() => { const t = todayStr(); setFromDate(t); setToDate(t); setDateOpen(false); }}>Today</button>
                <button type="button" className="mini" onClick={() => { const t = todayStr(); setFromDate(addDays(t, -6)); setToDate(t); setDateOpen(false); }}>Last 7 days</button>
                <button type="button" className="mini" onClick={() => { const [a, b] = monthRange(todayStr()); setFromDate(a); setToDate(b); setDateOpen(false); }}>This month</button>
                <button type="button" className="mini" onClick={() => { setFromDate(''); setToDate(''); setDateOpen(false); }}>Clear</button>
              </div>
            </div>
          )}
        </div>

        {hasFilters && (
          <button
            type="button"
            className="mini"
            onClick={() => {
              setQ('');
              setBranchFilter('');
              setEmpFilter('');
              setFromDate('');
              setToDate('');
            }}
          >
            Clear
          </button>
        )}

        <div className="pay-act-right">
          {actCols.control}
          <div className="pay-act-popwrap" ref={exportRef}>
            <button
              type="button"
              className="primary with-ic pay-act-exportbtn"
              disabled={list.length === 0}
              onClick={() => setExportOpen(o => !o)}
            >
              <Icon n="download" size={15} />
              <span>Export</span>
              <span className="pay-act-chev" aria-hidden="true">▾</span>
            </button>
            {exportOpen && (
              <div className="pay-act-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => runExport('csv')}>Export CSV</button>
                <button type="button" role="menuitem" onClick={() => runExport('xlsx')}>Export Excel</button>
                <button type="button" role="menuitem" onClick={() => runExport('pdf')}>Export PDF</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <Tbl
        colKey="activity_history"
        colState={actCols}
        head={ACTIVITY_HEAD}
        empty="No activity matches."
        rows={list.map(l => [
          <div className="pay-act-time">
            <Icon n="calendar" size={14} />
            <div className="pay-time">
              <b>{new Date(l.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</b>
              <small>{new Date(l.ts).toLocaleTimeString('en-US')}</small>
            </div>
          </div>,
          <span className={`pay-cat ${KIND_CLS[l.kind]} pay-act-badge`}>
            <Icon n={KIND_ICON[l.kind]} size={13} />
            <span>{KIND_NAME[l.kind]}</span>
          </span>,
          l.text,
        ])}
      />
    </section>
  );
}

/* ---------- 12. pay rules & shared shifts ---------- */
function PRules({ db, runApi, p }: V) {
  const [r, setR] = useState<Rules>(db.rules);
  useEffect(() => {
    setR(db.rules);
  }, [db.rules]);
  const save = () => {
    void runApi(
      () =>
        updatePayRules({
          monthDays: Math.max(1, Math.round(Number(r.monthDays) || 26)),
          weekDays: Math.max(1, Math.round(Number(db.rules.weekDays) || 6)),
          hoursPerDay: Math.max(1, Math.round(Number(r.hoursPerDay) || 8)),
          otMultiplier: Math.max(0, Number(db.rules.otMultiplier ?? 1.5)),
          pfPercent: Math.max(0, Number(db.rules.pfPct ?? 12)),
          esiPercent: Math.max(0, Number(db.rules.esiPct ?? 0.75)),
        }).then(() => undefined),
      'Pay rules saved',
      p.id || undefined,
    );
  };
  const activeMonthDiv = Math.max(1, Math.round(r.monthDays || 26));
  const activeWeekDiv = Math.max(1, Math.round(db.rules.weekDays || 6));
  const activeHrs = Math.max(1, Number(r.hoursPerDay || 8));
  const activeOtMult = Math.max(0, Number(db.rules.otMultiplier ?? 1.5));
  const activePfPct = Math.max(0, Number(db.rules.pfPct ?? 12));
  const activeEsiPct = Math.max(0, Number(db.rules.esiPct ?? 0.75));

  return (
    <>
      <Card title="Payroll calculation & statutory rules">
        <div className="pay-form">
          <Fld label="Month working days divisor"><NumIn value={r.monthDays} onChange={v => setR({ ...r, monthDays: v })} /></Fld>
          <Fld label="Standard hours per day"><NumIn value={r.hoursPerDay} onChange={v => setR({ ...r, hoursPerDay: v })} /></Fld>
        </div>
        <p className="note" style={{ margin: '12px 0 14px', fontSize: 12.5, color: '#64748b', lineHeight: 1.5 }}>
          This <strong>Month working days divisor</strong> ({activeMonthDiv} days) is used dynamically across the entire Payroll module and Salary Calculation sheet. Week working days divisor, overtime multiplier, and default PF/ESI % are configured per employee in Staff Management.
        </p>
        <div className="pay-inline end">
          <button className="primary" onClick={save}>Save pay rules</button>
        </div>
      </Card>

      <Card title="Pay Models & Statutory Calculation Reference">
        <p className="note" style={{ margin: '0 0 14px', fontSize: 12.5, color: '#64748b', lineHeight: 1.5 }}>
          Live formulas used by <strong>Salary Calculation</strong> based on your current Pay Rules (Monthly divisor: <strong>{activeMonthDiv} days</strong> · Weekly default: <strong>{activeWeekDiv} days</strong> · Standard day: <strong>{activeHrs} hrs</strong> · OT multiplier: <strong>{activeOtMult}x</strong>).
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 12, marginBottom: 14 }}>
          <div style={{ border: '1px solid #e4eaf2', borderRadius: 11, padding: '13px 15px', background: '#fcfdff' }}>
            <div style={{ fontSize: 12.5, fontWeight: 750, color: '#1d4ed8', marginBottom: 6 }}>1. Weekly (model = weekly)</div>
            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.55 }}>
              <div><strong>Divisor:</strong> Employee <code>weekWorkingDaysDivisor</code> (else {activeWeekDiv})</div>
              <div><strong>Base:</strong> (Weekly Rate ÷ weekDiv) × Present Days</div>
              <div><strong>Paid abs.:</strong> Not applicable (Monthly only)</div>
              <div><strong>Absent (1-week run):</strong> max(0, weekDiv − Present)</div>
              <div style={{ marginTop: 6, padding: '6px 8px', background: '#f1f5fa', borderRadius: 7, color: '#0f172a' }}>
                Ex: ₹15,000 ÷ {activeWeekDiv} × 22.5 = <strong>{money(r2((15000 / activeWeekDiv) * 22.5))}</strong>
              </div>
            </div>
          </div>

          <div style={{ border: '1px solid #e4eaf2', borderRadius: 11, padding: '13px 15px', background: '#fcfdff' }}>
            <div style={{ fontSize: 12.5, fontWeight: 750, color: '#1d4ed8', marginBottom: 6 }}>2. Delivery-based (model = delivery)</div>
            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.55 }}>
              <div><strong>Divisor:</strong> 1 unit (CRM delivery count in Hrs / Units)</div>
              <div><strong>Base:</strong> Rate per delivery × Units</div>
              <div style={{ marginTop: 6, padding: '6px 8px', background: '#f1f5fa', borderRadius: 7, color: '#0f172a' }}>
                Ex: ₹25 × 180 deliveries = <strong>₹4,500</strong>
              </div>
            </div>
          </div>

          <div style={{ border: '1px solid #e4eaf2', borderRadius: 11, padding: '13px 15px', background: '#fcfdff' }}>
            <div style={{ fontSize: 12.5, fontWeight: 750, color: '#1d4ed8', marginBottom: 6 }}>3. Garment-based (model = garment)</div>
            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.55 }}>
              <div><strong>Divisor:</strong> 1 unit (garment pieces in Hrs / Units)</div>
              <div><strong>Base:</strong> Rate per garment × Units</div>
              <div style={{ marginTop: 6, padding: '6px 8px', background: '#f1f5fa', borderRadius: 7, color: '#0f172a' }}>
                Ex: ₹8 × 500 garments = <strong>₹4,000</strong>
              </div>
            </div>
          </div>
        </div>

        <div style={{ border: '1px solid #e4eaf2', borderRadius: 11, overflowX: 'auto', marginBottom: 14 }}>
          <table style={{ width: '100%', minWidth: 500, borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: '#f4f7fb', color: '#475569', textAlign: 'left' }}>
                <th style={{ padding: '9px 12px', borderBottom: '1px solid #e4eaf2' }}>Other Model</th>
                <th style={{ padding: '9px 12px', borderBottom: '1px solid #e4eaf2' }}>Base Salary Formula</th>
                <th style={{ padding: '9px 12px', borderBottom: '1px solid #e4eaf2' }}>Live Example</th>
              </tr>
            </thead>
            <tbody style={{ color: '#1e293b' }}>
              <tr>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7', fontWeight: 700 }}>Monthly</td>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7' }}>(Monthly Rate ÷ {activeMonthDiv}) × min({activeMonthDiv}, Present + Paid abs.) <em>(Monthly only)</em></td>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7' }}>₹70,000 ÷ {activeMonthDiv} = {money(r2(70000 / activeMonthDiv))}/d × (2 + 1) = <strong>{money(r2((70000 / activeMonthDiv) * 3))}</strong></td>
              </tr>
              <tr>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7', fontWeight: 700 }}>Daily</td>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7' }}>Daily Rate × Present Days <em>(no Paid abs.)</em></td>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7' }}>₹5,000 × 25 = <strong>₹1,25,000</strong></td>
              </tr>
              <tr>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7', fontWeight: 700 }}>Hourly</td>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7' }}>Hourly Rate × (hours &gt; 0 ? hours : Present × {activeHrs})</td>
                <td style={{ padding: '9px 12px', borderBottom: '1px solid #eef2f7' }}>₹100 × {activeHrs} hrs = <strong>{money(100 * activeHrs)}/d</strong></td>
              </tr>
              <tr>
                <td style={{ padding: '9px 12px', fontWeight: 700 }}>Contract</td>
                <td style={{ padding: '9px 12px' }}>Fixed Rate</td>
                <td style={{ padding: '9px 12px' }}>Fixed amount</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 12 }}>
          <div style={{ border: '1px solid #dce7ff', borderRadius: 11, padding: '13px 15px', background: '#f5f8ff' }}>
            <div style={{ fontSize: 12.5, fontWeight: 750, color: '#1e3a8a', marginBottom: 6 }}>5. Overtime (OT) &amp; Gross Salary</div>
            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.6 }}>
              <div><strong>OT (if OT rate &gt; 0):</strong> OT Hours × emp.otRate</div>
              <div><strong>OT (auto):</strong> OT Hours × hourlyBase × {activeOtMult}x</div>
              <div><strong>Gross:</strong> Base + OT + Bonus + Allowance</div>
            </div>
          </div>

          <div style={{ border: '1px solid #fde68a', borderRadius: 11, padding: '13px 15px', background: '#fffbeb' }}>
            <div style={{ fontSize: 12.5, fontWeight: 750, color: '#92400e', marginBottom: 6 }}>6. PF &amp; ESI (Calculated on Base)</div>
            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.6 }}>
              <div><strong>PF ({activePfPct}% default):</strong> (Base × pfPct) ÷ 100</div>
              <div><strong>ESI ({activeEsiPct}% default):</strong> (Base × esiPct) ÷ 100</div>
              <div>Ex (₹15,000 Base): PF <strong>{money(r2(15000 * activePfPct / 100))}</strong> + ESI <strong>{money(r2(15000 * activeEsiPct / 100))}</strong> = <strong>{money(r2(15000 * (activePfPct + activeEsiPct) / 100))}</strong></div>
            </div>
          </div>

          <div style={{ border: '1px solid #bbf7d0', borderRadius: 11, padding: '13px 15px', background: '#f0fdf4' }}>
            <div style={{ fontSize: 12.5, fontWeight: 750, color: '#166534', marginBottom: 6 }}>7. Final Net Payable</div>
            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.6 }}>
              <div><strong>Net:</strong> max(0, Gross − PF/ESI − Advance Recovery − Other Deductions)</div>
              <div style={{ color: '#64748b', marginTop: 4 }}>Uses manual <code>netOverride</code> if entered directly in Salary Calculation.</div>
            </div>
          </div>
        </div>
      </Card>
    </>
  );
}

const SHIFT_HEAD = ['Name', 'Code', 'Timings', 'Break', 'Grace', 'Status', 'Action'];

function PShifts({ state, runApi, ask, p }: V) {
  const shiftCols = useTableColumns('pay_name_code_timings_break_grace_status_action', SHIFT_HEAD, {
    required: ['Name'],
    excluded: ['Action'],
  });
  const [editId, setEditId] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [graceMinutes, setGraceMinutes] = useState(10);

  const resetForm = () => {
    setEditId('');
    setName('');
    setCode('');
    setStartTime('09:00');
    setEndTime('18:00');
    setBreakMinutes(60);
    setGraceMinutes(10);
  };

  const startEdit = (s: ShiftResponse) => {
    setEditId(s.id);
    setName(s.name);
    setCode(s.code ?? '');
    setStartTime((s.startTime ?? '09:00').slice(0, 5));
    setEndTime((s.endTime ?? '18:00').slice(0, 5));
    setBreakMinutes(Number(s.breakMinutes ?? 60));
    setGraceMinutes(Number(s.graceMinutes ?? 10));
  };

  const save = () => {
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      code: code.trim() || undefined,
      startTime,
      endTime,
      breakMinutes: Math.max(0, Math.round(breakMinutes)),
      graceMinutes: Math.max(0, Math.round(graceMinutes)),
      isActive: true,
    };
    void runApi(
      () => (editId ? updateShift(editId, payload) : createShift(payload)).then(() => undefined),
      editId ? `Shift updated: ${payload.name}` : `Shift created: ${payload.name}`,
      p.id || undefined,
    ).then(ok => {
      if (ok) resetForm();
    });
  };

  return (
    <>
      <Card title={editId ? 'Edit shift' : 'Create shared shift (used by Attendance & Payroll)'}>
        <div className="pay-form">
          <Fld label="Shift name *"><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Morning Shift" /></Fld>
          <Fld label="Code"><input value={code} onChange={e => setCode(e.target.value)} placeholder="e.g. MORN" /></Fld>
          <Fld label="Start time"><input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} /></Fld>
          <Fld label="End time"><input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} /></Fld>
          <Fld label="Break (min)"><NumIn value={breakMinutes} onChange={setBreakMinutes} /></Fld>
          <Fld label="Grace (min)"><NumIn value={graceMinutes} onChange={setGraceMinutes} /></Fld>
        </div>
        <div className="pay-inline end">
          {editId && <button className="mini" onClick={resetForm}>Cancel</button>}
          <button className="primary" disabled={!name.trim()} onClick={save}>{editId ? 'Update shift' : 'Create shift'}</button>
        </div>
      </Card>
      <Card
        title="Shared shifts"
        right={
          <div className="pay-breakdown-controls">
            <span className="pay-count">{state.shifts.length} shifts</span>
            {state.shifts.length > 0 && shiftCols.control}
          </div>
        }
      >
        <Tbl
          head={SHIFT_HEAD}
          colState={shiftCols}
          empty="No shifts configured yet."
          rows={state.shifts.map(s => [
            s.name,
            s.code || '-',
            `${(s.startTime ?? '').slice(0, 5)} – ${(s.endTime ?? '').slice(0, 5)}`,
            `${s.breakMinutes ?? 0} min`,
            `${s.graceMinutes ?? 0} min`,
            <Badge t={s.isActive === false ? 'Inactive' : 'Active'} />,
            <span className="pay-btns">
              <button className="mini" onClick={() => startEdit(s)}>Edit</button>
              <button
                className="mini"
                onClick={() =>
                  ask(
                    { title: 'Delete shift?', text: `Remove shift "${s.name}"?`, yes: 'Delete', danger: true },
                    () => {
                      void runApi(() => deleteShift(s.id), `Shift removed: ${s.name}`, p.id || undefined);
                    },
                  )
                }
              >
                Delete
              </button>
            </span>,
          ])}
        />
      </Card>
    </>
  );
}

/* ---------- page ---------- */
const NAV: [string, string, string, string][] = [
  ['dashboard', 'Payroll Dashboard', 'grid', 'Employees, gross salary, net payable, paid and outstanding amounts.'],
  ['periods', 'Payroll Period', 'calendar', 'Choose the payroll dates and finalize the payroll.'],
  ['employees', 'Employees', 'users', 'Employees and their salary details from Staff Management (view only).'],
  ['structure', 'Salary Calculation', 'layers', 'Pay models and rates for every employee.'],
  ['work', 'Attendance & Work', 'clock', 'Present, absent and paid absence days with CRM work units.'],
  ['payments', 'Salary Payments', 'card', 'Record full or partial payments and track balances.'],
  ['reports', 'Reports & Export', 'bars', 'Payroll register report with summary, CSV export and printing.'],
  ['activity', 'Activity History', 'history', 'Payroll changes, overrides and finalization activity.'],
  ['shifts', 'Shifts', 'clock', 'Shared shift schedules used across Attendance and Payroll.'],
  ['rules', 'Pay Rules', 'sliders', 'Month working days divisor and standard hours per day.'],
];
const GROUPS: [string, string[]][] = [
  ['Main menu', ['dashboard', 'employees', 'reports', 'activity']],
  ['More payroll', ['work', 'shifts']],
];
const BAR_TABS = ['dashboard', 'employees', 'structure', 'work', 'payments'];

export default function PayrollPage({ embedded }: { embedded?: string } = {}) {
  const { state, db, runApi, reload, toast, notify, loading, error } = useDb();
  const finance = usePayrollFinanceStore(db.employees);
  const [tab, setTab] = useState(embedded ?? 'dashboard');
  useEffect(() => {
    if (embedded) setTab(embedded);
  }, [embedded]);
  const [isSideCollapsed, setIsSideCollapsed] = useState(false);
  const [structureSideOpen, setStructureSideOpen] = useState(false);
  const [branch, setBranch] = useState('');
  const [q, setQ] = useState('');
  const [dlg, setDlg] = useState<{ o: AskOpts; run?: () => void } | null>(null);
  const ask: Ask = (o, run) => setDlg({ o, run });
  const go = (t: string) => { setTab(t); window.scrollTo?.({ top: 0 }); };
  const emptyPeriod: Period = { id: '', start: todayStr().slice(0, 7) + '-01', end: todayStr(), status: 'Open' };
  const p = (db.periods.find(x => x.id === db.activeId) ?? db.periods[0] ?? emptyPeriod) as Period;
  const all = rowsOf(state, p.id ? p : null);
  const s = q.trim().toLowerCase();
  const keep = (name: string, code: string, br: string) => (!branch || br === branch) && (!s || `${name} ${code}`.toLowerCase().includes(s));
  const v: V = {
    state, db, finance, runApi, reload, notify, p, all, locked: p.status === 'Finalized', ask, go,
    rows: all.filter(r => keep(r.name, r.code, r.branch)),
    emps: db.employees.filter(e => keep(e.name, e.code, e.branch)),
    branch, setBranch, q, setQ,
  };
  const views: Record<string, ReactNode> = {
    dashboard: <PDashboard {...v} />, periods: <PPeriods {...v} />, employees: <PEmployees {...v} />, structure: <PStructure {...v} />,
    work: <PWork {...v} />, payments: <PPayments {...v} />,
    reports: <PReports {...v} />, activity: <PActivity {...v} />,
    shifts: <PShifts {...v} />, rules: <PRules {...v} />,
  };
  const cur = NAV.find(n => n[0] === tab) as [string, string, string, string];
  const showBar = BAR_TABS.includes(tab);
  const unpaid = p.status === 'Finalized' ? all.filter(r => r.outstanding > 0).length : 0;
  const filtered = !!(branch || q.trim());
  const collapsed = tab === 'structure' ? !structureSideOpen : isSideCollapsed;
  const toggleSide = () => {
    if (tab === 'structure') setStructureSideOpen(v => !v);
    else setIsSideCollapsed(v => !v);
  };
  return (
    <div style={embedded ? { display: 'block' } : undefined} className={`pay${collapsed ? ' is-side-collapsed' : ''}${tab === 'structure' ? ' is-sheet' : ''}`}>
      <aside className="pay-side" aria-label="Payroll navigation" style={embedded ? { display: 'none' } : undefined}>
        <div className="pay-side-head">
          {!collapsed && (
            <div className="pay-side-brand">
              <div className="pay-side-badge"><Icon n="wallet" size={20} /></div>
              <div className="pay-side-meta">
                <strong>Payroll</strong>
              </div>
            </div>
          )}
          <button
            type="button"
            className="pay-side-toggle"
            onClick={toggleSide}
            title={collapsed ? 'Expand Payroll Panel' : 'Collapse Payroll Panel'}
            aria-label={collapsed ? 'Expand Payroll Panel' : 'Collapse Payroll Panel'}
            aria-expanded={!collapsed}
          >
            <Icon n={collapsed ? 'chevronsRight' : 'chevronsLeft'} size={16} />
          </button>
        </div>
        <nav className="pay-nav" aria-label="Payroll sections">
          {GROUPS.map(([group, keys]) => (
            <div key={group} className="grp">
              <p>{group}</p>
              {keys.map(key => {
                const n = NAV.find(x => x[0] === key) as [string, string, string, string];
                return (
                  <button
                    key={key}
                    type="button"
                    title={collapsed ? n[1] : undefined}
                    aria-label={n[1]}
                    className={tab === key ? 'on' : ''}
                    onClick={() => go(key)}
                  >
                    <span className="pay-nav-lbl">
                      <Icon n={n[2]} size={15} />
                      <span>{n[1]}</span>
                    </span>
                    {key === 'payments' && unpaid > 0 && <em>{unpaid}</em>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
      <main className="pay-main">
        {!embedded && (
          <header className="pay-head">
            <i className="tile"><Icon n={cur[2]} size={24} /></i>
            <div><h2>{cur[1]}</h2><p>{cur[3]}</p></div>
            {p.id ? <span className="pay-period"><Badge t={p.status} />{plabel(p)}</span> : <span className="pay-period">No Period Selected</span>}
          </header>
        )}
        {error && (
          <div className="pay-lock" role="alert">
            <Icon n="alert" size={16} />
            <span>{error}</span>
            <button className="mini" onClick={() => { void reload(); }}>Retry</button>
          </div>
        )}
        {showBar && (
          <div className="pay-filters">
            <label className="search"><Icon n="search" size={16} /><input placeholder="Search employee by name or ID..." value={q} onChange={e => setQ(e.target.value)} /></label>
            <select aria-label="Branch" value={branch} onChange={e => setBranch(e.target.value)}>
              <option value="">All branches</option>{db.branches.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
            {tab !== 'reports' && db.periods.length > 0 && <select aria-label="Payroll period" value={p.id} onChange={e => { void reload(e.target.value); }}>
              {[...db.periods].sort((a, b) => b.start.localeCompare(a.start)).map(x => <option key={x.id} value={x.id}>{plabel(x)} ({x.status})</option>)}
            </select>}
            {filtered && <button className="mini" onClick={() => { setBranch(''); setQ(''); }}>Clear filters</button>}
            <span className="pay-mut count">{v.rows.length} of {all.length} employees</span>
          </div>
        )}
        {loading && db.employees.length === 0 && db.periods.length === 0 ? (
          <Card title="Loading payroll data..."><p className="pay-note">Fetching payroll records from backend...</p></Card>
        ) : views[tab]}
      </main>
      {dlg && <Dialog o={dlg.o} onNo={() => setDlg(null)} onYes={() => { const run = dlg.run; setDlg(null); run?.(); }} />}
      {toast && <div className="pay-toast" role="status"><Icon n="check" size={16} />{toast}</div>}
    </div>
  );
}








