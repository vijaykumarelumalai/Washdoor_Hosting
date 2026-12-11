import { isValidElement, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import './payroll.css';
import {
  fetchPayrollDbFromSupabase,
  syncPayrollDbToSupabase,
  syncAttendanceDbToSupabase,
} from '../../services/hrAttendancePayrollService.ts';
import {
  WORK_FIELDS,
  ZA,
  ZW,
  autoComputeAbsent,
  calcRow,
  getDivisorMeta,
  getStatutoryPct,
  hasAttendanceForPeriod,
  r2,
  syncWorkFromAttendance,
  workKey as k,
} from './payrollCalc';
import type {
  Adj,
  EProfile,
  EStatus,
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
  saveAttendanceDbToStorage,
  shiftIsReferenced,
  shiftLabelOf,
  uid as uidAtt,
  todayStr as todayStrAtt,
} from '../attendance/attendanceEngine';

/* ---------- types ---------- */
const blankProfile = (statutory = false): EProfile => ({
  mobile: '', email: '', dob: '', address: '', refName: '', refContact: '', emergencyName: '', emergencyContact: '',
  payMode: 'Bank Transfer', divisor: 26, workHistory: '',
  pfApplicable: statutory ? 'Yes' : 'No', pfUan: '', pfMemberId: '', esiApplicable: statutory ? 'Yes' : 'No', esiNumber: '',
  bankName: '', accountHolder: '', accountNo: '', ifsc: '', bankBranch: '', upiApp: '', upiId: '', upiMobile: '',
  docs: { idProof: '', addressProof: '', photo: '', resume: '' },
});
type Act = (kind: Kind, text: string, fn: (d: Db) => Db) => void;
interface AskOpts { title: string; text: string; yes?: string; danger?: boolean; info?: boolean }
type Ask = (o: AskOpts, run?: () => void) => void;
interface V { db: Db; act: Act; patch: (fn: (d: Db) => Db) => void; p: Period; rows: Row[]; all: Row[]; emps: Employee[]; locked: boolean; ask: Ask; go: (tab: string) => void; rowsFor: (per: Period) => Row[] }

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
const shiftLabel = (s: Pick<Shift, 'name' | 'start' | 'end'>) => shiftLabelOf(s);

function upsertAttendanceShiftAssignment(employeeCode: string, employeeName: string, shiftId: string): void {
  const db = loadAttendanceDbFromStorage();
  if (!db) return;
  const emp = db.employees.find(e => e.code === employeeCode) ?? db.employees.find(e => e.name.trim().toLowerCase() === employeeName.trim().toLowerCase());
  if (!emp || emp.shiftId === shiftId) return;
  const oldShiftId = emp.shiftId;
  const next: AttendanceDb = {
    ...db,
    employees: db.employees.map(e => e.id === emp.id ? { ...e, shiftId } : e),
    shiftChanges: [
      { id: uidAtt(), empId: emp.id, fromShiftId: oldShiftId, toShiftId: shiftId, effectiveDate: todayStrAtt(), at: new Date().toLocaleString() },
      ...db.shiftChanges,
    ],
  };
  saveAttendanceDbToStorage(next);
  void syncAttendanceDbToSupabase(db, next);
}
const METHODS = ['Cash', 'Bank Transfer', 'UPI', 'Cheque'];

const suggestOt = (m: Model, rate: number, R: Rules) => {
  const hourly = m === 'monthly' ? rate / R.monthDays / R.hoursPerDay : m === 'weekly' ? rate / R.weekDays / R.hoursPerDay : m === 'daily' ? rate / R.hoursPerDay : m === 'hourly' ? rate : 0;
  return Math.round(hourly * R.otMultiplier);
};
const statusOf = (e: Employee): EStatus => e.status ?? (e.active === false ? 'Inactive' : 'Active');
const nextCode = (codes: string[]) => `EMP-${String(Math.max(0, ...codes.map(c => Number(c.replace(/\D/g, '')) || 0)) + 1).padStart(3, '0')}`;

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
  const patch = (fn: (d: Db) => Db) => {
    if (!hydratedRef.current) dirtyBeforeHydrateRef.current = true;
    setDb(fn);
  };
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
const Card = ({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) => (
  <section className="pay-card">{(title || right) && <header><h3>{title}</h3>{right}</header>}{children}</section>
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
const PAGE = 5;
function Tbl({ head, rows, foot, empty = 'Nothing to show yet.', fit, sheet, noPage, redCols }: { head: string[]; rows: ReactNode[][]; foot?: ReactNode[]; empty?: string; fit?: boolean; sheet?: boolean; noPage?: boolean; redCols?: string[] }) {
  const [pg, setPg] = useState(1);
  if (!rows.length) return <p className="pay-empty">{empty}</p>;
  const numeric = head.map((_, j) => rows.every(r => isNumeric(r[j]) || r[j] === '' || r[j] === '-') && rows.some(r => isNumeric(r[j])));
  const cls = (j: number) => [numeric[j] ? 'num' : '', redCols?.includes(head[j] ?? '') ? 'col-bad' : ''].filter(Boolean).join(' ') || undefined;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const cur = Math.min(pg, pages);
  const lo = noPage ? 0 : (cur - 1) * PAGE;
  const shown = noPage ? rows : rows.slice(lo, lo + PAGE);
  const first = Math.max(1, Math.min(cur - 2, pages - 4));
  const nums = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);
  return (
    <>
      <div className={`pay-scroll${fit ? ' fit' : ''}${sheet ? ' sheet' : ''}`}>
        <table>
          <thead><tr>{head.map((h, j) => <th key={h} className={cls(j)}>{h}</th>)}</tr></thead>
          <tbody>{shown.map((r, i) => <tr key={lo + i}>{r.map((c, j) => <td key={j} className={cls(j)}>{c}</td>)}</tr>)}</tbody>
          {foot && <tfoot><tr>{foot.map((c, j) => <td key={j} className={cls(j)}>{c}</td>)}</tr></tfoot>}
        </table>
      </div>
      {!noPage && rows.length > PAGE && (
        <div className="pay-pager">
          <span>Showing {lo + 1}-{Math.min(lo + PAGE, rows.length)} of {rows.length}</span>
          <div className="pay-pgbtns">
            <button className="mini" disabled={cur === 1} onClick={() => setPg(cur - 1)}>Previous</button>
            {nums.map(n => <button key={n} className={`mini${n === cur ? ' on' : ''}`} aria-current={n === cur ? 'page' : undefined} onClick={() => setPg(n)}>{n}</button>)}
            <button className="mini" disabled={cur === pages} onClick={() => setPg(cur + 1)}>Next</button>
          </div>
        </div>
      )}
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
function EmpModal({ title, onClose, onSave, saveLabel, children }: { title: string; onClose: () => void; onSave: () => void; saveLabel: string; children: ReactNode }) {
  useEscape(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="pay-overlay center" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pay-empmodal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="pay-empmodal-head">
          <h3>{title}</h3>
          <button className="iconbtn" onClick={onClose} aria-label="Close"><Icon n="x" size={16} /></button>
        </div>
        <div className="pay-empmodal-body">{children}</div>
        <div className="pay-empactions"><button className="primary" onClick={onSave}>{saveLabel}</button><button className="mini" onClick={onClose}>Cancel</button></div>
      </div>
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
function EditDrawer({ title, sub, fields, init, onSave, onClose, extra, preview, error, cta = 'Save changes' }: {
  title: string; sub?: string; fields: [string, string][]; init: Record<string, number>; onSave: (v: Record<string, number>) => void; onClose: () => void;
  extra?: ReactNode; preview?: (v: Record<string, number>) => ReactNode; error?: string; cta?: string;
}) {
  const [v, setV] = useState(init);
  return (
    <Drawer title={title} sub={sub} onClose={onClose} foot={<><button className="mini" onClick={onClose}>Cancel</button><button className="primary" onClick={() => onSave(v)}>{cta}</button></>}>
      <div className="pay-stack" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') onSave(v); }}>
        {fields.map(([key, label]) => <Fld key={key} label={label}><NumIn value={v[key] ?? 0} onChange={n => setV({ ...v, [key]: n })} /></Fld>)}
        {extra}
        {preview && preview(v)}
        {error && <p className="pay-err" role="alert">{error}</p>}
      </div>
    </Drawer>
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
      <div className="pay-grid2">
        <Card title="By branch"><Tbl head={['Branch', 'Staff', 'Gross', 'Net', 'Paid', 'Outstanding']} rows={group(db.branches, r => r.branch)} empty="No branches yet." /></Card>
        <Card title="By pay model"><Tbl head={['Pay model', 'Staff', 'Gross', 'Net', 'Paid', 'Outstanding']} rows={group(MODELS.filter(m => rows.some(r => r.model === m)), r => r.model).map(r => [MODEL_NAME[r[0] as Model], ...r.slice(1)])} empty="No employees match the filters." /></Card>
      </div>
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
  const create = () => {
    if (!ns || !ne || ns > ne) return setErr('The start date must be on or before the end date.');
    const clash = db.periods.find(x => ns <= x.end && ne >= x.start);
    if (clash) return setErr(`These dates overlap the existing period ${plabel(clash)}.`);
    setErr('');
    const id = uid();
    act('activity', `Payroll period created: ${ns} to ${ne}`, d => ({ ...d, periods: [...d.periods, { id, start: ns, end: ne, status: 'Open' as const }], activeId: id }));
  };
  const missing = all.filter(r => !db.work[k(p.id, r.empId)]).length;
  const finalize = () => ask({
    title: 'Finalize this payroll?',
    text: `${plabel(p)}: ${all.length} employees, gross ${money(sumOf(all, r => r.gross))}, net payable ${money(sumOf(all, r => r.net))}. The figures will be locked and you can then record payments.`,
    yes: 'Finalize payroll',
  }, () => act('activity', `Payroll finalized: ${plabel(p)}`, d => {
    const per = d.periods.find(x => x.id === p.id) as Period;
    const snapshot = d.employees.map(e => calcRow(d, per, e));
    return { ...d, periods: d.periods.map(x => (x.id === p.id ? { ...x, status: 'Finalized' as const, finalizedAt: new Date().toLocaleString(), snapshot } : x)) };
  }));
  const reopen = (x: Period) => ask({ title: 'Reopen this period?', text: `${plabel(x)} will be unlocked so you can edit work data, earnings and deductions again.`, yes: 'Reopen' },
    () => act('change', `Payroll reopened: ${plabel(x)}`, d => ({ ...d, periods: d.periods.map(y => (y.id === x.id ? { id: y.id, start: y.start, end: y.end, status: 'Open' as const } : y)) })));
  const hasPay = (x: Period) => db.payments.some(y => y.periodId === x.id);
  return (
    <>
      <Card title="Payroll periods">
        <Tbl head={['Start date', 'End date', 'Days', 'Status', 'Finalized on', 'Action']}
          rows={[...db.periods].sort((a, b) => b.start.localeCompare(a.start)).map(x => [x.start, x.end, dayCount(x.start, x.end), <Badge t={x.status} />, x.finalizedAt ?? '-',
            <span className="pay-btns">
              {x.id === p.id ? <Badge t="Selected" /> : <button className="mini" onClick={() => patch(d => ({ ...d, activeId: x.id }))}>Select</button>}
              {x.status === 'Finalized' && <button className="mini" disabled={hasPay(x)} title={hasPay(x) ? 'Payments are recorded, so this period stays locked' : ''} onClick={() => reopen(x)}>Reopen</button>}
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
          <button className="primary with-ic" disabled={p.status === 'Finalized' || all.length === 0} onClick={finalize}><Icon n="lock" size={16} />{p.status === 'Finalized' ? 'Already finalized' : 'Finalize payroll'}</button>
        </Card>
        <Card title="Create a new period">
          <div className="pay-form">
            <Fld label="Start date"><input type="date" value={ns} onChange={e => setNs(e.target.value)} /></Fld>
            <Fld label="End date"><input type="date" min={ns} value={ne} onChange={e => setNe(e.target.value)} /></Fld>
          </div>
          <div className="pay-inline">
            <button className="mini" onClick={() => { setNs(cs); setNe(ce); }}>This month</button>
            <button className="mini" onClick={() => { const [a, b] = monthRange(addDays(cs, -1)); setNs(a); setNe(b); }}>Last month</button>
            <button className="primary with-ic push" onClick={create}><Icon n="plus" size={16} />Create period</button>
          </div>
          {err && <p className="pay-err" role="alert">{err}</p>}
        </Card>
      </div>
    </>
  );
}

/* ---------- 3. employees ---------- */
interface EForm { code: string; name: string; branch: string; department: string; shift: string; model: Model; rate: number; otRate: number; allowance: number; statutory: boolean; notes: string; status: EStatus; p: EProfile }
function PEmployees({ db, act, emps, ask }: V) {
  const blank = (): EForm => ({ code: nextCode(db.employees.map(e => e.code)), name: '', branch: db.branches[0] ?? '', department: '', shift: '', model: 'monthly', rate: 0, otRate: 0, allowance: 0, statutory: false, notes: '', status: 'Active', p: blankProfile() });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<EForm>(blank);
  const [editId, setEditId] = useState('');
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState('');
  const [nb, setNb] = useState('');
  const [eq, setEq] = useState('');
  const [est, setEst] = useState('');
  const [etm, setEtm] = useState('');
  const thisM = todayStr().slice(0, 7);
  const lastM = monthRange(addDays(monthRange(todayStr())[0], -1))[0].slice(0, 7);
  const list = emps.filter(e => {
    const s = eq.trim().toLowerCase();
    return (!s || e.name.toLowerCase().includes(s) || e.code.toLowerCase().includes(s))
      && (!est || statusOf(e) === est)
      && (!etm || (e.joined ?? '').startsWith(etm === 'this' ? thisM : lastM));
  });
  const [shiftTick, setShiftTick] = useState(0);
  const shiftSource = readShiftSource();
  const shifts = shiftSource.shifts;
  const attDb = shiftSource.db;
  const [shiftDlg, setShiftDlg] = useState<{ mode: 'add' | 'edit'; id?: string } | null>(null);
  const [sf, setSf] = useState({ name: '', start: '09:00', end: '18:00', breakStart: '13:00', breakEnd: '14:00', breakMin: 60, branchId: '' });
  const [shiftErr, setShiftErr] = useState('');
  const refreshShifts = () => setShiftTick(t => t + 1);
  void shiftTick;
  const shiftDuration = (start: string, end: string, breakMin: number) => {
    const [shh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    let m = (eh * 60 + em) - (shh * 60 + sm);
    if (m <= 0) m += 1440;
    const net = Math.max(0, m - (Number(breakMin) || 0));
    return `${Math.floor(net / 60)}h ${String(net % 60).padStart(2, '0')}m`;
  };
  const openAddShift = () => { setSf({ name: '', start: '09:00', end: '18:00', breakStart: '13:00', breakEnd: '14:00', breakMin: 60, branchId: '' }); setShiftErr(''); setShiftDlg({ mode: 'add' }); };
  const openEditShift = () => {
    const cur = shifts.find(x => x.id === f.shift);
    if (!cur) return;
    setSf({ name: cur.name, start: cur.start, end: cur.end, breakStart: cur.breakStart, breakEnd: cur.breakEnd, breakMin: cur.breakMin, branchId: cur.branchId ?? '' });
    setShiftErr('');
    setShiftDlg({ mode: 'edit', id: cur.id });
  };
  const saveShiftDlg = () => {
    const name = sf.name.trim();
    if (!name) { setShiftErr('Shift name is required.'); return; }
    const base = loadAttendanceDbFromStorage();
    if (!base) { setShiftErr('Open Attendance once to initialize the centralized shift store.'); return; }
    if (shiftDlg?.mode === 'edit' && shiftDlg.id) {
      const next: AttendanceDb = { ...base, shifts: base.shifts.map(s => s.id === shiftDlg.id ? { ...s, name, start: sf.start, end: sf.end, breakMin: Math.max(0, Number(sf.breakMin) || 0), breakStart: sf.breakStart, breakEnd: sf.breakEnd, branchId: sf.branchId || undefined } : s) };
      saveAttendanceDbToStorage(next);
      void syncAttendanceDbToSupabase(base, next);
      act('change', `Shift updated: ${name}`, d => d);
      change({ shift: shiftDlg.id });
    } else {
      const nextShift: Shift = { id: uidAtt(), name, start: sf.start, end: sf.end, breakMin: Math.max(0, Number(sf.breakMin) || 0), breakStart: sf.breakStart, breakEnd: sf.breakEnd, branchId: sf.branchId || undefined };
      const next: AttendanceDb = { ...base, shifts: [...base.shifts, nextShift] };
      saveAttendanceDbToStorage(next);
      void syncAttendanceDbToSupabase(base, next);
      act('change', `Shift created: ${name}`, d => d);
      change({ shift: nextShift.id });
    }
    setShiftDlg(null);
    setShiftErr('');
    refreshShifts();
  };
  const setShift = (e: Employee, id: string) => {
    const sh = shifts.find(x => x.id === id);
    act('change', `Shift changed: ${e.name} (${sh ? shiftLabel(sh) : 'Not assigned'})`, d => ({ ...d, employees: d.employees.map(x => (x.id === e.id ? { ...x, shift: id } : x)) }));
    upsertAttendanceShiftAssignment(e.code, e.name, id);
  };
  const change = (patch: Partial<EForm>) => setF(prev => {
    const n = { ...prev, ...patch };
    if (!touched && ('model' in patch || 'rate' in patch)) n.otRate = suggestOt(n.model, n.rate, db.rules);
    return n;
  });
  const openNew = () => { setF(blank()); setEditId(''); setTouched(false); setErr(''); setOpen(true); };
  const openEdit = (e: Employee) => {
    setF({ code: e.code, name: e.name, branch: e.branch, department: e.department ?? '', shift: e.shift ?? '', model: e.model, rate: e.rate, otRate: e.otRate, allowance: e.allowance, statutory: e.statutory, notes: e.notes, status: statusOf(e), p: { ...blankProfile(e.statutory), ...e.profile, docs: { ...blankProfile().docs, ...e.profile?.docs } } });
    setEditId(e.id); setTouched(true); setErr(''); setOpen(true);
  };
  const close = () => setOpen(false);
  const setP = (patch: Partial<EProfile>) => setF(prev => ({ ...prev, p: { ...prev.p, ...patch } }));
  const setDoc = (k: keyof EProfile['docs'], file?: File) => { if (file) setP({ docs: { ...f.p.docs, [k]: file.name } }); };
  const save = () => {
    const name = f.name.trim(), code = f.code.trim().toUpperCase();
    if (!name || !code || !f.p.mobile.trim() || !(f.rate > 0)) return setErr('Employee ID, name, mobile and salary amount are required.');
    if (!/^\d{10}$/.test(f.p.mobile.trim())) return setErr('Enter a valid 10-digit mobile number.');
    if (f.p.upiMobile.trim() && !/^\d{10}$/.test(f.p.upiMobile.trim())) return setErr('Enter a valid 10-digit UPI mobile number.');
    if (db.employees.some(e => e.code === code && e.id !== editId)) return setErr(`Employee ID ${code} is already in use.`);
    if (!db.branches.includes(f.branch)) return setErr('Choose a branch. Add one in the Branches section first if the list is empty.');
    const { p, ...rest } = f;
    const emp = { ...rest, name, code, department: f.department.trim(), notes: f.notes.trim(), active: f.status === 'Active', statutory: p.pfApplicable === 'Yes' || p.esiApplicable === 'Yes', profile: { ...p, mobile: p.mobile.trim() } };
    if (editId) act('change', `Employee updated: ${name} (${code})`, d => ({ ...d, employees: d.employees.map(e => (e.id === editId ? { ...e, ...emp } : e)) }));
    else act('change', `Employee registered: ${name} (${code})`, d => ({ ...d, employees: [...d.employees, { id: uid(), joined: todayStr(), ...emp }] }));
    upsertAttendanceShiftAssignment(code, name, f.shift);
    close();
  };
  const remove = (e: Employee) => {
    if (db.payments.some(x => x.empId === e.id)) return ask({ title: 'Cannot remove employee', text: `${e.name} has salary payments on record, so the employee cannot be removed.`, info: true });
    ask({ title: `Remove ${e.name}?`, text: `${e.code} will be removed, and their work and earnings entries for open periods will be deleted.`, yes: 'Remove employee', danger: true }, () =>
      act('change', `Employee removed: ${e.name} (${e.code})`, d => ({
        ...d, employees: d.employees.filter(x => x.id !== e.id),
        work: Object.fromEntries(Object.entries(d.work).filter(([key]) => !key.endsWith(`:${e.id}`))),
        adj: Object.fromEntries(Object.entries(d.adj).filter(([key]) => !key.endsWith(`:${e.id}`))),
      })));
  };
  return (
    <>
      <Card title="Employee Directory" right={<span className="pay-inline"><span className="pay-count">{list.length} shown</span><button className="primary with-ic" onClick={openNew}><Icon n="plus" size={16} />Add Employee</button></span>}>
        <div className="pay-inline" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <input style={{ minWidth: 240 }} placeholder="Search employee or ID" value={eq} onChange={ev => setEq(ev.target.value)} />
          <select value={est} onChange={ev => setEst(ev.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option><option>On Hold</option></select>
          <select value={etm} onChange={ev => setEtm(ev.target.value)}><option value="">All Time</option><option value="this">This month</option><option value="last">Last month</option></select>
        </div>
        <Tbl fit head={['Employee', 'Branch', 'Salary type', 'Salary amount', 'Shift', 'Employee status', 'Actions']} empty="No employees match the filters. Use Add Employee to register one."
          rows={list.map(e => [<Emp name={e.name} code={e.code} />,
            e.branch, MODEL_NAME[e.model], money(e.rate),
            <select className="pay-shift" aria-label={`Shift for ${e.name}`} value={e.shift ?? ''} onChange={ev => setShift(e, ev.target.value)}>
              <option value="">Not assigned</option>{shifts.map(s => <option key={s.id} value={s.id}>{shiftLabel(s)}</option>)}
            </select>,
            <span className={`pay-badge ${statusOf(e) === 'Active' ? 't-paid' : 't-unpaid'}`}>{statusOf(e)}</span>,
            <span className="pay-btns"><button className="mini with-ic" onClick={() => openEdit(e)}><Icon n="edit" size={14} />Edit</button><button className="mini no" onClick={() => remove(e)}>Remove</button></span>])} />
      </Card>
      <Card title="Branches and locations">
        <div className="pay-form">
          <Fld label="New branch name"><input value={nb} onChange={e => setNb(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && nb.trim() && !db.branches.includes(nb.trim())) { const n = nb.trim(); act('change', `Branch added: ${n}`, d => ({ ...d, branches: [...d.branches, n] })); setNb(''); } }} /></Fld>
          <button className="primary" disabled={!nb.trim() || db.branches.includes(nb.trim())} onClick={() => { const n = nb.trim(); act('change', `Branch added: ${n}`, d => ({ ...d, branches: [...d.branches, n] })); setNb(''); }}>Add branch</button>
        </div>
        <Tbl head={['Branch', 'Employees']} rows={db.branches.map(b => [b, db.employees.filter(e => e.branch === b).length])} empty="No branches yet. Add your first branch above." />
      </Card>
      {open && (
        <EmpModal title={editId ? 'Edit Employee' : 'Add Employee'} onClose={close} onSave={save} saveLabel={editId ? 'Update Employee' : 'Save Employee'}>
          <p className="pay-empnote">Employee profile, statutory details, salary settings, payment information and supporting documents.</p>
          <div className="pay-empform" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') save(); }}>
            <h4 className="pay-empsec wide">01 · Employee &amp; Contact Details</h4>
            <Fld label="Employee ID *"><input value={f.code} readOnly={!!editId} onChange={e => change({ code: e.target.value })} /></Fld>
            <Fld label="Employee Name *"><input autoFocus placeholder="Full name" value={f.name} onChange={e => change({ name: e.target.value })} /></Fld>
            <Fld label="Mobile Number *"><input maxLength={10} inputMode="numeric" placeholder="10-digit mobile number" value={f.p.mobile} onChange={e => setP({ mobile: e.target.value.replace(/\D/g, '') })} /></Fld>
            <Fld label="Email ID"><input type="email" placeholder="name@example.com" value={f.p.email} onChange={e => setP({ email: e.target.value })} /></Fld>
            <Fld label="Date of Birth"><input type="date" value={f.p.dob} onChange={e => setP({ dob: e.target.value })} /></Fld>
            <Fld label="Address"><input placeholder="Residential address" value={f.p.address} onChange={e => setP({ address: e.target.value })} /></Fld>
            <Fld label="Referred Person Name"><input placeholder="Referral name" value={f.p.refName} onChange={e => setP({ refName: e.target.value })} /></Fld>
            <Fld label="Referred Person Contact Number"><input maxLength={10} inputMode="numeric" placeholder="10-digit contact number" value={f.p.refContact} onChange={e => setP({ refContact: e.target.value.replace(/\D/g, '') })} /></Fld>
            <Fld label="Emergency Contact Person"><input placeholder="Contact person's name" value={f.p.emergencyName} onChange={e => setP({ emergencyName: e.target.value })} /></Fld>
            <Fld label="Emergency Contact Number"><input maxLength={10} inputMode="numeric" placeholder="10-digit contact number" value={f.p.emergencyContact} onChange={e => setP({ emergencyContact: e.target.value.replace(/\D/g, '') })} /></Fld>
            <h4 className="pay-empsec wide">02 · Employment &amp; Salary Details</h4>
            <Fld label="Branch *">
              <select value={f.branch} onChange={e => change({ branch: e.target.value })}>{db.branches.map(b => <option key={b} value={b}>{b}</option>)}</select>
            </Fld>
            <Fld label="Department"><select value={f.department} onChange={e => change({ department: e.target.value })}><option value="">Select department</option>{DEPARTMENTS.map(dep => <option key={dep} value={dep}>{dep}</option>)}</select></Fld>
            <Fld label="Employee Status *"><select value={f.status} onChange={e => change({ status: e.target.value as EStatus })}><option>Active</option><option>Inactive</option><option>On Hold</option></select></Fld>
            <Fld label="Salary Type *">
              <select value={f.model} onChange={e => change({ model: e.target.value as Model })}>{MODELS.map(m => <option key={m} value={m}>{MODEL_NAME[m]}</option>)}</select>
            </Fld>
            <Fld label="Salary Amount (₹) *"><NumIn value={f.rate} onChange={n => change({ rate: n })} /></Fld>
            <Fld label="Pay Mode *"><select value={f.p.payMode} onChange={e => setP({ payMode: e.target.value })}><option>Bank Transfer</option><option>UPI</option><option>Cash</option><option>Cheque</option></select></Fld>
            <Fld label="Divisor"><NumIn value={f.p.divisor} onChange={n => setP({ divisor: n })} /></Fld>
            <Fld label="Shift">
              <div className="pay-shift-row">
                <select value={f.shift} onChange={e => change({ shift: e.target.value })}>
                  <option value="">Not assigned</option>
                  {shifts.map(s => <option key={s.id} value={s.id}>{shiftLabel(s)}</option>)}
                </select>
                <button type="button" className="mini with-ic" onClick={openAddShift}><Icon n="plus" size={14} />Add Shift</button>
                <button type="button" className="iconbtn" onClick={openEditShift} disabled={!f.shift} title={f.shift ? 'Edit selected shift' : 'Select a shift to edit'} aria-label="Edit selected shift"><Icon n="edit" size={15} /></button>
              </div>
              <small className="pay-hint">Create or edit shifts without leaving the Employee dialog.</small>
              <div className={`pay-shift-inline${shiftDlg ? ' open' : ''}`} aria-hidden={!shiftDlg}>
                {shiftDlg && (
                  <div className="pay-shift-dialog" role="group" aria-label={shiftDlg.mode === 'add' ? 'Add Shift' : 'Edit Shift'} onKeyDown={e => { if (e.key === 'Enter') e.stopPropagation(); }}>
                    <div className="pay-shift-dialog-head">
                      <div>
                        <h4>{shiftDlg.mode === 'add' ? 'Add Shift' : 'Edit Shift'}</h4>
                        <p>Centralized shift configuration (syncs with Payroll &amp; Attendance).</p>
                      </div>
                      <button type="button" className="iconbtn" onClick={() => setShiftDlg(null)} aria-label="Close shift panel"><Icon n="x" size={15} /></button>
                    </div>
                    <div className="pay-shift-dialog-body">
                      <Fld label="Shift Name *"><input value={sf.name} onChange={e => setSf({ ...sf, name: e.target.value })} placeholder="e.g. Morning" /></Fld>
                      <Fld label="Start Time"><input type="time" value={sf.start} onChange={e => setSf({ ...sf, start: e.target.value })} /></Fld>
                      <Fld label="End Time"><input type="time" value={sf.end} onChange={e => setSf({ ...sf, end: e.target.value })} /></Fld>
                      <Fld label="Break Start Time"><input type="time" value={sf.breakStart} onChange={e => setSf({ ...sf, breakStart: e.target.value })} /></Fld>
                      <Fld label="Break End Time"><input type="time" value={sf.breakEnd} onChange={e => setSf({ ...sf, breakEnd: e.target.value })} /></Fld>
                      <Fld label="Break Duration (minutes)"><NumIn value={sf.breakMin} onChange={n => setSf({ ...sf, breakMin: n })} /></Fld>
                      <Fld label="Net Working Hours"><input value={shiftDuration(sf.start, sf.end, sf.breakMin)} readOnly aria-readonly="true" /></Fld>
                      <Fld label="Branch">
                        <select value={sf.branchId} onChange={e => setSf({ ...sf, branchId: e.target.value })}>
                          <option value="">All Branches</option>
                          {(attDb?.branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      </Fld>
                      {shiftErr && <p className="pay-err wide" role="alert">{shiftErr}</p>}
                    </div>
                    <div className="pay-shift-dialog-actions">
                      <button type="button" className="primary" onClick={saveShiftDlg}>{shiftDlg.mode === 'add' ? 'Save Shift' : 'Update Shift'}</button>
                      <button type="button" className="mini" onClick={() => setShiftDlg(null)}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            </Fld>
            <Fld label="Overtime rate (per hour)"><NumIn value={f.otRate} onChange={n => { setTouched(true); change({ otRate: n }); }} /></Fld>
            <Fld label="Working Experience / Previous Work History" wide><textarea rows={2} placeholder="Previous company, role and experience" value={f.p.workHistory} onChange={e => setP({ workHistory: e.target.value })} /></Fld>
            <h4 className="pay-empsec wide">03 · PF &amp; ESI Details</h4>
            <Fld label="PF Applicable"><select value={f.p.pfApplicable} onChange={e => setP({ pfApplicable: e.target.value as 'Yes' | 'No' })}><option>No</option><option>Yes</option></select></Fld>
            <Fld label="UAN Number"><input placeholder="Employee UAN number" value={f.p.pfUan} onChange={e => setP({ pfUan: e.target.value })} /></Fld>
            <Fld label="PF Member / Account ID"><input placeholder="PF member ID" value={f.p.pfMemberId} onChange={e => setP({ pfMemberId: e.target.value })} /></Fld>
            <Fld label="ESI Applicable"><select value={f.p.esiApplicable} onChange={e => setP({ esiApplicable: e.target.value as 'Yes' | 'No' })}><option>No</option><option>Yes</option></select></Fld>
            <Fld label="ESI Number"><input placeholder="Employee ESI number" value={f.p.esiNumber} onChange={e => setP({ esiNumber: e.target.value })} /></Fld>
            <h4 className="pay-empsec wide">04 · Bank &amp; UPI Payment Details</h4>
            <Fld label="Bank Name"><input placeholder="Bank name" value={f.p.bankName} onChange={e => setP({ bankName: e.target.value })} /></Fld>
            <Fld label="Account Holder Name"><input placeholder="Name as per bank account" value={f.p.accountHolder} onChange={e => setP({ accountHolder: e.target.value })} /></Fld>
            <Fld label="Bank Account Number"><input placeholder="Account number" value={f.p.accountNo} onChange={e => setP({ accountNo: e.target.value })} /></Fld>
            <Fld label="IFSC Code"><input placeholder="IFSC code" value={f.p.ifsc} onChange={e => setP({ ifsc: e.target.value.toUpperCase() })} /></Fld>
            <Fld label="Bank Branch"><input placeholder="Bank branch" value={f.p.bankBranch} onChange={e => setP({ bankBranch: e.target.value })} /></Fld>
            <Fld label="UPI App"><select value={f.p.upiApp} onChange={e => setP({ upiApp: e.target.value })}><option value="">Select UPI app</option><option>Google Pay</option><option>PhonePe</option><option>Paytm</option><option>BHIM</option><option>Other UPI App</option></select></Fld>
            <Fld label="UPI ID"><input placeholder="name@upi" value={f.p.upiId} onChange={e => setP({ upiId: e.target.value })} /></Fld>
            <Fld label="UPI Registered Mobile Number"><input maxLength={10} inputMode="numeric" placeholder="10-digit mobile number" value={f.p.upiMobile} onChange={e => setP({ upiMobile: e.target.value.replace(/\D/g, '') })} /></Fld>
            <h4 className="pay-empsec wide">05 · Documents &amp; Proofs</h4>
            <Fld label={f.p.docs.idProof ? `ID Proof (${f.p.docs.idProof})` : 'ID Proof'}><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => setDoc('idProof', e.target.files?.[0])} /></Fld>
            <Fld label={f.p.docs.addressProof ? `Address Proof (${f.p.docs.addressProof})` : 'Address Proof'}><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => setDoc('addressProof', e.target.files?.[0])} /></Fld>
            <Fld label={f.p.docs.photo ? `Employee Photo (${f.p.docs.photo})` : 'Employee Photo'}><input type="file" accept="image/*" onChange={e => setDoc('photo', e.target.files?.[0])} /></Fld>
            <Fld label={f.p.docs.resume ? `Resume (${f.p.docs.resume})` : 'Resume'}><input type="file" accept=".pdf,.doc,.docx" onChange={e => setDoc('resume', e.target.files?.[0])} /></Fld>
            <p className="pay-hint wide">PF and ESI eligibility must be verified against applicable rules. File selection stores file names only; secure uploads need backend storage.</p>
            {db.branches.length === 0 && <p className="pay-err wide">There are no branches yet. Close this window and add one in the Branches section.</p>}
            {err && <p className="pay-err wide" role="alert">{err}</p>}
          </div>
        </EmpModal>
      )}
    </>
  );
}

/* ---------- 3b. shift management (centralized source of truth) ---------- */
function PShifts({ act, ask }: V) {
  const [tick, setTick] = useState(0);
  const src = readShiftSource();
  const shifts = src.shifts;
  const attDb = src.db;
  const [f, setF] = useState({ name: '', start: '09:00', end: '18:00', breakStart: '13:00', breakEnd: '14:00', breakMin: 60, branchId: '' });
  const [editId, setEditId] = useState('');
  const [sf, setSf] = useState({ name: '', start: '09:00', end: '18:00', breakStart: '13:00', breakEnd: '14:00', breakMin: 60, branchId: '' });
  const refresh = () => setTick(t => t + 1);
  const branchNameById = (id?: string) => attDb?.branches.find(b => b.id === id)?.name ?? 'All branches';

  const saveNew = () => {
    const name = f.name.trim();
    if (!name) return;
    const base = loadAttendanceDbFromStorage();
    if (!base) {
      ask({ title: 'Shift source unavailable', text: 'Open Attendance once to initialize the centralized shift store, then add shifts here.', info: true });
      return;
    }
    const nextShift: Shift = { id: uidAtt(), name, start: f.start, end: f.end, breakMin: Math.max(0, Number(f.breakMin) || 0), breakStart: f.breakStart, breakEnd: f.breakEnd, branchId: f.branchId || undefined };
    const next: AttendanceDb = { ...base, shifts: [...base.shifts, nextShift] };
    saveAttendanceDbToStorage(next);
    void syncAttendanceDbToSupabase(base, next);
    act('change', `Shift created: ${name}`, d => d);
    setF({ name: '', start: '09:00', end: '18:00', breakStart: '13:00', breakEnd: '14:00', breakMin: 60, branchId: '' });
    refresh();
  };

  const startEdit = (sh: Shift) => {
    setEditId(sh.id);
    setSf({ name: sh.name, start: sh.start, end: sh.end, breakStart: sh.breakStart, breakEnd: sh.breakEnd, breakMin: sh.breakMin, branchId: sh.branchId ?? '' });
  };

  const saveEdit = () => {
    const base = loadAttendanceDbFromStorage();
    if (!base || !editId) return;
    const name = sf.name.trim();
    if (!name) return;
    const next: AttendanceDb = {
      ...base,
      shifts: base.shifts.map(s => s.id === editId ? { ...s, name, start: sf.start, end: sf.end, breakMin: Math.max(0, Number(sf.breakMin) || 0), breakStart: sf.breakStart, breakEnd: sf.breakEnd, branchId: sf.branchId || undefined } : s),
    };
    saveAttendanceDbToStorage(next);
    void syncAttendanceDbToSupabase(base, next);
    act('change', `Shift updated: ${name}`, d => d);
    setEditId('');
    refresh();
  };

  const remove = (sh: Shift) => {
    const base = loadAttendanceDbFromStorage();
    if (!base) return;
    if (shiftIsReferenced(base, sh.id)) {
      ask({ title: 'Cannot remove shift', text: `${sh.name} is assigned to employees or referenced in shift history. Reassign employees before removing it.`, info: true });
      return;
    }
    if (base.shifts.length <= 1) {
      ask({ title: 'Cannot remove shift', text: 'At least one shift configuration must remain.', info: true });
      return;
    }
    ask({ title: `Remove ${sh.name}?`, text: 'This removes the shift configuration from the centralized shift master.', yes: 'Remove shift', danger: true }, () => {
      const latest = loadAttendanceDbFromStorage();
      if (!latest || shiftIsReferenced(latest, sh.id) || latest.shifts.length <= 1) return;
      const next: AttendanceDb = { ...latest, shifts: latest.shifts.filter(s => s.id !== sh.id) };
      saveAttendanceDbToStorage(next);
      void syncAttendanceDbToSupabase(latest, next);
      act('change', `Shift removed: ${sh.name}`, d => d);
      refresh();
    });
  };

  // tick is used to force refresh after localStorage writes
  void tick;

  return (
    <>
      <Card title="Shift configuration (centralized)">
        <div className="pay-form">
          <Fld label="Shift name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Night" /></Fld>
          <Fld label="Start"><input type="time" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></Fld>
          <Fld label="End"><input type="time" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></Fld>
          <Fld label="Break start"><input type="time" value={f.breakStart} onChange={e => setF({ ...f, breakStart: e.target.value })} /></Fld>
          <Fld label="Break end"><input type="time" value={f.breakEnd} onChange={e => setF({ ...f, breakEnd: e.target.value })} /></Fld>
          <Fld label="Break (min)"><NumIn value={f.breakMin} onChange={n => setF({ ...f, breakMin: n })} /></Fld>
          <Fld label="Branch">
            <select value={f.branchId} onChange={e => setF({ ...f, branchId: e.target.value })}>
              <option value="">All branches</option>
              {(attDb?.branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Fld>
          <button className="primary" disabled={!f.name.trim()} onClick={saveNew}>Add shift</button>
        </div>
        <p className="pay-note">Central source for Attendance &amp; Payroll. Overnight shifts (e.g. 22:00-06:00) are supported.</p>
      </Card>

      {editId && (
        <Card title="Edit shift">
          <div className="pay-form">
            <Fld label="Shift name"><input value={sf.name} onChange={e => setSf({ ...sf, name: e.target.value })} /></Fld>
            <Fld label="Start"><input type="time" value={sf.start} onChange={e => setSf({ ...sf, start: e.target.value })} /></Fld>
            <Fld label="End"><input type="time" value={sf.end} onChange={e => setSf({ ...sf, end: e.target.value })} /></Fld>
            <Fld label="Break start"><input type="time" value={sf.breakStart} onChange={e => setSf({ ...sf, breakStart: e.target.value })} /></Fld>
            <Fld label="Break end"><input type="time" value={sf.breakEnd} onChange={e => setSf({ ...sf, breakEnd: e.target.value })} /></Fld>
            <Fld label="Break (min)"><NumIn value={sf.breakMin} onChange={n => setSf({ ...sf, breakMin: n })} /></Fld>
            <Fld label="Branch">
              <select value={sf.branchId} onChange={e => setSf({ ...sf, branchId: e.target.value })}>
                <option value="">All branches</option>
                {(attDb?.branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Fld>
            <button className="primary" disabled={!sf.name.trim()} onClick={saveEdit}>Save shift</button>
            <button className="mini" onClick={() => setEditId('')}>Cancel</button>
          </div>
        </Card>
      )}

      <Card title="Configured shifts" right={<span className="pay-count">{shifts.length} shifts</span>}>
        <Tbl
          head={['Shift', 'Timing', 'Break timing', 'Break (min)', 'Work hours', 'Branch', 'Assigned', 'Action']}
          rows={shifts.map(sh => {
            const assigned = attDb ? attDb.employees.filter(e => e.shiftId === sh.id).length : 0;
            const span = (function(){ const [shh,sm]=sh.start.split(':').map(Number); const [eh,em]=sh.end.split(':').map(Number); let m=(eh*60+em)-(shh*60+sm); if(m<=0) m+=1440; return Math.max(0,m-(sh.breakMin||0)); })();
            const h=Math.floor(span/60), m=span%60;
            return [
              sh.name,
              `${sh.start} - ${sh.end}`,
              `${sh.breakStart} - ${sh.breakEnd}`,
              sh.breakMin,
              `${h}h ${String(m).padStart(2,'0')}m`,
              branchNameById(sh.branchId),
              assigned,
              <span className="pay-btns" key={sh.id}>
                <button className="mini with-ic" onClick={() => startEdit(sh)}><Icon n="edit" size={14} />Edit</button>
                <button className="mini no" onClick={() => remove(sh)}>Remove</button>
              </span>
            ];
          })}
          empty="No shifts configured."
        />
      </Card>
    </>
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

function PStructure({ db, act, p, rows, locked, go }: V) {
  const setEmp = (e: Employee, patch: Partial<Employee>, what: string) =>
    act('change', `Salary structure changed: ${e.name} ${what}`, d => ({
      ...d,
      employees: d.employees.map(x => (x.id === e.id ? { ...x, ...patch } : x)),
    }));

  const setWork = (r: Row, f: keyof WorkVals, n: number) =>
    act('change', `Salary sheet: ${r.name} ${f} ${r.work[f]} to ${n}`, d => {
      const kk = k(p.id, r.empId);
      const old = d.work[kk];
      const emp = d.employees.find(x => x.id === r.empId);
      const vals: WorkVals = {
        ...(old ? { present: old.present, absent: old.absent, paid: old.paid, hours: old.hours, units: old.units } : ZW),
        [f]: Math.max(0, n),
      };
      if (emp && (f === 'present' || f === 'paid')) {
        vals.absent = autoComputeAbsent(emp.model, vals.present, vals.paid, d.rules, vals.absent);
      }
      return { ...d, work: { ...d.work, [kk]: { ...vals, src: old ? old.src : { ...vals } } } };
    });

  const setAdj = (r: Row, f: 'otHours' | 'bonus' | 'allowance' | 'advance' | 'other', n: number) =>
    act('change', `Salary sheet: ${r.name} ${f} to ${n}`, d => {
      const kk = k(p.id, r.empId);
      const old = d.adj[kk] ?? ZA;
      return { ...d, adj: { ...d.adj, [kk]: { ...old, [f]: Math.max(0, n) } } };
    });

  const att = readAttendance();
  const hasAtt = Boolean(att && hasAttendanceForPeriod(att, p));
  const cn = (n: number) => Math.round(n).toLocaleString('en-IN');
  const ro = (n: number, tip?: string) => <span className="pay-ro" title={tip ?? num(n)}>{cn(n)}</span>;
  const ed = (cellKey: string, val: number, save: (n: number) => void, suffix?: string) => (
    <SheetCellInput key={cellKey} val={val} disabled={locked} suffix={suffix} onSave={save} />
  );
  const tot = (pick: (r: Row) => number) => ro(sumOf(rows, pick), money(sumOf(rows, pick)));

  return (
    <>
      {locked && <Locked p={p} go={go} />}
      <Card title="Salary calculation" right={<span className="pay-count">All amounts in {RS}</span>}>
        <p className="pay-note">
          Type a new value and press Tab or click outside to save it. Gray columns are calculated and read-only. Deduction includes PF/ESI, advance and any other deduction. Finalized periods are locked.
        </p>
        <Tbl
          sheet
          redCols={['Absent', 'PF/ESI', 'Deduction']}
          head={['Employee', 'Rate', 'Present', 'Absent', 'Paid abs.', 'Base', 'OT hrs', 'OT rate', 'Bonus', 'Allowance', 'Gross', 'PF/ESI', 'Advance', 'Deduction', 'Net']}
          empty="No employees match the filters."
          rows={rows.flatMap(r => {
            const e = db.employees.find(x => x.id === r.empId);
            if (!e) return [];
            const div = getDivisorMeta(e, db.rules);
            const shownAbsent = !hasAtt && (e.model === 'monthly' || e.model === 'weekly' || e.model === 'daily') && (r.work.present > 0 || r.work.paid > 0)
              ? autoComputeAbsent(e.model, r.work.present, r.work.paid, db.rules, r.work.absent)
              : r.work.absent;
            const absentTip = hasAtt
              ? `Synced from Attendance (${shownAbsent} absent/unpaid days)`
              : div.divisor > 0 && (r.work.present > 0 || r.work.paid > 0)
                ? `Auto: ${div.divisor} − ${r.work.present} present − ${r.work.paid} paid abs. = ${shownAbsent}`
                : 'Auto-calculated absent days';
            const statPct = getStatutoryPct(e, db.rules);
            const baseTip = e.model === 'monthly'
              ? `(${money(e.rate)} ÷ ${div.divisor}) × min(${r.work.present + r.work.paid}, ${div.divisor}) = ${money(r.base)}`
              : e.model === 'weekly'
                ? `(${money(e.rate)} ÷ ${div.divisor}) × ${r.work.present + r.work.paid} = ${money(r.base)}`
                : e.model === 'daily'
                  ? `${money(e.rate)} × ${r.work.present + r.work.paid} days = ${money(r.base)}`
                  : e.model === 'hourly'
                    ? `${money(e.rate)} × ${r.work.hours} hrs = ${money(r.base)}`
                    : e.model === 'contract'
                      ? `Fixed contract = ${money(r.base)}`
                      : `${money(e.rate)} × ${r.work.units} units = ${money(r.base)}`;
            const grossTip = `Base ${money(r.base)} + OT ${money(r.ot)} (${r.otHours}×${e.otRate}) + Bonus ${money(r.bonus)} + Allowance ${money(r.allowance)} = ${money(r.gross)}`;
            const statTip = statPct > 0 ? `${statPct}% of Base ${money(r.base)} = ${money(r.statutory)}` : 'PF/ESI not applicable';
            const netTip = `Gross ${money(r.gross)} − PF/ESI ${money(r.statutory)} − Advance ${money(r.advance)} − Deduction ${money(r.other)} = ${money(r.net)}`;

            return [[
              <div className="pay-emp2">
                <b>{r.name}</b>
                <small>{MODEL_NAME[r.model]}</small>
                <small>Dept: {e.department?.trim() || DEPARTMENTS[rows.findIndex(x => x.empId === r.empId) % DEPARTMENTS.length]}</small>
              </div>,
              ed(`${p.id}-${r.empId}-rate`, e.rate, n => setEmp(e, { rate: n }, `rate ${money(e.rate)} to ${money(n)}`), RATE_SUFFIX[r.model]),
              ed(`${p.id}-${r.empId}-present`, r.work.present, n => setWork(r, 'present', n)),
              ro(shownAbsent, absentTip),
              ed(`${p.id}-${r.empId}-paid`, r.work.paid, n => setWork(r, 'paid', n)),
              ro(r.base, baseTip),
              ed(`${p.id}-${r.empId}-otHours`, r.otHours, n => setAdj(r, 'otHours', n)),
              ed(`${p.id}-${r.empId}-otRate`, e.otRate, n => setEmp(e, { otRate: n }, `OT rate ${money(e.otRate)} to ${money(n)}`)),
              ed(`${p.id}-${r.empId}-bonus`, r.bonus, n => setAdj(r, 'bonus', n)),
              ed(`${p.id}-${r.empId}-allowance`, r.allowance, n => setAdj(r, 'allowance', n)),
              ro(r.gross, grossTip),
              ro(r.statutory, statTip),
              ed(`${p.id}-${r.empId}-advance`, r.advance, n => setAdj(r, 'advance', n)),
              ed(`${p.id}-${r.empId}-other`, r.other, n => setAdj(r, 'other', n)),
              ro(r.net, netTip),
            ]];
          })}
          foot={rows.length ? ['Total', '', '', '', '', tot(r => r.base), '', '', tot(r => r.bonus), tot(r => r.allowance), tot(r => r.gross), tot(r => r.statutory), tot(r => r.advance), tot(r => r.other), tot(r => r.net)] : undefined}
        />
      </Card>
    </>
  );
}
function PWork({ db, act, p, rows, locked, ask, go }: V) {
  const [sel, setSel] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const row = rows.find(r => r.empId === sel);
  const state = (empId: string) => {
    const w = db.work[k(p.id, empId)];
    if (!w) return 'No data';
    return WORK_FIELDS.some(([f]) => w[f] !== w.src[f]) ? 'Overridden' : 'Synced';
  };
  const doImport = () => {
    const att = readAttendance();
    if (!att) return ask({ title: 'No attendance data found', text: 'Nothing was found in this browser. Open the Attendance module first, then try again.', info: true });
    const res = importWork(db, p, att);
    if (!res.matched) return ask({ title: 'No matching employees', text: 'No employee names match between Payroll and Attendance. The names must be spelled the same in both.', info: true });
    ask({ title: 'Import from Attendance?', text: `${res.matched} employee${res.matched > 1 ? 's match' : ' matches'}. Present, absent, paid absence, hours and approved OT will be synced for them.`, yes: 'Import' },
      () => act('activity', `Attendance imported for ${plabel(p)}: ${res.matched} employees matched`, d => {
        const next = importWork(d, p, att);
        return { ...d, work: next.work, adj: next.adj };
      }));
  };
  const edit = (id: string) => { setSel(id); setReason(''); setErr(''); };
  const save = (v: Record<string, number>) => {
    if (!row) return;
    const old = db.work[k(p.id, row.empId)];
    const vals: WorkVals = { present: v.present ?? 0, absent: v.absent ?? 0, paid: v.paid ?? 0, hours: v.hours ?? 0, units: v.units ?? 0 };
    const diffs = WORK_FIELDS.filter(([f]) => (old ? old[f] : 0) !== vals[f]);
    if (!diffs.length) return setSel('');
    if (old && !reason.trim()) return setErr('Enter a reason for the change.');
    setErr('');
    if (!old) act('activity', `Work data entered: ${row.name} (${diffs.map(([f, l]) => `${l} ${vals[f]}`).join(', ')})`, d => ({ ...d, work: { ...d.work, [k(p.id, row.empId)]: { ...vals, src: { ...vals } } } }));
    else act('override', `Override for ${row.name}: ${diffs.map(([f, l]) => `${l} ${old[f]} to ${vals[f]}`).join(', ')}. Reason: ${reason.trim()}`, d => ({ ...d, work: { ...d.work, [k(p.id, row.empId)]: { ...vals, src: old.src } } }));
    setSel(''); setReason('');
  };
  return (
    <>
      {locked && <Locked p={p} go={go} />}
      <Card title={`Attendance and work for ${plabel(p)}`} right={<button className="mini with-ic" disabled={locked} onClick={doImport}><Icon n="download" size={15} />Import from Attendance</button>}>
        <Tbl head={['Employee', 'Present', 'Absent', 'Paid absence', 'Hours', 'CRM units', 'Source', 'Action']} empty="No employees match the filters."
          rows={rows.map(r => [<Emp name={r.name} code={r.code} />, r.work.present, r.work.absent, r.work.paid, num(r.work.hours), num(r.work.units), <Badge t={state(r.empId)} />,
            <button className="mini with-ic" disabled={locked} onClick={() => edit(r.empId)}><Icon n="edit" size={14} />Edit</button>])} />
      </Card>
      {row && !locked && (
        <EditDrawer key={sel} title={`Work data: ${row.name}`} sub={`${row.code} | ${plabel(p)}`} fields={WORK_FIELDS as [string, string][]} init={{ ...row.work }} onSave={save} onClose={() => setSel('')} error={err}
          extra={db.work[k(p.id, row.empId)] ? <Fld label="Reason for the change (required)"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="Why is this changed?" /></Fld> : null}
          preview={v => {
            const emp = db.employees.find(e => e.id === row.empId);
            const vals: WorkVals = { present: v.present ?? 0, absent: v.absent ?? 0, paid: v.paid ?? 0, hours: v.hours ?? 0, units: v.units ?? 0 };
            const base = emp ? calcRow({ ...db, work: { ...db.work, [k(p.id, row.empId)]: { ...vals, src: vals } } }, p, emp).base : 0;
            return <Preview items={[['Pay model', MODEL_NAME[row.model]], ['Base salary from this work', money(base)]]} />;
          }} />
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
function PReports({ db, rowsFor }: V) {
  const [which, setWhich] = useState<'this' | 'last'>('this');
  const [printing, setPrinting] = useState(false);
  const thisStart = monthRange(todayStr())[0];
  const lastStart = monthRange(addDays(thisStart, -1))[0];
  const label = (ms: string) => dateOf(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const periodFor = (ms: string) => {
    const [a, b] = monthRange(ms);
    return db.periods.find(x => x.start.slice(0, 7) === a.slice(0, 7)) ?? db.periods.find(x => x.start <= b && x.end >= a);
  };
  const ms = which === 'this' ? thisStart : lastStart;
  const p = periodFor(ms);
  const rows = p ? rowsFor(p) : [];
  const t = (f: (r: Row) => number) => sumOf(rows, f);
  const head = ['ID', 'Employee', 'Branch', 'Pay model', 'Present days', 'Base salary', 'Overtime', 'Bonus', 'Allowances', 'Gross salary', 'Deductions', 'Net salary', 'Paid', 'Outstanding'];
  const doPrint = () => { setPrinting(true); setTimeout(() => { window.print(); setPrinting(false); }, 150); };
  return (
    <>
      <div className="pay-toolbar pay-inline spaced">
        <div className="pay-seg" role="group" aria-label="Report month">
          <button className={which === 'this' ? 'on' : ''} onClick={() => setWhich('this')}>This month ({label(thisStart)})</button>
          <button className={which === 'last' ? 'on' : ''} onClick={() => setWhich('last')}>Last month ({label(lastStart)})</button>
        </div>
        {p && (
          <span className="pay-inline">
            <button className="primary with-ic" onClick={() => download(`payroll-register-${p.start}-to-${p.end}.csv`, head,
              rows.map(r => [r.code, r.name, r.branch, MODEL_NAME[r.model], r.work.present, r.base, r.ot, r.bonus, r.allowance, r.gross, r.deductions, r.net, r.paid, r.outstanding]))}><Icon n="download" size={16} />Export CSV</button>
            <button className="mini with-ic" onClick={doPrint}><Icon n="printer" size={16} />Print report</button>
          </span>
        )}
      </div>
      {!p ? (
        <Card title={`${which === 'this' ? 'This month' : 'Last month'} report`}><p className="pay-empty">No payroll period exists for {label(ms)}. Create one in Payroll Period to see its report.</p></Card>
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
            <header><h3>Payroll register - {label(ms)}</h3><span className="pay-mut">Washdoor | {plabel(p)} | {p.status}</span></header>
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
const KIND_NAME: Record<Kind, string> = { activity: 'Payroll activity', override: 'CRM override', change: 'Payroll change' };
const KIND_CLS: Record<Kind, string> = { activity: 'c-attendance', override: 'c-overtime', change: 'c-regularization' };
function PActivity({ db }: V) {
  const [kind, setKind] = useState<Kind | ''>('');
  const [q, setQ] = useState('');
  const n = (x: Kind) => db.logs.filter(l => l.kind === x).length;
  const s = q.trim().toLowerCase();
  const list = db.logs.filter(l => (!kind || l.kind === kind) && (!s || l.text.toLowerCase().includes(s)));
  return (
    <Card title="Activity history" right={<span className="pay-count">{list.length} records</span>}>
      <div className="pay-inline spaced">
        <div className="pay-seg" role="group" aria-label="Filter by type">
          <button className={kind === '' ? 'on' : ''} onClick={() => setKind('')}>All ({db.logs.length})</button>
          {(Object.keys(KIND_NAME) as Kind[]).map(x => <button key={x} className={kind === x ? 'on' : ''} onClick={() => setKind(x)}>{KIND_NAME[x]} ({n(x)})</button>)}
        </div>
        <label className="search"><Icon n="search" size={16} /><input placeholder="Search activity..." value={q} onChange={e => setQ(e.target.value)} /></label>
      </div>
      <Tbl head={['Time', 'Type', 'Details']} empty="No activity matches."
        rows={list.slice(0, 100).map(l => [<div className="pay-time"><b>{new Date(l.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</b><small>{new Date(l.ts).toLocaleTimeString('en-US')}</small></div>, <span className={`pay-cat ${KIND_CLS[l.kind]}`}>{KIND_NAME[l.kind]}</span>, l.text])} />
    </Card>
  );
}

/* ---------- 12. payroll data and settings ---------- */
/* ---------- page ---------- */
const NAV: [string, string, string, string][] = [
  ['dashboard', 'Payroll Dashboard', 'grid', 'Employees, gross salary, net payable, paid and outstanding amounts.'],
  ['periods', 'Payroll Period', 'calendar', 'Choose the payroll dates and finalize the payroll.'],
  ['employees', 'Employee Management', 'users', 'Register employees, assign branches and keep notes.'],
  ['shifts', 'Shift Management', 'clock', 'Create and manage centralized shift configurations.'],
  ['structure', 'Salary Calculation', 'layers', 'Pay models and rates for every employee.'],
  ['work', 'Attendance & Work', 'clock', 'Present, absent and paid absence days with CRM work units.'],
  ['payments', 'Salary Payments', 'card', 'Record full or partial payments and track balances.'],
  ['reports', 'Reports & Export', 'bars', 'This month and last month payroll reports with summary, CSV export and printing.'],
  ['activity', 'Activity History', 'history', 'Payroll changes, CRM overrides and finalization activity.'],
];
const GROUPS: [string, string[]][] = [
  ['Main menu', ['dashboard', 'employees', 'shifts', 'structure', 'reports', 'activity']],
  ['More payroll', ['periods', 'work', 'payments']],
];
const BAR_TABS = ['dashboard', 'employees', 'structure', 'work', 'payments', 'reports'];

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
    if (!hydrated || p.status !== 'Open') return;
    const att = readAttendance();
    if (!att || !hasAttendanceForPeriod(att, p)) return;
    patch(d => {
      const curP = d.periods.find(x => x.id === p.id);
      if (!curP || curP.status !== 'Open') return d;
      const res = syncWorkFromAttendance(d, curP, att, { preserveManualOverrides: true });
      return res.updated > 0 ? { ...d, work: res.work, adj: res.adj } : d;
    });
  }, [hydrated, p.id, p.start, p.end, p.status]);
  const all = rowsOf(db, p);
  const s = q.trim().toLowerCase();
  const keep = (name: string, code: string, br: string) => (!branch || br === branch) && (!s || `${name} ${code}`.toLowerCase().includes(s));
  const v: V = {
    db, act, patch, p, all, locked: p.status === 'Finalized', ask, go,
    rowsFor: per => rowsOf(db, per).filter(r => keep(r.name, r.code, r.branch)),
    rows: all.filter(r => keep(r.name, r.code, r.branch)),
    emps: db.employees.filter(e => keep(e.name, e.code, e.branch)),
  };
  const views: Record<string, ReactNode> = {
    dashboard: <PDashboard {...v} />, periods: <PPeriods {...v} />, employees: <PEmployees {...v} />, shifts: <PShifts {...v} />, structure: <PStructure {...v} />,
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
      <nav className="pay-nav" aria-label="Payroll sections">
        <div className="pay-side-head">
          {!collapsed && (
            <div className="brand">
              <i className="tile"><Icon n="wallet" size={22} /></i>
              <div><b>Payroll</b><small>Manage salaries, deductions, payments and reports.</small></div>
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
        {GROUPS.map(([group, keys]) => (
          <div key={group} className="grp-wrap">
            <span className="grp">{group}</span>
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
                  aria-current={tab === key ? 'page' : undefined}
                >
                  <span className="pay-nav-lbl"><Icon n={n[2]} /><span>{n[1]}</span></span>
                  {key === 'payments' && unpaid > 0 && <em>{unpaid}</em>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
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








