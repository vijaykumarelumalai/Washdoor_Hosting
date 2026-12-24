import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import type { PayrollEmployee, Row } from './payroll.types';
import './payrollFinance.css';

/* ---------- Resizable column header helper ---------- */
function usePfColWidths(storageKey: string) {
  const [widths, setWidths] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [resizingKey, setResizingKey] = useState<string | null>(null);
  const startRef = useRef<{ key: string; x: number; w: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(widths));
    } catch {
      // ignore quota error
    }
  }, [storageKey, widths]);

  useEffect(() => {
    if (!resizingKey) return;
    const onMove = (e: MouseEvent) => {
      const s = startRef.current;
      if (!s) return;
      const next = Math.max(64, Math.round(s.w + (e.clientX - s.x)));
      setWidths(prev => ({ ...prev, [s.key]: next }));
    };
    const onUp = () => {
      startRef.current = null;
      setResizingKey(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingKey]);

  const onStart = (e: ReactMouseEvent<HTMLSpanElement>, key: string) => {
    e.preventDefault();
    e.stopPropagation();
    const th = e.currentTarget.parentElement;
    const w = th ? th.getBoundingClientRect().width : 120;
    startRef.current = { key, x: e.clientX, w };
    setResizingKey(key);
  };

  const resetCol = (key: string) => {
    setWidths(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const thProps = (key: string, className?: string, defaultWidth?: number) => {
    const w = widths[key] ?? defaultWidth;
    return {
      className,
      style: w ? { width: `${w}px`, minWidth: `${w}px` } : undefined,
    };
  };

  const handle = (key: string): ReactNode => (
    <span
      className={`pf-col-resizer${resizingKey === key ? ' is-resizing' : ''}`}
      onMouseDown={e => onStart(e, key)}
      onDoubleClick={() => resetCol(key)}
      title="Drag to resize • Double-click to reset"
      role="separator"
      aria-orientation="vertical"
    />
  );

  return { thProps, handle };
}

/* ---------- Customizable Columns show/hide hook ---------- */
interface PfColDef {
  key: string;
  label: string;
  required?: boolean;
}

function usePfColumns(storageKey: string, defs: PfColDef[]) {
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(hidden));
    } catch {
      // ignore quota error
    }
  }, [storageKey, hidden]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const isVis = (key: string) => {
    const def = defs.find(d => d.key === key);
    if (def?.required) return true;
    return !hidden.includes(key);
  };

  const toggle = (key: string) => {
    const def = defs.find(d => d.key === key);
    if (def?.required) return;
    setHidden(prev => (prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]));
  };

  const reset = () => setHidden([]);
  const visibleCount = defs.filter(d => isVis(d.key)).length;

  const control: ReactNode = (
    <div className="pf-cols-wrap" ref={wrapRef}>
      <button type="button" className="pf-cols-btn" onClick={() => setOpen(v => !v)} aria-expanded={open}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="6" height="16" rx="1" />
          <rect x="10" y="4" width="4" height="16" rx="1" />
          <rect x="15" y="4" width="6" height="16" rx="1" />
        </svg>
        <span>Columns</span>
        <span className="pf-cols-count">{visibleCount}</span>
        <span style={{ fontSize: 10, opacity: 0.7 }}>▾</span>
      </button>
      {open && (
        <div className="pf-cols-menu" role="menu">
          <div className="pf-cols-menu-head">
            <span>Customize columns</span>
            <button type="button" className="pf-cols-reset" onClick={reset}>Reset</button>
          </div>
          <div className="pf-cols-list">
            {defs.map(d => {
              const checked = isVis(d.key);
              return (
                <label key={d.key} className={`pf-cols-item${d.required ? ' is-req' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={Boolean(d.required)}
                    onChange={() => toggle(d.key)}
                  />
                  <span>{d.label}</span>
                  {d.required && <small style={{ marginLeft: 'auto', fontSize: 10, color: '#94a3b8' }}>Fixed</small>}
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  return { isVis, control, visibleCount };
}

export type FinanceRole = 'Admin' | 'Store Incharge';
export type RecoveryPlan = 'Fixed monthly' | 'Custom monthly' | 'One-time' | 'Manual only';
export type PayMethod = 'Cash' | 'UPI' | 'Bank Transfer';

export interface AdvanceRecord {
  id: string;
  empId: string;
  empCode: string;
  empName: string;
  original: number;
  issueDate: string;
  method: PayMethod;
  plan: RecoveryPlan;
  monthlyRecovery: number;
  ref: string;
  remarks: string;
}

export interface RepaymentRecord {
  id: string;
  advId: string;
  empId: string;
  empName: string;
  type: 'Direct Repayment' | 'Salary Recovery';
  amount: number;
  method: string;
  date: string;
  ref: string;
  receivedBy: string;
  approvedBy: string;
  remarks: string;
  status: 'Approved' | 'Pending' | 'Posted' | 'Reversed';
}

export interface OtherDeductionRecord {
  id: string;
  empId: string;
  empName: string;
  periodLabel: string;
  amount: number;
  reason: string;
  date: string;
  recordedBy: string;
  status: 'Verified' | 'Reversed';
}

export interface StatutoryConfig {
  pfEmpPct: number;
  pfEmplrPct: number;
  pfCeiling: number;
  esiEmpPct: number;
  esiEmplrPct: number;
  esiLimit: number;
}

export interface PfPaymentHistory {
  month: string;
  type: 'PF (EPF)' | 'ESI';
  ref: string;
  empShare: number;
  emplrShare: number;
  date: string;
  status: string;
}

export interface FinanceAuditLog {
  ts: string;
  empId: string;
  advId: string;
  type: string;
  amount: number;
  method: string;
  ref: string;
  date: string;
  createdBy: string;
  approvedBy: string;
  remarks: string;
  status: string;
}

interface FinanceStoreData {
  role: FinanceRole;
  statutory: StatutoryConfig;
  advances: AdvanceRecord[];
  repayments: RepaymentRecord[];
  otherDeductions: OtherDeductionRecord[];
  pfHistory: PfPaymentHistory[];
  logs: FinanceAuditLog[];
}

const STORAGE_KEY = 'washdoor_payroll_finance_static_v1';
const RS = '\u20B9';
const money = (n: number) => `${RS}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const todayIso = () => new Date().toISOString().slice(0, 10);
const nowTs = () => {
  const d = new Date();
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} · ${d.toTimeString().slice(0, 5)}`;
};

function seedData(emps: PayrollEmployee[]): FinanceStoreData {
  const e1 = emps[0] ?? { id: 'EMP001', code: 'EMP001', name: 'Jeeva' };
  const e2 = emps[1] ?? { id: 'EMP002', code: 'EMP002', name: 'Pavann' };
  return {
    role: 'Admin',
    statutory: {
      pfEmpPct: 12,
      pfEmplrPct: 12,
      pfCeiling: 15000,
      esiEmpPct: 0.75,
      esiEmplrPct: 3.25,
      esiLimit: 21000,
    },
    advances: [
      {
        id: 'ADV-0001',
        empId: e1.id,
        empCode: e1.code,
        empName: e1.name,
        original: 50000,
        issueDate: '2026-10-15',
        method: 'Cash',
        plan: 'Fixed monthly',
        monthlyRecovery: 10000,
        ref: 'CASH-1015',
        remarks: 'Family medical advance',
      },
      {
        id: 'ADV-0002',
        empId: e2.id,
        empCode: e2.code,
        empName: e2.name,
        original: 20000,
        issueDate: '2026-11-20',
        method: 'Bank Transfer',
        plan: 'Fixed monthly',
        monthlyRecovery: 5000,
        ref: 'NEFT-88441',
        remarks: 'House deposit advance',
      },
    ],
    repayments: [
      {
        id: 'REP-0001',
        advId: 'ADV-0001',
        empId: e1.id,
        empName: e1.name,
        type: 'Salary Recovery',
        amount: 10000,
        method: 'Payroll',
        date: '2026-11-30',
        ref: 'PAY-NOV26',
        receivedBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: 'Monthly salary recovery',
        status: 'Posted',
      },
      {
        id: 'REP-0002',
        advId: 'ADV-0001',
        empId: e1.id,
        empName: e1.name,
        type: 'Direct Repayment',
        amount: 5000,
        method: 'UPI',
        date: '2026-12-10',
        ref: 'UPI-987654',
        receivedBy: 'Store Incharge',
        approvedBy: 'Admin / Owner',
        remarks: 'Direct UPI repayment received at store',
        status: 'Approved',
      },
    ],
    otherDeductions: [],
    pfHistory: [
      { month: 'November 2026', type: 'PF (EPF)', ref: 'ECR-NOV26-101', empShare: 3000, emplrShare: 3000, date: '2026-12-12', status: 'Paid' },
      { month: 'November 2026', type: 'ESI', ref: 'ESI-NOV26-204', empShare: 315, emplrShare: 1365, date: '2026-12-14', status: 'Paid' },
    ],
    logs: [
      {
        ts: '10 Dec 2026 · 11:20',
        empId: e1.code,
        advId: 'ADV-0001',
        type: 'Direct Repayment',
        amount: 5000,
        method: 'UPI',
        ref: 'UPI-987654',
        date: '2026-12-10',
        createdBy: 'Store Incharge',
        approvedBy: 'Admin / Owner',
        remarks: 'Direct UPI repayment received at store',
        status: 'Approved',
      },
      {
        ts: '30 Nov 2026 · 18:10',
        empId: e1.code,
        advId: 'ADV-0001',
        type: 'Salary Recovery',
        amount: 10000,
        method: 'Payroll',
        ref: 'PAY-NOV26',
        date: '2026-11-30',
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: 'Monthly salary recovery',
        status: 'Posted',
      },
      {
        ts: '20 Nov 2026 · 15:30',
        empId: e2.code,
        advId: 'ADV-0002',
        type: 'Advance Issued',
        amount: 20000,
        method: 'Bank Transfer',
        ref: 'NEFT-88441',
        date: '2026-11-20',
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: 'House deposit advance',
        status: 'Posted',
      },
      {
        ts: '15 Oct 2026 · 10:15',
        empId: e1.code,
        advId: 'ADV-0001',
        type: 'Advance Issued',
        amount: 50000,
        method: 'Cash',
        ref: 'CASH-1015',
        date: '2026-10-15',
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: 'Family medical advance',
        status: 'Posted',
      },
    ],
  };
}

function nextSeqId(prefix: string, ids: string[]): string {
  const maxNum = ids.reduce((m, itemId) => {
    const n = parseInt(itemId.replace(/\D+/g, ''), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

function loadStore(emps: PayrollEmployee[]): FinanceStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceStoreData> | null;
      if (
        parsed &&
        parsed.statutory &&
        Array.isArray(parsed.advances) &&
        Array.isArray(parsed.repayments) &&
        Array.isArray(parsed.otherDeductions) &&
        Array.isArray(parsed.pfHistory) &&
        Array.isArray(parsed.logs)
      ) {
        return parsed as FinanceStoreData;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return seedData(emps);
}

export function usePayrollFinanceStore(employees: PayrollEmployee[]) {
  const [data, setData] = useState<FinanceStoreData>(() => loadStore(employees));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota error
    }
  }, [data]);

  const setRole = (role: FinanceRole) => setData(prev => ({ ...prev, role }));

  const getAdvBalance = (adv: AdvanceRecord) => {
    const recovered = data.repayments
      .filter(r => r.advId === adv.id && r.status !== 'Reversed')
      .reduce((s, r) => s + r.amount, 0);
    return {
      recovered: Math.round(recovered * 100) / 100,
      balance: Math.max(0, Math.round((adv.original - recovered) * 100) / 100),
    };
  };

  const addAdvance = (adv: Omit<AdvanceRecord, 'id'>) => {
    setData(prev => {
      const id = nextSeqId('ADV', prev.advances.map(a => a.id));
      const record: AdvanceRecord = { ...adv, id };
      const log: FinanceAuditLog = {
        ts: nowTs(),
        empId: adv.empCode || adv.empId,
        advId: id,
        type: 'Advance Issued',
        amount: adv.original,
        method: adv.method,
        ref: adv.ref,
        date: adv.issueDate,
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: adv.remarks,
        status: 'Posted',
      };
      return { ...prev, advances: [record, ...prev.advances], logs: [log, ...prev.logs] };
    });
  };

  const addRepayment = (rep: Omit<RepaymentRecord, 'id'>) => {
    setData(prev => {
      const id = nextSeqId('REP', prev.repayments.map(r => r.id));
      const record: RepaymentRecord = { ...rep, id };
      const log: FinanceAuditLog = {
        ts: nowTs(),
        empId: rep.empId,
        advId: rep.advId,
        type: rep.type,
        amount: rep.amount,
        method: rep.method,
        ref: rep.ref,
        date: rep.date,
        createdBy: rep.receivedBy,
        approvedBy: rep.approvedBy,
        remarks: rep.remarks,
        status: rep.status,
      };
      return { ...prev, repayments: [record, ...prev.repayments], logs: [log, ...prev.logs] };
    });
  };

  const approveRepayment = (repId: string) => {
    setData(prev => {
      const target = prev.repayments.find(r => r.id === repId);
      if (!target) return prev;
      const repayments = prev.repayments.map(r =>
        r.id === repId ? { ...r, status: 'Approved' as const, approvedBy: 'Admin / Owner' } : r
      );
      const log: FinanceAuditLog = {
        ts: nowTs(),
        empId: target.empId,
        advId: target.advId,
        type: 'Approval',
        amount: target.amount,
        method: target.method,
        ref: target.ref,
        date: todayIso(),
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: `Approved ${target.id}`,
        status: 'Approved',
      };
      return { ...prev, repayments, logs: [log, ...prev.logs] };
    });
  };

  const reverseRepayment = (repId: string, reason: string) => {
    setData(prev => {
      const target = prev.repayments.find(r => r.id === repId);
      if (!target || target.status === 'Reversed') return prev;
      const repayments = prev.repayments.map(r =>
        r.id === repId ? { ...r, status: 'Reversed' as const } : r
      );
      const log: FinanceAuditLog = {
        ts: nowTs(),
        empId: target.empId,
        advId: target.advId,
        type: 'Reversal',
        amount: -target.amount,
        method: target.method,
        ref: target.ref,
        date: todayIso(),
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: `Reversal of ${target.id}: ${reason}`,
        status: 'Reversed',
      };
      return { ...prev, repayments, logs: [log, ...prev.logs] };
    });
  };

  const saveStatutory = (statutory: StatutoryConfig) => {
    setData(prev => ({
      ...prev,
      statutory,
      logs: [
        {
          ts: nowTs(),
          empId: '-',
          advId: '-',
          type: 'Policy Update',
          amount: 0,
          method: 'System',
          ref: 'STAT-CFG',
          date: todayIso(),
          createdBy: 'Admin / Owner',
          approvedBy: 'Admin / Owner',
          remarks: `Updated PF (${statutory.pfEmpPct}%/${statutory.pfEmplrPct}%) & ESI (${statutory.esiEmpPct}%/${statutory.esiEmplrPct}%)`,
          status: 'Updated',
        },
        ...prev.logs,
      ],
    }));
  };

  const addOtherDeduction = (item: Omit<OtherDeductionRecord, 'id'>) => {
    setData(prev => {
      const id = nextSeqId('DED', prev.otherDeductions.map(d => d.id));
      const record: OtherDeductionRecord = { ...item, id };
      const log: FinanceAuditLog = {
        ts: nowTs(),
        empId: item.empId,
        advId: '-',
        type: 'Other Deduction',
        amount: item.amount,
        method: 'Payroll',
        ref: id,
        date: item.date,
        createdBy: item.recordedBy,
        approvedBy: 'Admin / Owner',
        remarks: item.reason,
        status: item.status,
      };
      return { ...prev, otherDeductions: [record, ...prev.otherDeductions], logs: [log, ...prev.logs] };
    });
  };

  const deleteAdvance = (advId: string) => {
    setData(prev => {
      const target = prev.advances.find(a => a.id === advId);
      if (!target) return prev;
      const log: FinanceAuditLog = {
        ts: nowTs(),
        empId: target.empCode || target.empId,
        advId: target.id,
        type: 'Advance Deleted',
        amount: -target.original,
        method: target.method,
        ref: target.ref,
        date: todayIso(),
        createdBy: 'Admin / Owner',
        approvedBy: 'Admin / Owner',
        remarks: `Deleted advance ${target.id} (${target.empName})`,
        status: 'Deleted',
      };
      return {
        ...prev,
        advances: prev.advances.filter(a => a.id !== advId),
        repayments: prev.repayments.filter(r => r.advId !== advId),
        logs: [log, ...prev.logs],
      };
    });
  };

  const getEmployeeAdvanceInfo = (empId: string, empCode?: string) => {
    const codeNorm = (empCode || '').trim().toLowerCase();
    const idNorm = (empId || '').trim().toLowerCase();
    const matching = data.advances.filter(a => {
      const aId = (a.empId || '').trim().toLowerCase();
      const aCode = (a.empCode || '').trim().toLowerCase();
      return (idNorm && (aId === idNorm || aCode === idNorm)) || (codeNorm && (aCode === codeNorm || aId === codeNorm));
    });
    let monthlyRecovery = 0;
    let totalBalance = 0;
    const activeIds: string[] = [];
    matching.forEach(a => {
      const { balance } = getAdvBalance(a);
      if (balance <= 0) return;
      totalBalance += balance;
      activeIds.push(a.id);
      if (a.plan === 'Manual only') return;
      const planned = a.plan === 'One-time' ? balance : Math.max(0, a.monthlyRecovery);
      monthlyRecovery += Math.min(planned, balance);
    });
    return {
      monthlyRecovery: Math.round(monthlyRecovery * 100) / 100,
      totalBalance: Math.round(totalBalance * 100) / 100,
      activeIds,
    };
  };

  const getEmployeeOtherDeductions = (empId: string, empCode?: string) => {
    const codeNorm = (empCode || '').trim().toLowerCase();
    const idNorm = (empId || '').trim().toLowerCase();
    return data.otherDeductions
      .filter(d => d.status !== 'Reversed')
      .filter(d => {
        const dId = (d.empId || '').trim().toLowerCase();
        return (idNorm && dId === idNorm) || (codeNorm && dId === codeNorm);
      })
      .reduce((s, d) => s + Number(d.amount || 0), 0);
  };

  const getStatutoryForGross = (gross: number) => {
    const cfg = data.statutory;
    const pfWage = cfg.pfCeiling > 0 ? Math.min(gross, cfg.pfCeiling) : gross;
    const pfEmp = Math.round((pfWage * cfg.pfEmpPct) / 100);
    const pfEmplr = Math.round((pfWage * cfg.pfEmplrPct) / 100);
    const esiElig = cfg.esiLimit <= 0 || gross <= cfg.esiLimit;
    const esiWage = esiElig ? gross : 0;
    const esiEmp = esiElig ? Math.round((esiWage * cfg.esiEmpPct) / 100) : 0;
    const esiEmplr = esiElig ? Math.round((esiWage * cfg.esiEmplrPct) / 100) : 0;
    return { pfWage, pfEmp, pfEmplr, esiWage, esiEmp, esiEmplr };
  };

  const resetDemo = () => setData(seedData(employees));

  return {
    data,
    isAdmin: data.role === 'Admin',
    setRole,
    getAdvBalance,
    getEmployeeAdvanceInfo,
    getEmployeeOtherDeductions,
    getStatutoryForGross,
    addAdvance,
    deleteAdvance,
    addRepayment,
    approveRepayment,
    reverseRepayment,
    saveStatutory,
    addOtherDeduction,
    resetDemo,
  };
}

export type PayrollFinanceStore = ReturnType<typeof usePayrollFinanceStore>;

export const SALARY_SUB_TABS: { id: string; label: string; adminOnly?: boolean }[] = [
  { id: 'sheet', label: 'Salary Calculation' },
  { id: 'advances', label: 'Employee Advances' },
  { id: 'repayments', label: 'Advance Repayments' },
  { id: 'pfesi', label: 'PF / ESI', adminOnly: true },
  { id: 'deductions', label: 'Deduction Ledger' },
  { id: 'advlogs', label: 'Audit Logs' },
];

const TAB_ICONS: Record<string, string> = {
  sheet: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  advances: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 14h2"/>',
  repayments: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  pfesi: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  deductions: '<path d="M3 7l6 6 4-4 8 8M15 17h6v-6"/>',
  advlogs: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
};

export function SalarySubTabsBar({
  active,
  onChange,
}: {
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="pf-subtabs" role="tablist" aria-label="Salary and employee finance views">
      {SALARY_SUB_TABS.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          className={`pf-subtab${active === t.id ? ' is-active' : ''}`}
          onClick={() => onChange(t.id)}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: TAB_ICONS[t.id] ?? '' }}
          />
          <span>{t.label}</span>
          {t.adminOnly && <span className="pf-lock">Admin</span>}
        </button>
      ))}
    </div>
  );
}

export function PayrollFinanceRoleBar({
  store,
  notify,
}: {
  store: PayrollFinanceStore;
  notify: (msg: string) => void;
}) {
  return (
    <div className="pf-role-bar">
      <div className="pf-role-left">
        <span className="pf-static-pill">Static Mode (No API / SQL)</span>
        <span>
          Access role:{' '}
          <strong style={{ color: store.isAdmin ? '#128453' : '#a96312' }}>
            {store.isAdmin ? 'Admin / Owner — Full Payroll Access' : 'Store Incharge — Limited Access'}
          </strong>
        </span>
      </div>
      <div className="pf-role-right">
        <select
          className="pf-role-select"
          aria-label="Preview access role"
          value={store.data.role}
          onChange={e => {
            const next = e.target.value as FinanceRole;
            store.setRole(next);
            notify(`Switched preview role to ${next}`);
          }}
        >
          <option value="Admin">Admin / Owner</option>
          <option value="Store Incharge">Store Incharge</option>
        </select>
        <button
          type="button"
          className="pf-btn sm"
          onClick={() => {
            store.resetDemo();
            notify('Static payroll finance demo data reset.');
          }}
        >
          Reset Demo
        </button>
      </div>
    </div>
  );
}

export function EmployeeAdvancesPanel({
  store,
  employees,
  notify,
}: {
  store: PayrollFinanceStore;
  employees: PayrollEmployee[];
  notify: (msg: string) => void;
}) {
  const empList = useMemo(
    () =>
      employees.length > 0
        ? employees
        : [
            { id: 'EMP001', code: 'EMP001', name: 'Jeeva' } as PayrollEmployee,
            { id: 'EMP002', code: 'EMP002', name: 'Pavann' } as PayrollEmployee,
          ],
    [employees]
  );

  const [empId, setEmpId] = useState(empList[0]?.id ?? '');
  useEffect(() => {
    if (empList.length > 0 && !empList.some(e => e.id === empId)) {
      setEmpId(empList[0].id);
    }
  }, [empList, empId]);
  const [amount, setAmount] = useState('50000');
  const [issueDate, setIssueDate] = useState(todayIso());
  const [method, setMethod] = useState<PayMethod>('Cash');
  const [plan, setPlan] = useState<RecoveryPlan>('Fixed monthly');
  const [monthly, setMonthly] = useState('10000');
  const [ref, setRef] = useState('');
  const [remarks, setRemarks] = useState('');
  const [selectedAdvId, setSelectedAdvId] = useState<string | null>(null);
  const cols = usePfColWidths('washdoor_pf_adv_col_widths');
  const advColVis = usePfColumns('washdoor_pf_adv_cols', [
    { key: 'id', label: 'Advance ID', required: true },
    { key: 'emp', label: 'Employee', required: true },
    { key: 'orig', label: 'Original' },
    { key: 'rec', label: 'Recovered' },
    { key: 'bal', label: 'Balance' },
    { key: 'plan', label: 'Plan' },
    { key: 'prog', label: 'Progress' },
    { key: 'status', label: 'Status' },
    { key: 'action', label: 'Action', required: true },
  ]);
  const numericAmount = Math.max(0, Number(amount) || 0);
  const numericMonthly = plan === 'Manual only' ? 0 : plan === 'One-time' ? numericAmount : Math.max(0, Number(monthly) || 0);
  const estMonths = numericMonthly > 0 ? Math.ceil(numericAmount / numericMonthly) : 0;

  const enriched = store.data.advances.map(a => {
    const b = store.getAdvBalance(a);
    return { ...a, ...b, status: b.balance <= 0 ? 'Settled' : 'Active' };
  });

  const totals = enriched.reduce(
    (s, a) => ({
      issued: s.issued + a.original,
      recovered: s.recovered + a.recovered,
      balance: s.balance + a.balance,
      active: s.active + (a.balance > 0 ? 1 : 0),
    }),
    { issued: 0, recovered: 0, balance: 0, active: 0 }
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!store.isAdmin) return;
    const emp = empList.find(x => x.id === empId) ?? empList[0];
    const amt = Number(amount) || 0;
    if (!emp || amt <= 0) {
      notify('Enter a valid advance amount.');
      return;
    }
    const monthlyRecovery =
      plan === 'Manual only' ? 0 : plan === 'One-time' ? amt : Math.max(0, Number(monthly) || 0);
    store.addAdvance({
      empId: emp.id,
      empCode: emp.code,
      empName: emp.name,
      original: amt,
      issueDate: issueDate || todayIso(),
      method,
      plan,
      monthlyRecovery,
      ref: ref.trim() || `${method.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`,
      remarks: remarks.trim() || 'Employee advance issued',
    });
    setRef('');
    setRemarks('');
    notify(`Issued advance of ${money(amt)} to ${emp.name}.`);
  };

  const modalAdv = selectedAdvId ? store.data.advances.find(a => a.id === selectedAdvId) : null;

  return (
    <>
      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Employee Advance Management</h3>
            <p className="pf-sub">Separate employee advance register with monthly recovery plans and live balances.</p>
          </div>
          <span className="pf-pill">Separate Advance Ledger</span>
        </div>
        <div className="pf-grid">
          <div className="pf-metric"><small>Total Advance Issued</small><b>{money(totals.issued)}</b></div>
          <div className="pf-metric"><small>Total Recovered</small><b className="green">{money(totals.recovered)}</b></div>
          <div className="pf-metric"><small>Outstanding Balance</small><b className="amber">{money(totals.balance)}</b></div>
          <div className="pf-metric"><small>Active Advances</small><b>{totals.active}</b></div>
        </div>
      </div>

      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Issue Advance</h3>
            <p className="pf-sub">Assign an employee advance with a clear recovery schedule.</p>
          </div>
        </div>
        {!store.isAdmin ? (
          <div className="pf-restricted">
            <strong>Admin Only</strong>
            Store Incharge can view permitted advances, but cannot issue new advances.
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="pf-horiz-grid">
              <div className="pf-form-card">
                <div className="pf-form-card-title">1. Employee &amp; Amount</div>
                <div className="pf-field">
                  <label>Employee *</label>
                  <select value={empId} onChange={e => setEmpId(e.target.value)}>
                    {empList.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.name} ({emp.code})</option>
                    ))}
                  </select>
                </div>
                <div className="pf-formgrid">
                  <div className="pf-field">
                    <label>Amount ({RS}) *</label>
                    <input type="number" min="100" step="100" value={amount} onChange={e => setAmount(e.target.value)} required />
                  </div>
                  <div className="pf-field">
                    <label>Issue Date *</label>
                    <input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} required />
                  </div>
                </div>
              </div>

              <div className="pf-form-card">
                <div className="pf-form-card-title">2. Payment &amp; Recovery Plan</div>
                <div className="pf-formgrid">
                  <div className="pf-field">
                    <label>Payment Method</label>
                    <select value={method} onChange={e => setMethod(e.target.value as PayMethod)}>
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div className="pf-field">
                    <label>Recovery Plan</label>
                    <select value={plan} onChange={e => setPlan(e.target.value as RecoveryPlan)}>
                      <option value="Fixed monthly">Fixed monthly</option>
                      <option value="Custom monthly">Custom monthly</option>
                      <option value="One-time">One-time</option>
                      <option value="Manual only">Manual only</option>
                    </select>
                  </div>
                </div>
                {plan !== 'Manual only' && plan !== 'One-time' && (
                  <div className="pf-field">
                    <label>Monthly Recovery Amount ({RS})</label>
                    <input type="number" min="0" step="100" value={monthly} onChange={e => setMonthly(e.target.value)} />
                  </div>
                )}
              </div>

              <div className="pf-form-card">
                <div className="pf-form-card-title">3. Reference &amp; Remarks</div>
                <div className="pf-field">
                  <label>Reference</label>
                  <input placeholder="UPI / Bank / Cash ref" value={ref} onChange={e => setRef(e.target.value)} />
                </div>
                <div className="pf-field">
                  <label>Remarks</label>
                  <textarea rows={2} placeholder="Optional note" value={remarks} onChange={e => setRemarks(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="pf-horiz-foot">
              <div className="pf-horiz-stats">
                <div className="pf-horiz-stat">
                  <small>Advance Total</small>
                  <strong>{money(numericAmount)}</strong>
                </div>
                <div className="pf-horiz-stat">
                  <small>Recovery Schedule</small>
                  <strong>{plan === 'Manual only' ? 'Manual only' : plan === 'One-time' ? 'One-time' : `${money(numericMonthly)} / mo`}</strong>
                </div>
                {estMonths > 0 && plan !== 'One-time' && (
                  <div className="pf-horiz-stat">
                    <small>Est. Payoff</small>
                    <strong>{estMonths} {estMonths === 1 ? 'month' : 'months'}</strong>
                  </div>
                )}
              </div>
              <button type="submit" className="pf-btn primary" style={{ minWidth: 180 }}>Create Advance</button>
            </div>
          </form>
        )}
      </div>

      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Advance Register</h3>
            <p className="pf-sub">Drag column edges to resize; double-click a column edge to reset width.</p>
          </div>
          {advColVis.control}
        </div>
        <div className="pf-scroll">
          <table className="pf-table">
            <thead>
              <tr>
                {advColVis.isVis('id') && <th {...cols.thProps('id', undefined, 125)}>Advance ID{cols.handle('id')}</th>}
                {advColVis.isVis('emp') && <th {...cols.thProps('emp', undefined, 185)}>Employee{cols.handle('emp')}</th>}
                {advColVis.isVis('orig') && <th {...cols.thProps('orig', 'num', 110)}>Original{cols.handle('orig')}</th>}
                {advColVis.isVis('rec') && <th {...cols.thProps('rec', 'num', 110)}>Recovered{cols.handle('rec')}</th>}
                {advColVis.isVis('bal') && <th {...cols.thProps('bal', 'num', 110)}>Balance{cols.handle('bal')}</th>}
                {advColVis.isVis('plan') && <th {...cols.thProps('plan', undefined, 115)}>Plan{cols.handle('plan')}</th>}
                {advColVis.isVis('prog') && <th {...cols.thProps('prog', undefined, 130)}>Progress{cols.handle('prog')}</th>}
                {advColVis.isVis('status') && <th {...cols.thProps('status', undefined, 95)}>Status{cols.handle('status')}</th>}
                {advColVis.isVis('action') && <th {...cols.thProps('action', undefined, 140)}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {enriched.map(a => {
                const pct = a.original > 0 ? Math.min(100, Math.round((a.recovered / a.original) * 100)) : 0;
                return (
                  <tr key={a.id}>
                    {advColVis.isVis('id') && <td><strong>{a.id}</strong><small>{a.issueDate}</small></td>}
                    {advColVis.isVis('emp') && <td><strong>{a.empName}</strong><small>{a.empCode} · {a.method}</small></td>}
                    {advColVis.isVis('orig') && <td className="num">{money(a.original)}</td>}
                    {advColVis.isVis('rec') && <td className="num" style={{ color: '#128453' }}>{money(a.recovered)}</td>}
                    {advColVis.isVis('bal') && <td className="num" style={{ color: '#a96312', fontWeight: 700 }}>{money(a.balance)}</td>}
                    {advColVis.isVis('plan') && <td>{a.plan === 'Manual only' ? 'Manual' : a.plan === 'One-time' ? 'One-time' : `${money(a.monthlyRecovery)}/mo`}</td>}
                    {advColVis.isVis('prog') && <td>
                      <div className="pf-prog-wrap">
                        <div className="pf-progress"><span style={{ width: `${pct}%` }} /></div>
                        <span className="pf-prog-pct">{pct}%</span>
                      </div>
                    </td>}
                    {advColVis.isVis('status') && <td><span className={`pf-pill ${a.status === 'Settled' ? 'green' : 'amber'}`}>{a.status}</span></td>}
                    {advColVis.isVis('action') && <td>
                      <div className="pf-row">
                        <button type="button" className="pf-btn sm" onClick={() => setSelectedAdvId(a.id)}>View</button>
                        {store.isAdmin && (
                          <button
                            type="button"
                            className="pf-btn sm danger"
                            onClick={() => {
                              if (!window.confirm(`Delete advance ${a.id} (${a.empName} · ${money(a.original)})?`)) return;
                              if (selectedAdvId === a.id) setSelectedAdvId(null);
                              store.deleteAdvance(a.id);
                              notify(`Deleted advance ${a.id}.`);
                            }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {modalAdv && (() => {
        const { recovered, balance } = store.getAdvBalance(modalAdv);
        const txns = store.data.repayments.filter(r => r.advId === modalAdv.id);
        return (
          <div className="pf-modal-back" onClick={() => setSelectedAdvId(null)}>
            <div className="pf-modal" onClick={e => e.stopPropagation()}>
              <div className="pf-card-head">
                <div>
                  <h3>{modalAdv.id} · {modalAdv.empName}</h3>
                  <p className="pf-sub">Issued {modalAdv.issueDate} via {modalAdv.method} · {modalAdv.plan}</p>
                </div>
                <button type="button" className="pf-btn sm" onClick={() => setSelectedAdvId(null)}>Close</button>
              </div>
              <div className="pf-grid">
                <div className="pf-metric"><small>Original</small><b>{money(modalAdv.original)}</b></div>
                <div className="pf-metric"><small>Recovered</small><b className="green">{money(recovered)}</b></div>
                <div className="pf-metric"><small>Balance</small><b className="amber">{money(balance)}</b></div>
                <div className="pf-metric"><small>Monthly Plan</small><b>{money(modalAdv.monthlyRecovery)}</b></div>
              </div>
              <div className="pf-scroll">
                <table className="pf-table" style={{ minWidth: 520 }}>
                  <thead>
                    <tr><th>Date</th><th>Type</th><th className="num">Amount</th><th>Method</th><th>Ref</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{modalAdv.issueDate}</td>
                      <td><span className="pf-pill">Advance Issued</span></td>
                      <td className="num">{money(modalAdv.original)}</td>
                      <td>{modalAdv.method}</td>
                      <td>{modalAdv.ref}</td>
                      <td><span className="pf-pill green">Posted</span></td>
                    </tr>
                    {txns.map(r => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td><span className={`pf-pill ${r.type === 'Direct Repayment' ? 'green' : 'purple'}`}>{r.type}</span></td>
                        <td className="num">{money(r.amount)}</td>
                        <td>{r.method}</td>
                        <td>{r.ref}</td>
                        <td><span className={`pf-pill ${r.status === 'Reversed' ? 'red' : 'green'}`}>{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

export function AdvanceRepaymentsPanel({
  store,
  notify,
}: {
  store: PayrollFinanceStore;
  notify: (msg: string) => void;
}) {
  const activeAdvances = store.data.advances.filter(a => store.getAdvBalance(a).balance > 0);
  const [advId, setAdvId] = useState(activeAdvances[0]?.id ?? '');
  const [amt, setAmt] = useState('5000');
  const [date, setDate] = useState(todayIso());
  const [mode, setMode] = useState<PayMethod>('UPI');
  const [ref, setRef] = useState('');
  const [receivedBy, setReceivedBy] = useState(store.isAdmin ? 'Admin / Owner' : 'Store Incharge');
  const [remarks, setRemarks] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const repCols = usePfColWidths('washdoor_pf_rep_col_widths');
  const repColVis = usePfColumns('washdoor_pf_rep_cols', [
    { key: 'date', label: 'Date', required: true },
    { key: 'emp', label: 'Employee', required: true },
    { key: 'type', label: 'Type' },
    { key: 'amt', label: 'Amount' },
    { key: 'method', label: 'Method' },
    { key: 'ref', label: 'Ref' },
    { key: 'by', label: 'Received By' },
    { key: 'status', label: 'Status' },
    { key: 'action', label: 'Action', required: true },
  ]);

  useEffect(() => {
    setReceivedBy(store.isAdmin ? 'Admin / Owner' : 'Store Incharge');
  }, [store.isAdmin]);

  useEffect(() => {
    if (!activeAdvances.some(a => a.id === advId)) {
      setAdvId(activeAdvances[0]?.id ?? '');
    }
  }, [activeAdvances, advId]);

  const selectedAdv = store.data.advances.find(a => a.id === advId) ?? activeAdvances[0];
  const balInfo = selectedAdv ? store.getAdvBalance(selectedAdv) : { balance: 0, recovered: 0 };
  const numericAmt = Math.max(0, Number(amt) || 0);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAdv) {
      notify('No active advance selected.');
      return;
    }
    if (numericAmt <= 0 || numericAmt > balInfo.balance) {
      notify(`Enter an amount between ${RS}1 and ${money(balInfo.balance)}.`);
      return;
    }
    const status = store.isAdmin ? 'Approved' : 'Pending';
    store.addRepayment({
      advId: selectedAdv.id,
      empId: selectedAdv.empCode || selectedAdv.empId,
      empName: selectedAdv.empName,
      type: 'Direct Repayment',
      amount: numericAmt,
      method: mode,
      date: date || todayIso(),
      ref: ref.trim() || (mode === 'Cash' ? `CASH-${Date.now().toString().slice(-4)}` : `${mode.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`),
      receivedBy,
      approvedBy: store.isAdmin ? 'Admin / Owner' : 'Pending',
      remarks: remarks.trim() || 'Direct repayment received',
      status,
    });
    setRef('');
    setRemarks('');
    notify(`Recorded ${money(numericAmt)} ${mode} repayment (${status}).`);
  };

  const rows = store.data.repayments.filter(r => typeFilter === 'All' || r.type === typeFilter);

  return (
    <>
      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Record Direct Repayment</h3>
            <p className="pf-sub">Record partial or full Cash, UPI, or Bank repayments separately from salary recoveries.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="pf-horiz-grid">
            <div className="pf-form-card">
              <div className="pf-form-card-title">1. Advance &amp; Amount</div>
              <div className="pf-field">
                <label>Active Advance *</label>
                <select value={selectedAdv?.id ?? ''} onChange={e => setAdvId(e.target.value)} required>
                  {activeAdvances.length === 0 ? (
                    <option value="">No active advances</option>
                  ) : (
                    activeAdvances.map(a => (
                      <option key={a.id} value={a.id}>
                        {a.id} — {a.empName} (Bal: {money(store.getAdvBalance(a).balance)})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="pf-formgrid">
                <div className="pf-field">
                  <label>Amount Received ({RS}) *</label>
                  <input type="number" min="1" value={amt} onChange={e => setAmt(e.target.value)} required />
                </div>
                <div className="pf-field">
                  <label>Date *</label>
                  <input type="date" value={date} onChange={e => setDate(e.target.value)} required />
                </div>
              </div>
              <div className="pf-row" style={{ marginBottom: 8 }}>
                <button type="button" className="pf-btn sm" onClick={() => setAmt(String(Math.ceil(balInfo.balance / 2)))}>50% Balance</button>
                <button type="button" className="pf-btn sm" onClick={() => setAmt(String(balInfo.balance))}>Full Settlement</button>
              </div>
            </div>

            <div className="pf-form-card">
              <div className="pf-form-card-title">2. Payment Details</div>
              <div className="pf-field">
                <label>Method</label>
                <select value={mode} onChange={e => setMode(e.target.value as PayMethod)}>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <div className="pf-field">
                <label>Received By</label>
                <select value={receivedBy} onChange={e => setReceivedBy(e.target.value)}>
                  <option value="Store Incharge">Store Incharge</option>
                  <option value="Admin / Owner">Admin / Owner</option>
                </select>
              </div>
            </div>

            <div className="pf-form-card">
              <div className="pf-form-card-title">3. Reference &amp; Remarks</div>
              <div className="pf-field">
                <label>Transaction Reference</label>
                <input
                  placeholder={mode === 'Cash' ? 'Optional cash receipt #' : 'UPI / Bank reference'}
                  value={ref}
                  onChange={e => setRef(e.target.value)}
                />
              </div>
              <div className="pf-field">
                <label>Remarks</label>
                <textarea rows={2} placeholder="Optional note" value={remarks} onChange={e => setRemarks(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="pf-horiz-foot">
            <div className="pf-horiz-stats">
              <div className="pf-horiz-stat">
                <small>Current Balance</small>
                <strong style={{ color: '#b45309' }}>{money(balInfo.balance)}</strong>
              </div>
              <div className="pf-horiz-stat">
                <small>Amount Received</small>
                <strong>{money(numericAmt)}</strong>
              </div>
              <div className="pf-horiz-stat">
                <small>Balance After Receipt</small>
                <strong style={{ color: '#128453' }}>{money(Math.max(0, balInfo.balance - numericAmt))}</strong>
              </div>
            </div>
            <button type="submit" className="pf-btn primary" style={{ minWidth: 190 }}>Record Repayment</button>
          </div>
        </form>
      </div>

      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Repayment &amp; Recovery History</h3>
            <p className="pf-sub">Direct repayments and salary recoveries are stored separately. Drag column edges to resize.</p>
          </div>
          <div className="pf-row">
            <select className="pf-role-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="All">All transactions</option>
              <option value="Direct Repayment">Direct repayments</option>
              <option value="Salary Recovery">Salary recoveries</option>
            </select>
            {repColVis.control}
          </div>
        </div>
        <div className="pf-scroll">
          <table className="pf-table">
            <thead>
              <tr>
                {repColVis.isVis('date') && <th {...repCols.thProps('date', undefined, 110)}>Date{repCols.handle('date')}</th>}
                {repColVis.isVis('emp') && <th {...repCols.thProps('emp', undefined, 160)}>Employee{repCols.handle('emp')}</th>}
                {repColVis.isVis('type') && <th {...repCols.thProps('type', undefined, 145)}>Type{repCols.handle('type')}</th>}
                {repColVis.isVis('amt') && <th {...repCols.thProps('amt', 'num', 110)}>Amount{repCols.handle('amt')}</th>}
                {repColVis.isVis('method') && <th {...repCols.thProps('method', undefined, 110)}>Method{repCols.handle('method')}</th>}
                {repColVis.isVis('ref') && <th {...repCols.thProps('ref', undefined, 125)}>Ref{repCols.handle('ref')}</th>}
                {repColVis.isVis('by') && <th {...repCols.thProps('by', undefined, 130)}>Received By{repCols.handle('by')}</th>}
                {repColVis.isVis('status') && <th {...repCols.thProps('status', undefined, 100)}>Status{repCols.handle('status')}</th>}
                {repColVis.isVis('action') && <th {...repCols.thProps('action', undefined, 140)}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  {repColVis.isVis('date') && <td>{r.date}</td>}
                  {repColVis.isVis('emp') && <td><strong>{r.empName}</strong><small>{r.advId}</small></td>}
                  {repColVis.isVis('type') && <td><span className={`pf-pill ${r.type === 'Direct Repayment' ? 'green' : 'purple'}`}>{r.type}</span></td>}
                  {repColVis.isVis('amt') && <td className="num" style={{ fontWeight: 700 }}>{money(r.amount)}</td>}
                  {repColVis.isVis('method') && <td>{r.method}</td>}
                  {repColVis.isVis('ref') && <td>{r.ref}</td>}
                  {repColVis.isVis('by') && <td>{r.receivedBy}</td>}
                  {repColVis.isVis('status') && <td><span className={`pf-pill ${r.status === 'Reversed' ? 'red' : r.status === 'Pending' ? 'amber' : 'green'}`}>{r.status}</span></td>}
                  {repColVis.isVis('action') && <td>
                    <div className="pf-row">
                      {store.isAdmin && r.status === 'Pending' && (
                        <button type="button" className="pf-btn sm success" onClick={() => { store.approveRepayment(r.id); notify(`Approved ${r.id}`); }}>
                          Approve
                        </button>
                      )}
                      {store.isAdmin && r.status !== 'Reversed' && (
                        <button
                          type="button"
                          className="pf-btn sm danger"
                          onClick={() => {
                            const reason = window.prompt(`Reversal reason for ${r.id}:`, 'Correction');
                            if (!reason) return;
                            store.reverseRepayment(r.id, reason);
                            notify(`Reversed ${r.id} (history preserved).`);
                          }}
                        >
                          Reverse
                        </button>
                      )}
                      {!store.isAdmin && <small style={{ color: '#94a3b8' }}>—</small>}
                    </div>
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function PfEsiPanel({
  store,
  rows,
  periodLabel,
  notify,
}: {
  store: PayrollFinanceStore;
  rows: Row[];
  periodLabel: string;
  notify: (msg: string) => void;
}) {
  const [cfg, setCfg] = useState<StatutoryConfig>(store.data.statutory);
  const pfCols = usePfColWidths('washdoor_pf_stat_col_widths');
  const histCols = usePfColWidths('washdoor_pf_hist_col_widths');
  const pfColVis = usePfColumns('washdoor_pf_stat_cols', [
    { key: 'emp', label: 'Employee', required: true },
    { key: 'pfw', label: 'PF Wage' },
    { key: 'pfe', label: 'Emp. PF' },
    { key: 'pfr', label: 'Emplr. PF' },
    { key: 'esiw', label: 'ESI Wage' },
    { key: 'esie', label: 'Emp. ESI' },
    { key: 'esir', label: 'Emplr. ESI' },
  ]);
  const histColVis = usePfColumns('washdoor_pf_hist_cols', [
    { key: 'month', label: 'Month', required: true },
    { key: 'type', label: 'Type' },
    { key: 'ref', label: 'Challan / Ref' },
    { key: 'emp', label: 'Employee' },
    { key: 'emplr', label: 'Employer' },
    { key: 'tot', label: 'Total' },
    { key: 'date', label: 'Date' },
    { key: 'status', label: 'Status' },
  ]);

  useEffect(() => {
    setCfg(store.data.statutory);
  }, [store.data.statutory]);

  const demoRows = useMemo(() => {
    if (rows.length > 0) return rows;
    return [
      { empId: 'EMP001', code: 'EMP001', name: 'Jeeva', gross: 33700, base: 30000 } as Row,
      { empId: 'EMP002', code: 'EMP002', name: 'Pavann', gross: 18500, base: 20000 } as Row,
    ];
  }, [rows]);

  const computed = demoRows.map(r => {
    const safeGross = Math.max(0, Number(r.gross) || 0);
    const pfWage = cfg.pfCeiling > 0 ? Math.min(safeGross, cfg.pfCeiling) : safeGross;
    const pfEmp = Math.round((pfWage * cfg.pfEmpPct) / 100);
    const pfEmplr = Math.round((pfWage * cfg.pfEmplrPct) / 100);
    const esiElig = cfg.esiLimit <= 0 || safeGross <= cfg.esiLimit;
    const esiWage = esiElig ? safeGross : 0;
    const esiEmp = esiElig ? Math.round((esiWage * cfg.esiEmpPct) / 100) : 0;
    const esiEmplr = esiElig ? Math.round((esiWage * cfg.esiEmplrPct) / 100) : 0;
    return { ...r, pfWage, pfEmp, pfEmplr, esiWage, esiEmp, esiEmplr };
  });

  const totals = computed.reduce(
    (t, r) => ({
      pfEmp: t.pfEmp + r.pfEmp,
      pfEmplr: t.pfEmplr + r.pfEmplr,
      esiEmp: t.esiEmp + r.esiEmp,
      esiEmplr: t.esiEmplr + r.esiEmplr,
    }),
    { pfEmp: 0, pfEmplr: 0, esiEmp: 0, esiEmplr: 0 }
  );

  return (
    <>
      {!store.isAdmin ? (
        <div className="pf-restricted">
          <strong>Restricted Module — Admin Only</strong>
          PF / ESI configuration and detailed statutory reports are only available to Admin / Owner. Store Incharge cannot view or edit statutory deductions.
        </div>
      ) : (
        <>
          <div className="pf-card">
            <div className="pf-card-head">
              <div>
                <h3>PF / ESI Management</h3>
                <p className="pf-sub">Independent statutory register for {periodLabel}. Kept separate from advances and other deductions.</p>
              </div>
              <span className="pf-pill amber">Admin Only</span>
            </div>
            <div className="pf-grid">
              <div className="pf-metric"><small>Employee PF ({cfg.pfEmpPct}%)</small><b>{money(totals.pfEmp)}</b></div>
              <div className="pf-metric"><small>Employer PF ({cfg.pfEmplrPct}%)</small><b>{money(totals.pfEmplr)}</b></div>
              <div className="pf-metric"><small>Employee ESI ({cfg.esiEmpPct}%)</small><b>{money(totals.esiEmp)}</b></div>
              <div className="pf-metric"><small>Employer ESI ({cfg.esiEmplrPct}%)</small><b>{money(totals.esiEmplr)}</b></div>
            </div>
          </div>

          <div className="pf-card">
            <div className="pf-card-head">
              <div>
                <h3>Statutory Rate Configuration</h3>
                <p className="pf-sub">Configure PF and ESI contribution rates and wage ceilings.</p>
              </div>
            </div>
            <div className="pf-horiz-grid cols-2">
              <div className="pf-form-card">
                <div className="pf-form-card-title">1. PF (EPF) Rates &amp; Ceiling</div>
                <div className="pf-formgrid">
                  <div className="pf-field">
                    <label>Employee PF (%)</label>
                    <input type="number" step="0.05" value={cfg.pfEmpPct} onChange={e => setCfg({ ...cfg, pfEmpPct: Number(e.target.value) || 0 })} />
                  </div>
                  <div className="pf-field">
                    <label>Employer PF (%)</label>
                    <input type="number" step="0.05" value={cfg.pfEmplrPct} onChange={e => setCfg({ ...cfg, pfEmplrPct: Number(e.target.value) || 0 })} />
                  </div>
                </div>
                <div className="pf-field">
                  <label>PF Wage Ceiling ({RS}, 0 = none)</label>
                  <input type="number" step="500" value={cfg.pfCeiling} onChange={e => setCfg({ ...cfg, pfCeiling: Number(e.target.value) || 0 })} />
                </div>
              </div>

              <div className="pf-form-card">
                <div className="pf-form-card-title">2. ESI Rates &amp; Eligibility</div>
                <div className="pf-formgrid">
                  <div className="pf-field">
                    <label>Employee ESI (%)</label>
                    <input type="number" step="0.05" value={cfg.esiEmpPct} onChange={e => setCfg({ ...cfg, esiEmpPct: Number(e.target.value) || 0 })} />
                  </div>
                  <div className="pf-field">
                    <label>Employer ESI (%)</label>
                    <input type="number" step="0.05" value={cfg.esiEmplrPct} onChange={e => setCfg({ ...cfg, esiEmplrPct: Number(e.target.value) || 0 })} />
                  </div>
                </div>
                <div className="pf-field">
                  <label>ESI Eligibility Ceiling ({RS})</label>
                  <input type="number" step="500" value={cfg.esiLimit} onChange={e => setCfg({ ...cfg, esiLimit: Number(e.target.value) || 0 })} />
                </div>
              </div>
            </div>

            <div className="pf-horiz-foot">
              <div className="pf-horiz-stats">
                <div className="pf-horiz-stat">
                  <small>PF Policy</small>
                  <strong>{cfg.pfEmpPct}% / {cfg.pfEmplrPct}% (Cap {money(cfg.pfCeiling)})</strong>
                </div>
                <div className="pf-horiz-stat">
                  <small>ESI Policy</small>
                  <strong>{cfg.esiEmpPct}% / {cfg.esiEmplrPct}% (Limit {money(cfg.esiLimit)})</strong>
                </div>
              </div>
              <button
                type="button"
                className="pf-btn primary"
                style={{ minWidth: 190 }}
                onClick={() => {
                  store.saveStatutory(cfg);
                  notify('Saved static PF/ESI statutory configuration.');
                }}
              >
                Save Statutory Policy
              </button>
            </div>
          </div>

          <div className="pf-card">
            <div className="pf-card-head">
              <div>
                <h3>Employee Contribution Register</h3>
                <p className="pf-sub">Drag column edges to resize; double-click to reset.</p>
              </div>
              {pfColVis.control}
            </div>
            <div className="pf-scroll">
              <table className="pf-table">
                <thead>
                  <tr>
                    {pfColVis.isVis('emp') && <th {...pfCols.thProps('emp', undefined, 180)}>Employee{pfCols.handle('emp')}</th>}
                    {pfColVis.isVis('pfw') && <th {...pfCols.thProps('pfw', 'num', 120)}>PF Wage{pfCols.handle('pfw')}</th>}
                    {pfColVis.isVis('pfe') && <th {...pfCols.thProps('pfe', 'num', 120)}>Emp. PF{pfCols.handle('pfe')}</th>}
                    {pfColVis.isVis('pfr') && <th {...pfCols.thProps('pfr', 'num', 120)}>Emplr. PF{pfCols.handle('pfr')}</th>}
                    {pfColVis.isVis('esiw') && <th {...pfCols.thProps('esiw', 'num', 120)}>ESI Wage{pfCols.handle('esiw')}</th>}
                    {pfColVis.isVis('esie') && <th {...pfCols.thProps('esie', 'num', 120)}>Emp. ESI{pfCols.handle('esie')}</th>}
                    {pfColVis.isVis('esir') && <th {...pfCols.thProps('esir', 'num', 120)}>Emplr. ESI</th>}
                  </tr>
                </thead>
                <tbody>
                  {computed.map(r => (
                    <tr key={r.empId}>
                      {pfColVis.isVis('emp') && <td><strong>{r.name}</strong><small>{r.code}</small></td>}
                      {pfColVis.isVis('pfw') && <td className="num">{money(r.pfWage)}</td>}
                      {pfColVis.isVis('pfe') && <td className="num">{money(r.pfEmp)}</td>}
                      {pfColVis.isVis('pfr') && <td className="num">{money(r.pfEmplr)}</td>}
                      {pfColVis.isVis('esiw') && <td className="num">{money(r.esiWage)}</td>}
                      {pfColVis.isVis('esie') && <td className="num">{money(r.esiEmp)}</td>}
                      {pfColVis.isVis('esir') && <td className="num">{money(r.esiEmplr)}</td>}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    {pfColVis.isVis('emp') && <td>Total</td>}
                    {pfColVis.isVis('pfw') && <td />}
                    {pfColVis.isVis('pfe') && <td className="num">{money(totals.pfEmp)}</td>}
                    {pfColVis.isVis('pfr') && <td className="num">{money(totals.pfEmplr)}</td>}
                    {pfColVis.isVis('esiw') && <td />}
                    {pfColVis.isVis('esie') && <td className="num">{money(totals.esiEmp)}</td>}
                    {pfColVis.isVis('esir') && <td className="num">{money(totals.esiEmplr)}</td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="pf-card">
            <div className="pf-card-head">
              <h3>PF &amp; ESI Payment History</h3>
              {histColVis.control}
            </div>
            <div className="pf-scroll">
              <table className="pf-table">
                <thead>
                  <tr>
                    {histColVis.isVis('month') && <th {...histCols.thProps('month', undefined, 145)}>Month{histCols.handle('month')}</th>}
                    {histColVis.isVis('type') && <th {...histCols.thProps('type', undefined, 110)}>Type{histCols.handle('type')}</th>}
                    {histColVis.isVis('ref') && <th {...histCols.thProps('ref', undefined, 150)}>Challan / Ref{histCols.handle('ref')}</th>}
                    {histColVis.isVis('emp') && <th {...histCols.thProps('emp', 'num', 115)}>Employee{histCols.handle('emp')}</th>}
                    {histColVis.isVis('emplr') && <th {...histCols.thProps('emplr', 'num', 115)}>Employer{histCols.handle('emplr')}</th>}
                    {histColVis.isVis('tot') && <th {...histCols.thProps('tot', 'num', 115)}>Total{histCols.handle('tot')}</th>}
                    {histColVis.isVis('date') && <th {...histCols.thProps('date', undefined, 115)}>Date{histCols.handle('date')}</th>}
                    {histColVis.isVis('status') && <th {...histCols.thProps('status', undefined, 100)}>Status</th>}
                  </tr>
                </thead>
                <tbody>
                  {store.data.pfHistory.map((h, idx) => (
                    <tr key={idx}>
                      {histColVis.isVis('month') && <td>{h.month}</td>}
                      {histColVis.isVis('type') && <td><span className={`pf-pill ${h.type === 'ESI' ? 'purple' : ''}`}>{h.type}</span></td>}
                      {histColVis.isVis('ref') && <td>{h.ref}</td>}
                      {histColVis.isVis('emp') && <td className="num">{money(h.empShare)}</td>}
                      {histColVis.isVis('emplr') && <td className="num">{money(h.emplrShare)}</td>}
                      {histColVis.isVis('tot') && <td className="num" style={{ fontWeight: 700 }}>{money(h.empShare + h.emplrShare)}</td>}
                      {histColVis.isVis('date') && <td>{h.date}</td>}
                      {histColVis.isVis('status') && <td><span className="pf-pill green">{h.status}</span></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export function DeductionLedgerPanel({
  store,
  employees,
  rows,
  periodLabel,
  notify,
}: {
  store: PayrollFinanceStore;
  employees: PayrollEmployee[];
  rows: Row[];
  periodLabel: string;
  notify: (msg: string) => void;
}) {
  const empList = useMemo(
    () =>
      employees.length > 0
        ? employees
        : [
            { id: 'EMP001', code: 'EMP001', name: 'Jeeva' } as PayrollEmployee,
            { id: 'EMP002', code: 'EMP002', name: 'Pavann' } as PayrollEmployee,
          ],
    [employees]
  );
  const [catFilter, setCatFilter] = useState('All');
  const [empId, setEmpId] = useState(empList[0]?.id ?? '');
  useEffect(() => {
    if (empList.length > 0 && !empList.some(e => e.id === empId)) {
      setEmpId(empList[0].id);
    }
  }, [empList, empId]);
  const [amount, setAmount] = useState('500');
  const [date, setDate] = useState(todayIso());
  const [reason, setReason] = useState('');
  const dedCols = usePfColWidths('washdoor_pf_ded_col_widths');
  const dedColVis = usePfColumns('washdoor_pf_ded_cols', [
    { key: 'month', label: 'Month', required: true },
    { key: 'emp', label: 'Employee', required: true },
    { key: 'cat', label: 'Category' },
    { key: 'amt', label: 'Amount' },
    { key: 'ref', label: 'Reason / Ref' },
    { key: 'by', label: 'Recorded By' },
    { key: 'status', label: 'Status' },
  ]);

  const items: { emp: string; cat: string; amount: number; ref: string; by: string; status: string }[] = [];
  rows.forEach(r => {
    const stat = store.getStatutoryForGross(r.gross);
    const splitZeroWithTotal = r.statutory > 0 && !(r.pfDeduction ?? 0) && !(r.esiDeduction ?? 0);
    const pfAmt = splitZeroWithTotal ? stat.pfEmp : (r.pfDeduction ?? 0);
    const esiAmt = splitZeroWithTotal ? stat.esiEmp : (r.esiDeduction ?? 0);
    const advInfo = store.getEmployeeAdvanceInfo(r.empId, r.code);
    const advAmt = Math.max(r.advance, advInfo.monthlyRecovery);

    if (store.isAdmin && pfAmt > 0) items.push({ emp: r.name, cat: 'PF', amount: pfAmt, ref: 'Auto-fetched PF', by: 'System', status: 'Auto' });
    if (store.isAdmin && esiAmt > 0) items.push({ emp: r.name, cat: 'ESI', amount: esiAmt, ref: 'Auto-fetched ESI', by: 'System', status: 'Auto' });
    if (advAmt > 0) items.push({ emp: r.name, cat: 'Advance Recovery', amount: advAmt, ref: advInfo.activeIds.length ? `Auto from ${advInfo.activeIds.join(', ')}` : 'Salary advance recovery', by: 'Auto', status: 'Auto' });
    if (r.other > 0) items.push({ emp: r.name, cat: 'Other Deduction', amount: r.other, ref: 'Payroll other deduction', by: 'Payroll', status: 'Calculated' });
  });
  store.data.otherDeductions.forEach(d => {
    items.push({ emp: d.empName, cat: 'Other Deduction', amount: d.amount, ref: d.reason, by: d.recordedBy, status: d.status });
  });

  const sum = (cat: string) => items.filter(i => i.cat === cat).reduce((s, i) => s + i.amount, 0);
  const shown = items.filter(i => catFilter === 'All' || i.cat === catFilter);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!store.isAdmin) return;
    const emp = empList.find(x => x.id === empId) ?? empList[0];
    const amt = Number(amount) || 0;
    if (!emp || amt <= 0) return;
    store.addOtherDeduction({
      empId: emp.code || emp.id,
      empName: emp.name,
      periodLabel,
      amount: amt,
      reason: reason.trim() || 'Other deduction',
      date: date || todayIso(),
      recordedBy: 'Admin / Owner',
      status: 'Verified',
    });
    setReason('');
    notify(`Added other deduction (${money(amt)}) for ${emp.name}.`);
  };

  return (
    <>
      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Deduction Ledger</h3>
            <p className="pf-sub">Separate categories: PF, ESI, Employee Advance Recovery, and Other Deductions.</p>
          </div>
          <select className="pf-role-select" value={catFilter} onChange={e => setCatFilter(e.target.value)}>
            <option value="All">All categories</option>
            <option value="PF">PF</option>
            <option value="ESI">ESI</option>
            <option value="Advance Recovery">Advance Recovery</option>
            <option value="Other Deduction">Other Deduction</option>
          </select>
        </div>
        <div className="pf-grid">
          <div className="pf-metric"><small>PF Deductions</small><b>{store.isAdmin ? money(sum('PF')) : 'Restricted'}</b></div>
          <div className="pf-metric"><small>ESI Deductions</small><b>{store.isAdmin ? money(sum('ESI')) : 'Restricted'}</b></div>
          <div className="pf-metric"><small>Advance Recovery</small><b className="amber">{money(sum('Advance Recovery'))}</b></div>
          <div className="pf-metric"><small>Other Deductions</small><b className="red">{money(sum('Other Deduction'))}</b></div>
        </div>
      </div>

      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Add Other Deduction</h3>
            <p className="pf-sub">Record non-statutory deductions separately from PF, ESI, and employee advances.</p>
          </div>
        </div>
        {!store.isAdmin ? (
          <div className="pf-restricted">
            <strong>Admin Only</strong>
            Store Incharge cannot add or modify deduction entries.
          </div>
        ) : (
          <form onSubmit={handleAdd}>
            <div className="pf-horiz-grid cols-2">
              <div className="pf-form-card">
                <div className="pf-form-card-title">1. Employee &amp; Amount</div>
                <div className="pf-field">
                  <label>Employee *</label>
                  <select value={empId} onChange={e => setEmpId(e.target.value)}>
                    {empList.map(emp => <option key={emp.id} value={emp.id}>{emp.name} ({emp.code})</option>)}
                  </select>
                </div>
                <div className="pf-formgrid">
                  <div className="pf-field">
                    <label>Amount ({RS}) *</label>
                    <input type="number" min="1" value={amount} onChange={e => setAmount(e.target.value)} required />
                  </div>
                  <div className="pf-field">
                    <label>Date *</label>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} required />
                  </div>
                </div>
              </div>

              <div className="pf-form-card">
                <div className="pf-form-card-title">2. Deduction Details</div>
                <div className="pf-field">
                  <label>Reason / Category *</label>
                  <input placeholder="e.g. Uniform cost, damage recovery" value={reason} onChange={e => setReason(e.target.value)} required />
                </div>
              </div>
            </div>

            <div className="pf-horiz-foot">
              <div className="pf-horiz-stats">
                <div className="pf-horiz-stat">
                  <small>Deduction Amount</small>
                  <strong style={{ color: '#c9434d' }}>{money(Number(amount) || 0)}</strong>
                </div>
                <div className="pf-horiz-stat">
                  <small>Period</small>
                  <strong>{periodLabel}</strong>
                </div>
              </div>
              <button type="submit" className="pf-btn primary" style={{ minWidth: 200 }}>Record Other Deduction</button>
            </div>
          </form>
        )}
      </div>

      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Deduction Register</h3>
            <p className="pf-sub">Drag column edges to resize; double-click to reset.</p>
          </div>
          {dedColVis.control}
        </div>
        <div className="pf-scroll">
          <table className="pf-table">
            <thead>
              <tr>
                {dedColVis.isVis('month') && <th {...dedCols.thProps('month', undefined, 165)}>Month{dedCols.handle('month')}</th>}
                {dedColVis.isVis('emp') && <th {...dedCols.thProps('emp', undefined, 160)}>Employee{dedCols.handle('emp')}</th>}
                {dedColVis.isVis('cat') && <th {...dedCols.thProps('cat', undefined, 150)}>Category{dedCols.handle('cat')}</th>}
                {dedColVis.isVis('amt') && <th {...dedCols.thProps('amt', 'num', 115)}>Amount{dedCols.handle('amt')}</th>}
                {dedColVis.isVis('ref') && <th {...dedCols.thProps('ref', undefined, 210)}>Reason / Ref{dedCols.handle('ref')}</th>}
                {dedColVis.isVis('by') && <th {...dedCols.thProps('by', undefined, 130)}>Recorded By{dedCols.handle('by')}</th>}
                {dedColVis.isVis('status') && <th {...dedCols.thProps('status', undefined, 100)}>Status</th>}
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr><td colSpan={dedColVis.visibleCount || 1} style={{ textAlign: 'center', color: '#64748b', padding: 18 }}>No deduction entries for this filter.</td></tr>
              ) : (
                shown.map((i, idx) => (
                  <tr key={idx}>
                    {dedColVis.isVis('month') && <td>{periodLabel}</td>}
                    {dedColVis.isVis('emp') && <td><strong>{i.emp}</strong></td>}
                    {dedColVis.isVis('cat') && <td><span className={`pf-pill ${i.cat === 'Advance Recovery' ? 'amber' : i.cat === 'Other Deduction' ? 'red' : ''}`}>{i.cat}</span></td>}
                    {dedColVis.isVis('amt') && <td className="num" style={{ fontWeight: 700 }}>{money(i.amount)}</td>}
                    {dedColVis.isVis('ref') && <td>{i.ref}</td>}
                    {dedColVis.isVis('by') && <td>{i.by}</td>}
                    {dedColVis.isVis('status') && <td><span className="pf-pill green">{i.status}</span></td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function FinanceAuditLogsPanel({
  store,
  notify: _notify,
}: {
  store: PayrollFinanceStore;
  notify?: (msg: string) => void;
}) {
  const [filter, setFilter] = useState('All');
  const logCols = usePfColWidths('washdoor_pf_logs_col_widths');
  const logColVis = usePfColumns('washdoor_pf_logs_cols', [
    { key: 'ts', label: 'Timestamp', required: true },
    { key: 'emp', label: 'Emp ID', required: true },
    { key: 'adv', label: 'Advance ID' },
    { key: 'type', label: 'Type' },
    { key: 'amt', label: 'Amount' },
    { key: 'method', label: 'Method' },
    { key: 'ref', label: 'Reference' },
    { key: 'date', label: 'Date' },
    { key: 'cby', label: 'Created By' },
    { key: 'aby', label: 'Approved By' },
    { key: 'rem', label: 'Remarks' },
    { key: 'status', label: 'Status' },
  ]);
  const logs = store.data.logs.filter(l => filter === 'All' || l.type === filter);

  return (
    <>
      <div className="pf-card">
        <div className="pf-card-head">
          <div>
            <h3>Payroll &amp; Advance Audit Logs</h3>
            <p className="pf-sub">Complete immutable history. Posted transactions are never deleted — reversals preserve full audit trail.</p>
          </div>
          <div className="pf-row">
            <select className="pf-role-select" value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="All">All actions</option>
              <option value="Advance Issued">Advance Issued</option>
              <option value="Direct Repayment">Direct Repayment</option>
              <option value="Salary Recovery">Salary Recovery</option>
              <option value="Approval">Approval</option>
              <option value="Reversal">Reversal</option>
              <option value="Policy Update">Policy Update</option>
              <option value="Other Deduction">Other Deduction</option>
              <option value="Advance Deleted">Advance Deleted</option>
            </select>
            {logColVis.control}
          </div>
        </div>
        <div className="pf-scroll">
          <table className="pf-table" style={{ minWidth: 1180 }}>
            <thead>
              <tr>
                {logColVis.isVis('ts') && <th {...logCols.thProps('ts', undefined, 145)}>Timestamp{logCols.handle('ts')}</th>}
                {logColVis.isVis('emp') && <th {...logCols.thProps('emp', undefined, 95)}>Emp ID{logCols.handle('emp')}</th>}
                {logColVis.isVis('adv') && <th {...logCols.thProps('adv', undefined, 105)}>Advance ID{logCols.handle('adv')}</th>}
                {logColVis.isVis('type') && <th {...logCols.thProps('type', undefined, 145)}>Type{logCols.handle('type')}</th>}
                {logColVis.isVis('amt') && <th {...logCols.thProps('amt', 'num', 100)}>Amount{logCols.handle('amt')}</th>}
                {logColVis.isVis('method') && <th {...logCols.thProps('method', undefined, 115)}>Method{logCols.handle('method')}</th>}
                {logColVis.isVis('ref') && <th {...logCols.thProps('ref', undefined, 120)}>Reference{logCols.handle('ref')}</th>}
                {logColVis.isVis('date') && <th {...logCols.thProps('date', undefined, 105)}>Date{logCols.handle('date')}</th>}
                {logColVis.isVis('cby') && <th {...logCols.thProps('cby', undefined, 125)}>Created By{logCols.handle('cby')}</th>}
                {logColVis.isVis('aby') && <th {...logCols.thProps('aby', undefined, 125)}>Approved By{logCols.handle('aby')}</th>}
                {logColVis.isVis('rem') && <th {...logCols.thProps('rem', undefined, 210)}>Remarks{logCols.handle('rem')}</th>}
                {logColVis.isVis('status') && <th {...logCols.thProps('status', undefined, 100)}>Status</th>}
              </tr>
            </thead>
            <tbody>
              {logs.map((l, idx) => (
                <tr key={idx}>
                  {logColVis.isVis('ts') && <td>{l.ts}</td>}
                  {logColVis.isVis('emp') && <td>{l.empId}</td>}
                  {logColVis.isVis('adv') && <td>{l.advId}</td>}
                  {logColVis.isVis('type') && <td>
                    <span className={`pf-pill ${l.type === 'Reversal' ? 'red' : l.type === 'Direct Repayment' ? 'green' : l.type === 'Salary Recovery' ? 'purple' : ''}`}>
                      {l.type}
                    </span>
                  </td>}
                  {logColVis.isVis('amt') && <td className="num" style={{ color: l.amount < 0 ? '#c9434d' : undefined }}>{l.amount ? money(l.amount) : '—'}</td>}
                  {logColVis.isVis('method') && <td>{l.method}</td>}
                  {logColVis.isVis('ref') && <td>{l.ref}</td>}
                  {logColVis.isVis('date') && <td>{l.date}</td>}
                  {logColVis.isVis('cby') && <td>{l.createdBy}</td>}
                  {logColVis.isVis('aby') && <td>{l.approvedBy}</td>}
                  {logColVis.isVis('rem') && <td><small>{l.remarks}</small></td>}
                  {logColVis.isVis('status') && <td><span className={`pf-pill ${l.status === 'Reversed' ? 'red' : l.status === 'Pending' ? 'amber' : 'green'}`}>{l.status}</span></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pf-callout">
          Recommended audit fields preserved: created_by, approved_by, timestamp, transaction reference, remarks, and reversal status.
        </div>
      </div>
    </>
  );
}
