import { useTableColumns } from '../attendance/attendanceColumns';
import { isValidElement, useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode, TouchEvent as ReactTouchEvent } from 'react';
import './payroll.css';
import {
  fetchPayrollDbFromSupabase,
  syncPayrollDbToSupabase,
} from '../../services/hrAttendancePayrollService.ts';
import { fetchEmployees, fetchNames } from '../../services/api/payrollApi';
import { fetchPeriods, createPeriod, finalizePeriod, reopenPeriod, fetchWorkRecords, findApiPeriodId, updateWorkRecord, importAttendance } from '../../services/api/payrollApi';
import {
  WORK_FIELDS,
  ZA,
  ZW,
  autoComputeAbsent,
  calcRow,
  hasAttendanceForPeriod,
  r2,
  syncWorkFromAttendance,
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
  Work,
  WorkVals,
} from './payroll.types';
import type { AttendanceDb, Shift } from '../attendance/attendance.types';
import {
  loadAttendanceDbFromStorage,
  exportTabularData,
} from '../attendance/attendanceEngine';

/* ---------- types ---------- */
type Act = (kind: Kind, text: string, fn: (d: Db) => Db) => void;
interface AskOpts { title: string; text: string; yes?: string; danger?: boolean; info?: boolean }
type Ask = (o: AskOpts, run?: () => void) => void;
interface V { db: Db; act: Act; patch: (fn: (d: Db) => Db) => void; p: Period; rows: Row[]; all: Row[]; emps: Employee[]; locked: boolean; ask: Ask; go: (tab: string) => void; branch: string; setBranch: (v: string) => void; q: string; setQ: (v: string) => void }

/* ---------- helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 9);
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
const getErrMessage = (e: unknown, fallback: string): string => {
  if (e && typeof e === 'object') {
    const err = e as { userMessage?: unknown; message?: unknown };
    if (typeof err.userMessage === 'string' && err.userMessage) return err.userMessage;
    if (typeof err.message === 'string' && err.message) return err.message;
  }
  return fallback;
};

const MODELS: Model[] = ['monthly', 'weekly', 'daily', 'hourly', 'garment', 'delivery', 'contract'];
const MODEL_NAME: Record<Model, string> = { monthly: 'Monthly salary', weekly: 'Weekly salary', daily: 'Daily wage', hourly: 'Hourly rate', garment: 'Garment-based', delivery: 'Delivery-based', contract: 'Contract' };
const DEPARTMENTS = ['Counter', 'Delivery', 'DryClean', 'Ironing', 'Washing'];
/* Shift configuration source of truth: Attendance DB (centralized). */
const DEF_SHIFTS: Shift[] = [
  { id: 's1', name: 'Morning', start: '09:00', end: '18:00', breakMin: 60, breakStart: '13:00', breakEnd: '14:00' },
  { id: 's2', name: 'General', start: '10:00', end: '19:00', breakMin: 60, breakStart: '13:00', breakEnd: '14:00' },
  { id: 's3', name: 'Evening', start: '14:00', end: '22:00', breakMin: 45, breakStart: '17:00', breakEnd: '17:45' },
];
function readShiftSource(): { db: AttendanceDb | null; shifts: Shift[] } {
  const db = loadAttendanceDbFromStorage();
  const shifts = db?.shifts?.length ? db.shifts : DEF_SHIFTS;
  return { db, shifts };
}
const METHODS = ['Cash', 'Bank Transfer', 'UPI', 'Cheque'];

/* ---------- payroll calculation ---------- */
function rowsOf(db: Db, p: Period): Row[] {
  const raw = p.status === 'Finalized' && p.snapshot ? p.snapshot : db.employees.map(e => calcRow(db, p, e));
  return raw.map(r => {
    const paid = r2(db.payments.filter(x => x.periodId === p.id && x.empId === r.empId).reduce((s, x) => s + x.amount, 0));
    return { ...r, paid, outstanding: Math.max(0, r2(r.net - paid)) };
  });
}
const sumOf = (rows: Row[], f: (r: Row) => number) => r2(rows.reduce((a, r) => a + f(r), 0));

/* ---------- seed data and storage ---------- */
function seed(): Db {
  const today = todayStr();
  const [cs, ce] = monthRange(today);
  const [ps, pe] = monthRange(addDays(cs, -1));
  const rules: Rules = { monthDays: 26, weekDays: 6, hoursPerDay: 8, otMultiplier: 1.5, pfPct: 12, esiPct: 0.75 };
  const raw: [string, string, Model, number, number, number, boolean][] = [
    ['Arun Kumar', 'Main Branch', 'monthly', 18000, 130, 1000, true], ['Priya Devi', 'Main Branch', 'daily', 650, 120, 0, false],
    ['Karthik R', 'Main Branch', 'delivery', 25, 80, 500, false], ['Meena S', 'City Centre', 'monthly', 16000, 115, 800, true],
    ['Suresh B', 'City Centre', 'garment', 12, 70, 0, false], ['Lakshmi N', 'City Centre', 'hourly', 90, 135, 0, false],
    ['Vijay M', 'Main Branch', 'weekly', 4200, 110, 300, false], ['Divya K', 'Main Branch', 'contract', 14000, 0, 0, false],
  ];
  const employees: Employee[] = raw.map((r, i) => ({ id: `p${i + 1}`, code: `EMP-${pad(i + 1).padStart(3, '0')}`, name: r[0], branch: r[1], model: r[2], rate: r[3], otRate: r[4], allowance: r[5], statutory: r[6], department: ['Counter', 'Delivery', 'DryClean', 'Ironing', 'Washing', 'Counter', 'Delivery', 'DryClean'][i] ?? 'Counter', notes: '', shift: ['s1', 's1', 's2', 's2', 's1', 's3', 's3', 's2'][i] ?? '' }));
  const periods: Period[] = [{ id: 'pp', start: ps, end: pe, status: 'Open' }, { id: 'pc', start: cs, end: ce, status: 'Open' }];
  const work: Record<string, Work> = {};
  const adj: Record<string, Adj> = {};
  const fill = (p: Period, ratio: number) => employees.forEach((e, i) => {
    const present = Math.round((21 + ((i * 3) % 5)) * ratio);
    const paid = ratio < 1 ? 0 : i % 3 === 0 ? 1 : 0;
    const v: WorkVals = { present, absent: ratio < 1 ? 0 : Math.max(0, 26 - present - paid), paid, hours: present * 8 + (ratio < 1 ? 0 : (i % 4) * 3), units: Math.round((e.model === 'garment' ? 520 : 160) * ratio) + i * 3 };
    work[k(p.id, e.id)] = { ...v, src: { ...v } };
    adj[k(p.id, e.id)] = { otHours: ratio < 1 ? 0 : (i % 3) * 4, bonus: ratio < 1 || i !== 1 ? 0 : 500, allowance: null, advance: ratio >= 1 && i === 2 ? 1000 : 0, other: 0 };
  });
  fill(periods[0] as Period, 1);
  fill(periods[1] as Period, Math.min(1, dayCount(cs, today) / dayCount(cs, ce)));
  const db: Db = { branches: ['Main Branch', 'City Centre'], employees, periods, activeId: 'pc', work, adj, payments: [], rules, logs: [] };
  const prev = periods[0] as Period;
  prev.snapshot = employees.map(e => calcRow(db, prev, e));
  prev.status = 'Finalized';
  prev.finalizedAt = new Date().toLocaleString();
  db.payments = prev.snapshot.slice(0, 7).map((r, i) => ({ id: uid(), periodId: prev.id, empId: r.empId, amount: i === 6 ? r2(r.net / 2) : r.net, method: METHODS[i % 3] as string, date: addDays(pe, 2), ref: `PAY-${1000 + i}` }));
  db.logs = [
    { id: uid(), ts: Date.now() - 4000, kind: 'activity', text: `Payroll finalized: ${plabel(prev)}` },
    { id: uid(), ts: Date.now(), kind: 'activity', text: 'Payroll module started with demo data' },
  ];
  return db;
}

const KEY = 'washdoor_payroll_v1';
function useDb() {
  const [db, setDb] = useState<Db>(() => {
    try {
      const s = localStorage.getItem(KEY);
      if (s) { const d = JSON.parse(s) as Db; if (Array.isArray(d.employees) && Array.isArray(d.periods) && d.periods.length) return d; }
    } catch { /* use demo data */ }
    return seed();
  });
  const [toast, setToast] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const lastSyncedRef = useRef<Db>(db);
  const dirtyBeforeHydrateRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetchPayrollDbFromSupabase(lastSyncedRef.current).then(res => {
      if (cancelled) return;
      setHydrated(true);
      if (!res.synced) return;
      hydratedRef.current = true;
      if (dirtyBeforeHydrateRef.current) {
        const current = lastSyncedRef.current;
        void syncPayrollDbToSupabase(res.db, current);
        return;
      }
      lastSyncedRef.current = res.db;
      setDb(res.db);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ }
    if (!hydratedRef.current) {
      if (dirtyBeforeHydrateRef.current) lastSyncedRef.current = db;
      return;
    }
    const prev = lastSyncedRef.current;
    if (prev === db) return;
    lastSyncedRef.current = db;
    void syncPayrollDbToSupabase(prev, db);
  }, [db]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2800); return () => clearTimeout(t); }, [toast]);
  const patch = useCallback((fn: (d: Db) => Db) => {
    if (!hydratedRef.current) dirtyBeforeHydrateRef.current = true;
    setDb(fn);
  }, []);
  const act: Act = (kind, text, fn) => {
    if (!hydratedRef.current) dirtyBeforeHydrateRef.current = true;
    setToast(text);
    setDb(d => { const n = fn(d); return { ...n, logs: [{ id: uid(), ts: Date.now(), kind, text }, ...n.logs].slice(0, 500) }; });
  };
  return { db, act, patch, toast, hydrated };
}

/* ---------- attendance import ---------- */
function readAttendance(): AttendanceDb | null {
  try {
    const s = localStorage.getItem('washdoor_attendance_v1') ?? localStorage.getItem('washdoor_attendance_v2');
    if (!s) return null;
    const a = JSON.parse(s) as Partial<AttendanceDb>;
    if (!Array.isArray(a.employees) || !Array.isArray(a.records)) return null;
    return {
      employees: a.employees,
      branches: a.branches ?? [],
      shifts: a.shifts ?? [],
      shiftChanges: a.shiftChanges ?? [],
      branchTransfers: a.branchTransfers ?? [],
      leaveTypes: a.leaveTypes ?? [],
      leaves: a.leaves ?? [],
      holidays: a.holidays ?? [],
      compOffs: a.compOffs ?? [],
      records: a.records,
      regs: a.regs ?? [],
      otRequests: a.otRequests ?? [],
      otStatus: a.otStatus ?? {},
      otReasons: a.otReasons ?? {},
      monthLocks: a.monthLocks ?? {},
      dayClosures: a.dayClosures ?? {},
      payroll: a.payroll ?? {},
      templates: a.templates ?? [],
      notificationLogs: a.notificationLogs ?? [],
      settings: a.settings ?? { workHours: 8, graceMin: 10, fullDayHours: 7, halfDayHours: 4, otRate: 1.5, minOtMin: 15, weeklyOff: [0], defaultExport: 'csv', printHeader: 'Washdoor Attendance Register' },
      logs: a.logs ?? [],
    };
  } catch { return null; }
}
function importWork(db: Db, p: Period, att: AttendanceDb): { work: Record<string, Work>; adj: Record<string, Adj>; matched: number } {
  const res = syncWorkFromAttendance(db, p, att);
  return { work: res.work, adj: res.adj, matched: res.matched };
}

function download(name: string, head: string[], rows: (string | number)[][]) {
  const csv = [head, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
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
const NumIn = ({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) => (
  <input type="number" min={0} step="any" inputMode="decimal" disabled={disabled} value={value} onFocus={e => e.target.select()} onChange={e => onChange(Number(e.target.value))} />
);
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
function PDashboard({ db, rows, p, all, go }: V) {
  const net = sumOf(rows, r => r.net), paid = sumOf(rows, r => r.paid), out = sumOf(rows, r => r.outstanding);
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
    { t: 'Enter work and attendance', d: all.length ? `${withWork} of ${all.length} employees have work data.` : 'Add your employees first.', done: all.length > 0 && withWork === all.length, tab: all.length ? 'work' : 'employees', cta: all.length ? 'Open' : 'Add' },
    { t: 'Check earnings and deductions', d: 'Review overtime, bonus, advances and net salary.', done: fin, tab: 'structure', cta: 'Review' },
    { t: 'Finalize the payroll', d: fin ? `Locked on ${p.finalizedAt ?? ''}.` : 'Lock the figures before paying salaries.', done: fin, tab: 'periods', cta: 'Finalize' },
    { t: 'Pay salaries', d: fin ? `${fully} of ${all.length} employees fully paid.` : 'Available after the payroll is finalized.', done: fin && all.length > 0 && outAll === 0, tab: 'payments', cta: 'Pay' },
  ];
  const [breakdownTab, setBreakdownTab] = useState<'branch' | 'model'>('branch');
  const cur = steps.findIndex(s => !s.done);
  return (
    <>
      <div className="pay-stats">
        <Stat label="Employees" value={rows.length} icon="users" onClick={() => go('employees')} note={`${db.branches.length} branches, ${new Set(rows.map(r => r.model)).size} pay models`} />
        <Stat label="Gross salary" value={money(sumOf(rows, r => r.gross))} icon="up" tone="info" onClick={() => go('structure')} note={`Deductions ${money(sumOf(rows, r => r.deductions))}`} />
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
function PPeriods({ db, act, patch, p, all, ask }: V) {
  const today = todayStr();
  const [cs, ce] = monthRange(today);
  const [ns, setNs] = useState(cs);
  const [ne, setNe] = useState(ce);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const reloadPeriods = async (selectId?: string) => {
    const list = await fetchPeriods();
    if (list.length > 0) {
      patch(d => ({
        ...d,
        periods: list.map(x => {
          const prev = d.periods.find(old => old.id === x.id);
          return { ...x, snapshot: prev?.snapshot };
        }),
        activeId: selectId ?? (list.some(x => x.id === d.activeId) ? d.activeId : list[0].id),
      }));
    }
  };

  const create = async () => {
    if (!ns || !ne || ns > ne) return setErr('The start date must be on or before the end date.');
    const clash = db.periods.find(x => ns <= x.end && ne >= x.start);
    if (clash) return setErr(`These dates overlap the existing period ${plabel(clash)}.`);
    setErr('');
    setBusy(true);
    try {
      const created = await createPeriod(ns, ne);
      await reloadPeriods(created.id);
      act('activity', `Payroll period created: ${ns} to ${ne}`, d => d);
    } catch (e: unknown) {
      setErr(getErrMessage(e, 'Failed to create payroll period in PostgreSQL.'));
    } finally {
      setBusy(false);
    }
  };

  const missing = all.filter(r => !db.work[k(p.id, r.empId)]).length;

  const finalize = () => ask({
    title: 'Finalize this payroll?',
    text: `${plabel(p)}: ${all.length} employees, gross ${money(sumOf(all, r => r.gross))}, net payable ${money(sumOf(all, r => r.net))}. The figures will be locked and you can then record payments.`,
    yes: 'Finalize payroll',
  }, async () => {
    setBusy(true);
    try {
      await finalizePeriod(p.id);
      const snapshot = db.employees.map(e => calcRow(db, p, e));
      patch(d => ({
        ...d,
        periods: d.periods.map(x => (x.id === p.id ? { ...x, status: 'Finalized' as const, finalizedAt: new Date().toLocaleString(), snapshot } : x)),
      }));
      act('activity', `Payroll finalized: ${plabel(p)}`, d => d);
    } catch (e: unknown) {
      setErr(getErrMessage(e, 'Failed to finalize period.'));
    } finally {
      setBusy(false);
    }
  });

  const reopen = (x: Period) => ask({
    title: 'Reopen this period?',
    text: `${plabel(x)} will be unlocked so you can edit work data, earnings and deductions again.`,
    yes: 'Reopen',
  }, async () => {
    setBusy(true);
    try {
      await reopenPeriod(x.id);
      await reloadPeriods(x.id);
      act('change', `Payroll reopened: ${plabel(x)}`, d => d);
    } catch (e: unknown) {
      setErr(getErrMessage(e, 'Failed to reopen period.'));
    } finally {
      setBusy(false);
    }
  });

  const hasPay = (x: Period) => db.payments.some(y => y.periodId === x.id);
  return (
    <>
      <Card title="Payroll periods (PostgreSQL)">
        <Tbl head={['Start date', 'End date', 'Days', 'Status', 'Finalized on', 'Action']}
          rows={[...db.periods].sort((a, b) => b.start.localeCompare(a.start)).map(x => [x.start, x.end, dayCount(x.start, x.end), <Badge t={x.status} />, x.finalizedAt ?? '-',
            <span className="pay-btns">
              {x.id === p.id ? <Badge t="Selected" /> : <button className="mini" onClick={() => patch(d => ({ ...d, activeId: x.id }))}>Select</button>}
              {x.status === 'Finalized' && <button className="mini" disabled={busy || hasPay(x)} title={hasPay(x) ? 'Payments are recorded, so this period stays locked' : ''} onClick={() => reopen(x)}>Reopen</button>}
            </span>])} />
      </Card>
      <div className="pay-grid2">
        <Card title="Finalize payroll">
          <p className="pay-note">Selected period: <b>{plabel(p)}</b> <Badge t={p.status} /></p>
          <div className="pay-sum">
            <span>Employees <b>{all.length}</b></span><span>Gross <b>{money(sumOf(all, r => r.gross))}</b></span>
            <span>Deductions <b>{money(sumOf(all, r => r.deductions))}</b></span><span>Net payable <b>{money(sumOf(all, r => r.net))}</b></span>
          </div>
          {p.status === 'Open' && missing > 0 && <div className="pay-lock tight"><Icon n="alert" size={16} /><span>{missing} employee{missing > 1 ? 's have' : ' has'} no work data yet and will get zero base pay.</span></div>}
          <p className="pay-note">Finalizing saves the figures as they are today and locks work, earnings and deductions. Payments can then be recorded.</p>
          <button className="primary with-ic" disabled={busy || p.status === 'Finalized' || all.length === 0} onClick={finalize}><Icon n="lock" size={16} />{p.status === 'Finalized' ? 'Already finalized' : 'Finalize payroll'}</button>
        </Card>
        <Card title="Create a new period">
          <div className="pay-form">
            <Fld label="Start date"><input type="date" value={ns} onChange={e => setNs(e.target.value)} /></Fld>
            <Fld label="End date"><input type="date" min={ns} value={ne} onChange={e => setNe(e.target.value)} /></Fld>
          </div>
          <div className="pay-inline">
            <button className="mini" onClick={() => { setNs(cs); setNe(ce); }}>This month</button>
            <button className="mini" onClick={() => { const [a, b] = monthRange(addDays(cs, -1)); setNs(a); setNe(b); }}>Last month</button>
            <button className="primary with-ic push" disabled={busy} onClick={create}><Icon n="plus" size={16} />Create period</button>
          </div>
          {err && <p className="pay-err" role="alert">{err}</p>}
        </Card>
      </div>
    </>
  );
}

/* ---------- 3. employees (view only — payroll-essential employee details) ---------- */
interface StaffLite { name: string; code?: string; empCode?: string; dept?: string; department?: string; branch?: string }
function readStaffLite(): StaffLite[] {
  const out: StaffLite[] = [];
  for (const key of ['washdoor_staff_v1', 'washdoor_staff_master_v1']) {
    try {
      const s = localStorage.getItem(key);
      const d = s ? (JSON.parse(s) as StaffLite[]) : [];
      if (Array.isArray(d)) out.push(...d);
    } catch { /* ignore malformed storage */ }
  }
  return out;
}
const EMP_DIR_HEAD = ['Employee', 'Department', 'Branch', 'Pay model', 'Base rate', 'Allowance', 'OT rate', 'Pay mode'];
function PEmployees({ branch, q }: V) {
  const [apiEmps, setApiEmps] = useState<Awaited<ReturnType<typeof fetchEmployees>> | null>(null);
  const [branchMap, setBranchMap] = useState<Record<string, string>>({});
  useEffect(() => {
    Promise.all([fetchEmployees(1, 100), fetchNames('branches'), fetchNames('departments')])
      .then(([list, b, d]) => {
        setBranchMap(b);
        setApiEmps(list.map((e) => ({ ...e, branch: b[e.branch] ?? '-', department: d[e.department ?? ''] ?? '-' })));
      })
      .catch((err) => {
        console.error(err);
        setApiEmps([]);
      });
  }, []);
  const s = q.trim().toLowerCase();
  const selectedBranchName = branch ? (branchMap[branch] ?? branch) : '';
  const sourceEmps = apiEmps ?? [];
  const emps = sourceEmps.filter(e => (!selectedBranchName || e.branch === selectedBranchName) && (!s || `${e.name} ${e.code}`.toLowerCase().includes(s)));
  const empCols = useTableColumns('pay_employee_directory', EMP_DIR_HEAD, {
    required: ['Employee'],
  });
  const staff = readStaffLite();
  const { db: attDb } = readShiftSource();
  const norm = (v?: string) => (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const same = (a?: string, b?: string) => Boolean(norm(a) && norm(b) && norm(a) === norm(b));
  const firstTokenMatch = (a?: string, b?: string) => {
    const fa = norm(a).split(' ')[0];
    const fb = norm(b).split(' ')[0];
    return Boolean(fa && fb && fa.length >= 3 && fa === fb);
  };
  const rows = emps.map((e, idx) => {
    const s =
      staff.find(x => same(x.code, e.code) || same(x.empCode, e.code) || same(x.name, e.name)) ??
      staff.find(x => firstTokenMatch(x.name, e.name));
    const a =
      attDb?.employees.find(x => same(x.code, e.code) || same(x.name, e.name)) ??
      attDb?.employees.find(x => firstTokenMatch(x.name, e.name));
    const attBranch = a?.branchId ? attDb?.branches.find(b => b.id === a.branchId)?.name : undefined;
    const dept =
      a?.dept?.trim() ||
      s?.dept?.trim() ||
      s?.department?.trim() ||
      e.department?.trim() ||
      DEPARTMENTS[idx % DEPARTMENTS.length];
    const branch = attBranch || e.branch || s?.branch || '-';
    const payMode = e.profile?.payMode || 'Bank Transfer';
    return [
      <Emp name={e.name} code={e.code} />,
      apiEmps ? e.department : dept,
      apiEmps ? e.branch : branch,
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
      title={apiEmps ? "Employee Directory (API)" : "Employee Directory"}
      right={
        <div className="pay-breakdown-controls">
          <span className="pay-count">{rows.length} shown</span>
          {empCols.control}
        </div>
      }
    >
      <TblView
        fit
        resizable
        resizeKey="washdoor_pay_col_widths_employee_directory"
        className="pay-breakdown-scroll pay-emp-scroll"
        head={EMP_DIR_HEAD}
        rows={rows}
        empty="No employees found."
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
  useEffect(() => {
    setTxt(String(val ?? 0));
  }, [val]);
  const digits = Math.max(2, String(txt || '0').replace(/[^0-9.]/g, '').length);

  const commit = () => {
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
      onFocus={e => e.currentTarget.select()}
      onChange={e => setTxt(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setTxt(String(val ?? 0));
          e.currentTarget.blur();
        }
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

const SALARY_CALC_HEAD = ['Employee', 'Rate', 'Present', 'Absent', 'Paid abs.', 'Hrs / Units', 'Base', 'OT hrs', 'OT rate', 'Bonus', 'Allowance', 'Gross', 'PF/ESI', 'Advance', 'Deduction', 'Net'];

function PStructure({ db, act, p, rows, locked, go }: V) {
  const [deptFilter, setDeptFilter] = useState('');
  const calcCols = useTableColumns('pay_salary_calculation', SALARY_CALC_HEAD, {
    required: ['Employee'],
  });

  const setWork = (r: Row, f: keyof WorkVals, n: number) =>
    act('change', `Salary sheet: ${r.name} ${f} ${r.work[f]} to ${n}`, d => {
      const kk = k(p.id, r.empId);
      const old = d.work[kk];
      const oldAdj = d.adj[kk] ?? ZA;
      const emp = d.employees.find(x => x.id === r.empId);
      const expected = emp?.model === 'weekly' ? Math.max(1, d.rules.weekDays || 6) : Math.max(1, d.rules.monthDays || 26);
      const vals: WorkVals = {
        ...(old ? { present: old.present, absent: old.absent, paid: old.paid, hours: old.hours, units: old.units } : ZW),
        [f]: Math.max(0, n),
      };
      if (emp && (emp.model === 'monthly' || emp.model === 'weekly' || emp.model === 'daily')) {
        if (f === 'absent') {
          vals.present = Math.max(0, r2(expected - vals.absent - vals.paid));
        } else if (f === 'present' || f === 'paid') {
          vals.absent = autoComputeAbsent(emp.model, vals.present, vals.paid, d.rules, vals.absent);
        }
      }
      const nextD = {
        ...d,
        work: { ...d.work, [kk]: { ...vals, src: old ? old.src : { ...vals } } },
        adj: { ...d.adj, [kk]: { ...oldAdj, baseOverride: null, statutoryOverride: null, netOverride: null } },
      };
      return {
        ...nextD,
        periods: nextD.periods.map(per => per.id === p.id && per.snapshot ? { ...per, snapshot: nextD.employees.map(emp => { const prevR = per.snapshot?.find(sr => sr.empId === emp.id); const c = calcRow(nextD, per, emp); const paid = prevR?.paid ?? 0; return { ...c, paid, outstanding: Math.max(0, r2(c.net - paid)) }; }) } : per),
      };
    });

  const setAdj = (
    r: Row,
    f: 'otHours' | 'bonus' | 'allowance' | 'advance' | 'other' | 'baseOverride' | 'statutoryOverride' | 'netOverride',
    n: number | null
  ) =>
    act('change', `Salary sheet: ${r.name} ${f} to ${n ?? 'auto'}`, d => {
      const kk = k(p.id, r.empId);
      const old = d.adj[kk] ?? ZA;
      const clearNet = f !== 'netOverride' ? { netOverride: null } : {};
      const clearStat = (f === 'baseOverride' || f === 'otHours' || f === 'bonus' || f === 'allowance') ? { statutoryOverride: null } : {};
      const nextD = {
        ...d,
        adj: { ...d.adj, [kk]: { ...old, [f]: n === null || n === undefined ? null : Math.max(0, n), ...clearStat, ...clearNet } },
      };
      return {
        ...nextD,
        periods: nextD.periods.map(per => per.id === p.id && per.snapshot ? { ...per, snapshot: nextD.employees.map(emp => { const prevR = per.snapshot?.find(sr => sr.empId === emp.id); const c = calcRow(nextD, per, emp); const paid = prevR?.paid ?? 0; return { ...c, paid, outstanding: Math.max(0, r2(c.net - paid)) }; }) } : per),
      };
    });

  const empDept = (e: Employee, idx: number) =>
    e.department?.trim() || DEPARTMENTS[idx % DEPARTMENTS.length];

  const allDepts = Array.from(
    new Set([
      ...DEPARTMENTS,
      ...rows
        .map((r, i) => {
          const emp = db.employees.find(x => x.id === r.empId);
          return emp ? empDept(emp, i) : '';
        })
        .filter(Boolean),
    ])
  );

  const liveRows = rows.map(r => {
    const emp = db.employees.find(x => x.id === r.empId);
    if (!emp) return r;
    const c = calcRow(db, p, emp);
    return { ...c, paid: r.paid, outstanding: Math.max(0, r2(c.net - r.paid)) };
  });

  const visibleRows = liveRows.filter((r, i) => {
    if (!deptFilter) return true;
    const emp = db.employees.find(x => x.id === r.empId);
    return emp ? empDept(emp, i).toLowerCase() === deptFilter.toLowerCase() : false;
  });

  const cn = (n: number) => Math.round(n).toLocaleString('en-IN');
  const ro = (n: number, tip?: string) => <span className="pay-ro" title={tip ?? num(n)}>{cn(n)}</span>;
  const ed = (cellKey: string, val: number, save: (n: number) => void, suffix?: string) => (
    <SheetCellInput key={cellKey} val={val} disabled={locked} suffix={suffix} onSave={save} />
  );
  const tot = (pick: (r: Row) => number) => ro(sumOf(visibleRows, pick), money(sumOf(visibleRows, pick)));

  return (
    <>
      {locked && <Locked p={p} go={go} />}
      <section className="pay-card pay-calc-card">
        <header className="pay-calc-head">
          <div className="pay-calc-title">
            <i className="pay-calc-icon" aria-hidden="true"><Icon n="layers" size={19} /></i>
            <div>
              <h3>Salary Calculation</h3>
              <p className="pay-calc-sub">
                Enter or edit values and press Enter/Tab to recalculate Base, Gross, PF/ESI, and Net salary automatically. Finalized periods are locked.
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
            <span className="pay-calc-pill">
              <Icon n="users" size={14} />
              <span>{visibleRows.length} Shown &bull; All amounts in {RS}</span>
            </span>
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
          rows={visibleRows.flatMap((r, idx) => {
            const e = db.employees.find(x => x.id === r.empId);
            if (!e) return [];
            const deptName = empDept(e, idx);
            const currentAdj = db.adj[k(p.id, r.empId)] ?? ZA;

            return [[
              <div className="pay-emp2">
                <b>{r.name}</b>
                <small>{MODEL_NAME[r.model]}</small>
                <small>Dept: {deptName}</small>
              </div>,
              ed(`${p.id}-${r.empId}-rate-${e.rate}`, e.rate, n => {
                act('change', `Salary structure changed: ${e.name} rate ${money(e.rate)} to ${money(n)}`, d => {
                  const kk = k(p.id, r.empId);
                  const oldAdj = d.adj[kk] ?? ZA;
                  return {
                    ...d,
                    employees: d.employees.map(x => (x.id === e.id ? { ...x, rate: Math.max(0, n) } : x)),
                    adj: { ...d.adj, [kk]: { ...oldAdj, baseOverride: null, statutoryOverride: null, netOverride: null } },
                  };
                });
              }, RATE_SUFFIX[r.model]),
              ed(`${p.id}-${r.empId}-present-${r.work.present}`, r.work.present, n => setWork(r, 'present', n)),
              ed(`${p.id}-${r.empId}-absent-${r.work.absent}`, r.work.absent, n => setWork(r, 'absent', n)),
              ed(`${p.id}-${r.empId}-paid-${r.work.paid}`, r.work.paid, n => setWork(r, 'paid', n)),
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
              ed(`${p.id}-${r.empId}-base-${r.base}`, r.base, n => setAdj(r, 'baseOverride', n)),
              ed(`${p.id}-${r.empId}-otHours-${r.otHours}`, r.otHours, n => setAdj(r, 'otHours', n)),
              ed(`${p.id}-${r.empId}-otRate-${e.otRate}`, e.otRate, n => {
                act('change', `Salary structure changed: ${e.name} OT rate ${money(e.otRate)} to ${money(n)}`, d => {
                  const kk = k(p.id, r.empId);
                  const oldAdj = d.adj[kk] ?? ZA;
                  return {
                    ...d,
                    employees: d.employees.map(x => (x.id === e.id ? { ...x, otRate: Math.max(0, n) } : x)),
                    adj: { ...d.adj, [kk]: { ...oldAdj, netOverride: null } },
                  };
                });
              }),
              ed(`${p.id}-${r.empId}-bonus-${r.bonus}`, r.bonus, n => setAdj(r, 'bonus', n)),
              ed(`${p.id}-${r.empId}-allowance-${r.allowance}`, r.allowance, n => setAdj(r, 'allowance', n)),
              ed(`${p.id}-${r.empId}-gross-${r.gross}`, r.gross, n => {
                const newBase = Math.max(0, r2(n - r.ot - r.bonus - r.allowance));
                setAdj(r, 'baseOverride', newBase);
              }),
              ed(`${p.id}-${r.empId}-stat-${r.statutory}`, r.statutory, n => setAdj(r, 'statutoryOverride', n)),
              ed(`${p.id}-${r.empId}-advance-${r.advance}`, r.advance, n => setAdj(r, 'advance', n)),
              ed(`${p.id}-${r.empId}-other-${r.other}`, r.other, n => setAdj(r, 'other', n)),
              ed(`${p.id}-${r.empId}-net-${r.net}`, r.net, n => {
                if ((currentAdj.netOverride !== null && currentAdj.netOverride !== undefined) || n !== r2(r.gross - r.deductions)) {
                  setAdj(r, 'netOverride', n);
                }
              }),
            ]];
          })}
          foot={visibleRows.length ? ['Total', '', '', '', '', '', tot(r => r.base), '', '', tot(r => r.bonus), tot(r => r.allowance), tot(r => r.gross), tot(r => r.statutory), tot(r => r.advance), tot(r => r.other), tot(r => r.net)] : undefined}
        />
      </section>
    </>
  );
}
function PWork({ db, act, p, rows, locked, ask, go }: V) {
  const [reloadTick, setReloadTick] = useState(0);
  const [apiWork, setApiWork] = useState<{ emp: Awaited<ReturnType<typeof fetchEmployees>>; work: Awaited<ReturnType<typeof fetchWorkRecords>> } | null>(null);
  useEffect(() => {
    setApiWork(null);
    findApiPeriodId(p.start, p.end).then(id => {
      if (!id) { console.warn('No API period with dates', p.start, p.end); return; }
      return Promise.all([fetchEmployees(1, 100), fetchWorkRecords(id)]).then(([emp, work]) => setApiWork({ emp, work }));
    }).catch(console.error);
  }, [p.start, p.end, reloadTick]);
  const apiRows = apiWork ? apiWork.work.map(w => {
    const e = apiWork.emp.find(x => x.id === w.employeeId);
    const over = w.present !== w.src.present || w.absent !== w.src.absent || w.paid !== w.src.paid || w.hours !== w.src.hours || w.units !== w.src.units;
    return [<Emp name={e?.name ?? w.employeeId} code={e?.code ?? ''} />, w.present, w.absent, w.paid, num(w.hours), num(w.units), <Badge t={over ? 'Overridden' : 'Synced'} />, <button className="mini with-ic" disabled={locked} onClick={() => edit(w.employeeId)}><Icon n="edit" size={14} />Edit</button>];
  }) : [];
  const [sel, setSel] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [draftWork, setDraftWork] = useState<Record<string, string>>({});
  const apiRow = apiWork && sel ? (() => {
    const w = apiWork.work.find(x => x.employeeId === sel);
    const e = apiWork.emp.find(x => x.id === sel);
    return w ? { empId: sel, name: e?.name ?? sel, code: e?.code ?? '', work: w } : undefined;
  })() : undefined;
  const row = apiWork ? apiRow : rows.find(r => r.empId === sel);
  const state = (empId: string) => {
    const w = db.work[k(p.id, empId)];
    if (!w) return 'No data';
    return WORK_FIELDS.some(([f]) => w[f] !== w.src[f]) ? 'Overridden' : 'Synced';
  };
  const doImport = () => {
    const att = readAttendance();
    if (!att) return ask({ title: 'No attendance data found', text: 'Nothing was found in this browser. Open the Attendance module first, then try again.', info: true });
    if (apiWork) {
      const fake = { ...db, employees: apiWork.emp, work: {}, adj: {} } as Db;
      const r = syncWorkFromAttendance(fake, p, att);
      const items = apiWork.emp.flatMap(e => {
        const w = r.work[k(p.id, e.id)];
        const cur = apiWork.work.find(x => x.employeeId === e.id);
        return w ? [{ employeeId: e.id, present: w.present, absent: w.absent, paid: w.paid, hours: w.hours, units: cur?.units ?? w.units }] : [];
      });
      if (!items.length) return ask({ title: 'No matching employees', text: 'No employee names match between Payroll and Attendance. The names must be spelled the same in both.', info: true });
      return ask({ title: 'Import from Attendance?', text: `${items.length} employee${items.length > 1 ? 's match' : ' matches'}. Present, absent, paid absence and hours will be synced.`, yes: 'Import' },
        () => {
          findApiPeriodId(p.start, p.end)
            .then(id => (id ? importAttendance(id, items) : Promise.reject(new Error('API period not found'))))
            .then(() => setReloadTick(n => n + 1))
            .catch((e: unknown) => ask({ title: 'Import failed', text: getErrMessage(e, 'Error'), info: true }));
        });
    }
    const res = importWork(db, p, att);
    if (!res.matched) return ask({ title: 'No matching employees', text: 'No employee names match between Payroll and Attendance. The names must be spelled the same in both.', info: true });
    ask({ title: 'Import from Attendance?', text: `${res.matched} employee${res.matched > 1 ? 's match' : ' matches'}. Present, absent, paid absence, hours and approved OT will be synced for them.`, yes: 'Import' },
      () => act('activity', `Attendance imported for ${plabel(p)}: ${res.matched} employees matched`, d => {
        const next = importWork(d, p, att);
        return { ...d, work: next.work, adj: next.adj };
      }));
  };
  const edit = (id: string) => {
    const aw = apiWork?.work.find(x => x.employeeId === id);
    const target = apiWork ? (aw ? { work: aw } : undefined) : rows.find(r => r.empId === id);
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
      paid: parseCleanNum(draftWork.paid ?? '0'),
      hours: parseCleanNum(draftWork.hours ?? '0'),
      units: parseCleanNum(draftWork.units ?? '0'),
    };
    if (apiWork && apiRow) {
      const cur = apiRow.work;
      if (!WORK_FIELDS.some(([f]) => cur[f] !== vals[f])) return setSel('');
      if (!reason.trim()) return setErr('Enter a reason for the change.');
      setErr('');
      findApiPeriodId(p.start, p.end)
        .then(id => (id ? updateWorkRecord(id, apiRow.empId, vals, reason.trim()) : Promise.reject(new Error('API period not found'))))
        .then(() => { setSel(''); setReason(''); setReloadTick(n => n + 1); })
        .catch((e: unknown) => setErr(getErrMessage(e, 'Save failed')));
      return;
    }
    const diffs = WORK_FIELDS.filter(([f]) => (old ? old[f] : 0) !== vals[f]);
    if (!diffs.length) return setSel('');
    if (old && !reason.trim()) return setErr('Enter a reason for the change.');
    setErr('');
    if (!old) act('activity', `Work data entered: ${row.name} (${diffs.map(([f, l]) => `${l} ${vals[f]}`).join(', ')})`, d => ({ ...d, work: { ...d.work, [k(p.id, row.empId)]: { ...vals, src: { ...vals } } } }));
    else act('override', `Override for ${row.name}: ${diffs.map(([f, l]) => `${l} ${old[f]} to ${vals[f]}`).join(', ')}. Reason: ${reason.trim()}`, d => ({ ...d, work: { ...d.work, [k(p.id, row.empId)]: { ...vals, src: old.src } } }));
    setSel(''); setReason('');
  };
  const maxDays = Math.max(31, dayCount(p.start, p.end));
  const dayOptions = Array.from({ length: maxDays + 1 }, (_, i) => i);
  return (
    <>
      {locked && <Locked p={p} go={go} />}
      <Card title={`Attendance and work for ${plabel(p)}${apiWork ? ' (API)' : ''}`} right={<button className="mini with-ic" disabled={locked} onClick={doImport}><Icon n="download" size={15} />Import from Attendance</button>}>
        <Tbl head={['Employee', 'Present', 'Absent', 'Paid absence', 'Hours', 'CRM units', 'Source', 'Action']} empty="No employees match the filters."
          rows={apiWork ? apiRows : rows.map(r => [<Emp name={r.name} code={r.code} />, r.work.present, r.work.absent, r.work.paid, num(r.work.hours), num(r.work.units), <Badge t={state(r.empId)} />,
            <button className="mini with-ic" disabled={locked} onClick={() => edit(r.empId)}><Icon n="edit" size={14} />Edit</button>])} />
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
                  onChange={e => {
                    const cleaned = e.target.value.replace(/[^0-9.]/g, '').replace(/^0+(?=\d)/, '');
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
            {WORK_FIELDS.filter(([f]) => f !== 'present').map(([f, lbl]) => (
              <Fld key={f} label={lbl}>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftWork[f] ?? ''}
                  onChange={e => {
                    const cleaned = e.target.value.replace(/[^0-9.]/g, '').replace(/^0+(?=\d)/, '');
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
              return <Preview items={[['Pay model', MODEL_NAME[row.model]], ['Base salary from this work', money(base)]]} />;
            })()}
            {err && <p className="pay-err" role="alert">{err}</p>}
          </div>
        </Drawer>
      )}
    </>
  );
}

/* ---------- 8. salary payments ---------- */
function PPayments({ db, act, p, rows, all, locked, go }: V) {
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
    if (!(amount > 0)) return setErr('Enter an amount greater than zero.');
    if (amount > row.outstanding) return setErr(`The amount is more than the outstanding balance of ${money(row.outstanding)}.`);
    act('activity', `Salary paid: ${row.name} ${money(amount)} by ${method}${ref.trim() ? ` (ref ${ref.trim()})` : ''}`,
      d => ({ ...d, payments: [...d.payments, { id: uid(), periodId: p.id, empId: row.empId, amount: r2(amount), method, date, ref: ref.trim() }] }));
    close();
  };
  const ids = new Set(rows.map(r => r.empId));
  const empOf = (id: string) => { const e = db.employees.find(x => x.id === id); return <Emp name={all.find(r => r.empId === id)?.name ?? e?.name ?? '-'} code={all.find(r => r.empId === id)?.code ?? e?.code ?? ''} />; };
  const net = sumOf(rows, r => r.net), paid = sumOf(rows, r => r.paid), out = sumOf(rows, r => r.outstanding);
  return (
    <>
      {!locked && <div className="pay-lock"><Icon n="lock" size={16} /><span>Finalize this period first. Payments are recorded against locked figures so balances stay correct.</span><button className="mini" onClick={() => go('periods')}>Go to Payroll Period</button></div>}
      <div className="pay-stats three">
        <Stat label="Net payable" value={money(net)} icon="wallet" note={`Period ${plabel(p)}`} />
        <Stat label="Paid so far" value={money(paid)} icon="checkc" tone="ok" note={net > 0 ? `${Math.round((paid / net) * 100)}% of net payable` : undefined} />
        <Stat label="Outstanding" value={money(out)} icon="hourglass" tone={out > 0 ? 'bad' : 'ok'} note={out > 0 ? 'Still to be paid' : 'Nothing pending'} />
      </div>
      <Card title="Salary balances" right={<span className="pay-count">{rows.filter(r => r.outstanding > 0).length} to pay</span>}>
        <Tbl head={['Employee', 'Net salary', 'Paid', 'Outstanding', 'Status', 'Action']} empty="No employees match the filters."
          rows={rows.map(r => [<Emp name={r.name} code={r.code} />, money(r.net), money(r.paid), money(r.outstanding),
            <Badge t={r.net > 0 && r.outstanding === 0 ? 'Paid' : r.paid > 0 ? 'Partial' : 'Unpaid'} />,
            r.outstanding > 0
              ? <button className="primary small" disabled={!locked} title={locked ? '' : 'Finalize the period first'} onClick={() => openPay(r)}>Pay</button>
              : <span className="pay-mut">-</span>])} />
      </Card>
      <Card title="Payment history">
        <Tbl head={['Date', 'Employee', 'Amount', 'Method', 'Reference']} empty="No payments recorded for this period."
          rows={db.payments.filter(x => x.periodId === p.id && ids.has(x.empId)).sort((a, b) => b.date.localeCompare(a.date)).map(x => [x.date, empOf(x.empId), money(x.amount), x.method, x.ref || '-'])} />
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
function PReports({ db, p, rows: activeRows, branch, setBranch, q, setQ }: V) {
  const [payModel, setPayModel] = useState<Model | ''>('');
  const [printing, setPrinting] = useState(false);
  const label = (ms: string) => dateOf(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const regTitle = p ? `Payroll Register - ${label(p.start)}` : 'Payroll Register';
  const filtered = !!(branch || q.trim() || payModel);
  // Ensure Overtime and live salary figures stay 100% consistent with Salary Calculation
  const rows = (p
    ? activeRows.map(r => {
        const emp = db.employees.find(e => e.id === r.empId);
        if (!emp) return r;
        const live = calcRow(db, p, emp);
        return {
          ...r,
          base: live.base,
          otHours: live.otHours,
          ot: live.ot,
          bonus: live.bonus,
          allowance: live.allowance,
          gross: live.gross,
          statutory: live.statutory,
          advance: live.advance,
          other: live.other,
          deductions: live.deductions,
          net: live.net,
          outstanding: Math.max(0, r2(live.net - r.paid)),
        };
      })
    : []
  ).filter(r => !payModel || r.model === payModel);
  const t = (f: (r: Row) => number) => sumOf(rows, f);
  const head = ['ID', 'Employee', 'Branch', 'Pay model', 'Present days', 'Base salary', 'Overtime', 'Bonus', 'Allowances', 'Gross salary', 'Deductions', 'Net salary', 'Paid', 'Outstanding'];
  const exportRows = () =>
    rows.map(r => [r.code, r.name, r.branch, MODEL_NAME[r.model], r.work.present, r.base, r.ot, r.bonus, r.allowance, r.gross, r.deductions, r.net, r.paid, r.outstanding]);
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
        {p && (
          <div className="pay-reports-actions">
            <button className="mini with-ic" onClick={() => download(`payroll-register-${p.start}-to-${p.end}.csv`, head, exportRows())}><Icon n="download" size={15} />Export CSV</button>
            <button className="mini with-ic" onClick={() => exportTabularData('xlsx', `payroll-register-${p.start}-to-${p.end}`, regTitle, head, exportRows())}><Icon n="download" size={15} />Export Excel</button>
            <button className="mini with-ic" onClick={() => exportTabularData('pdf', `payroll-register-${p.start}-to-${p.end}`, regTitle, head, exportRows())}><Icon n="download" size={15} />Export PDF</button>
            <button className="mini with-ic" onClick={doPrint}><Icon n="printer" size={15} />Print report</button>
          </div>
        )}
      </div>
      {!p ? (
        <Card title="Payroll report"><p className="pay-empty">No payroll period exists for the selected month. Create one in Payroll Period to see its report.</p></Card>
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
            <header><h3>{regTitle}</h3><span className="pay-mut">Washdoor | {plabel(p)} | {p.status}</span></header>
            <Tbl noPage={printing} head={head} empty="No employees match the filters."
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

/* ---------- 12. payroll data and settings ---------- */
/* ---------- page ---------- */
const NAV: [string, string, string, string][] = [
  ['dashboard', 'Payroll Dashboard', 'grid', 'Employees, gross salary, net payable, paid and outstanding amounts.'],
  ['periods', 'Payroll Period', 'calendar', 'Choose the payroll dates and finalize the payroll.'],
  ['employees', 'Employees', 'users', 'Employees and their salary details from Attendance and Staff Management (view only).'],
  ['structure', 'Salary Calculation', 'layers', 'Pay models and rates for every employee.'],
  ['work', 'Attendance & Work', 'clock', 'Present, absent and paid absence days with CRM work units.'],
  ['payments', 'Salary Payments', 'card', 'Record full or partial payments and track balances.'],
  ['reports', 'Reports & Export', 'bars', 'This month and last month payroll reports with summary, CSV export and printing.'],
  ['activity', 'Activity History', 'history', 'Payroll changes, CRM overrides and finalization activity.'],
];
const GROUPS: [string, string[]][] = [
  ['Main menu', ['dashboard', 'employees', 'structure', 'reports', 'activity']],
  ['More payroll', ['periods', 'work', 'payments']],
];
const BAR_TABS = ['dashboard', 'employees', 'structure', 'work', 'payments'];

export default function PayrollPage() {
  const { db, act, patch, toast, hydrated } = useDb();
  const [tab, setTab] = useState('dashboard');
  const [isSideCollapsed, setIsSideCollapsed] = useState(false);
  const [structureSideOpen, setStructureSideOpen] = useState(false);
  const [branch, setBranch] = useState('');
  const [q, setQ] = useState('');
  const [dlg, setDlg] = useState<{ o: AskOpts; run?: () => void } | null>(null);
  const ask: Ask = (o, run) => setDlg({ o, run });
  const go = (t: string) => { setTab(t); window.scrollTo?.({ top: 0 }); };
  const p = (db.periods.find(x => x.id === db.activeId) ?? db.periods[0]) as Period;

  useEffect(() => {
    Promise.all([fetchEmployees(1, 100), fetchNames('branches'), fetchNames('departments'), fetchPeriods()])
      .then(([emps, bMap, dMap, periods]) => {
        const mappedEmps = emps.map(e => ({
          ...e,
          branch: bMap[e.branch] ?? e.branch ?? '-',
          department: dMap[e.department ?? ''] ?? e.department,
        }));
        const branchNames = Object.values(bMap);
        patch(d => ({
          ...d,
          branches: branchNames.length ? branchNames : d.branches,
          employees: mappedEmps.length ? mappedEmps : d.employees,
          periods: periods.length ? periods : d.periods,
          activeId: periods.length ? (periods.some(x => x.id === d.activeId) ? d.activeId : periods[0].id) : d.activeId,
        }));
      })
      .catch(console.error);
  }, [patch]);

  useEffect(() => {
    if (!p?.id || p.id === 'pc' || p.id === 'pp') return;
    fetchWorkRecords(p.id)
      .then(list => {
        patch(d => {
          const nextWork = { ...d.work };
          for (const w of list) {
            nextWork[k(p.id, w.employeeId)] = {
              present: w.present,
              absent: w.absent,
              paid: w.paid,
              hours: w.hours,
              units: w.units,
              src: w.src,
            };
          }
          for (const emp of d.employees) {
            const kk = k(p.id, emp.id);
            if (!nextWork[kk]) {
              const defDays = emp.model === 'weekly' ? (d.rules.weekDays || 6) : (d.rules.monthDays || 26);
              const defHours = emp.model === 'hourly' ? defDays * (d.rules.hoursPerDay || 8) : 0;
              const vals = { present: defDays, absent: 0, paid: 0, hours: defHours, units: 0 };
              nextWork[kk] = { ...vals, src: { ...vals } };
            }
          }
          return { ...d, work: nextWork };
        });
      })
      .catch(console.error);
  }, [p?.id, patch]);

  useEffect(() => {
    if (!hydrated || p.status !== 'Open') return;
    const att = readAttendance();
    const targetPeriod: Period = { id: p.id, start: p.start, end: p.end, status: p.status };
    if (!att || !hasAttendanceForPeriod(att, targetPeriod)) return;
    patch(d => {
      const curP = d.periods.find(x => x.id === p.id);
      if (!curP || curP.status !== 'Open') return d;
      const res = syncWorkFromAttendance(d, curP, att, { preserveManualOverrides: true });
      return res.updated > 0 ? { ...d, work: res.work, adj: res.adj } : d;
    });
  }, [hydrated, p.id, p.start, p.end, p.status, patch]);
  const all = rowsOf(db, p);
  const s = q.trim().toLowerCase();
  const keep = (name: string, code: string, br: string) => (!branch || br === branch) && (!s || `${name} ${code}`.toLowerCase().includes(s));
  const v: V = {
    db, act, patch, p, all, locked: p.status === 'Finalized', ask, go,
    rows: all.filter(r => keep(r.name, r.code, r.branch)),
    emps: db.employees.filter(e => keep(e.name, e.code, e.branch)),
    branch, setBranch, q, setQ,
  };
  const views: Record<string, ReactNode> = {
    dashboard: <PDashboard {...v} />, periods: <PPeriods {...v} />, employees: <PEmployees {...v} />, structure: <PStructure {...v} />,
    work: <PWork {...v} />, payments: <PPayments {...v} />,
    reports: <PReports {...v} />, activity: <PActivity {...v} />,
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
    <div className={`pay${collapsed ? ' is-side-collapsed' : ''}${tab === 'structure' ? ' is-sheet' : ''}`}>
      <aside className="pay-side" aria-label="Payroll navigation">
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
        <header className="pay-head">
          <i className="tile"><Icon n={cur[2]} size={24} /></i>
          <div><h2>{cur[1]}</h2><p>{cur[3]}</p></div>
          <span className="pay-period"><Badge t={p.status} />{plabel(p)}</span>
        </header>
        {showBar && (
          <div className="pay-filters">
            <label className="search"><Icon n="search" size={16} /><input placeholder="Search employee by name or ID..." value={q} onChange={e => setQ(e.target.value)} /></label>
            <select aria-label="Branch" value={branch} onChange={e => setBranch(e.target.value)}>
              <option value="">All branches</option>{db.branches.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
            {tab !== 'reports' && <select aria-label="Payroll period" value={p.id} onChange={e => patch(d => ({ ...d, activeId: e.target.value }))}>
              {[...db.periods].sort((a, b) => b.start.localeCompare(a.start)).map(x => <option key={x.id} value={x.id}>{plabel(x)} ({x.status})</option>)}
            </select>}
            {filtered && <button className="mini" onClick={() => { setBranch(''); setQ(''); }}>Clear filters</button>}
            <span className="pay-mut count">{v.rows.length} of {all.length} employees</span>
          </div>
        )}
        {views[tab]}
      </main>
      {dlg && <Dialog o={dlg.o} onNo={() => setDlg(null)} onYes={() => { const run = dlg.run; setDlg(null); run?.(); }} />}
      {toast && <div className="pay-toast" role="status"><Icon n="check" size={16} />{toast}</div>}
    </div>
  );
}
