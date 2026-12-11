import Pager, { usePaged } from './Pager';
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useStaff } from './staffStore';
import type { SalaryType, StaffMember } from './staff.types';

interface Revision { name: string; oldText: string; newText: string; at: string }
interface Draft { salaryType: SalaryType; amount: string; bankName: string; accountNo: string; ifsc: string }

const REV_KEY = 'washdoor_salary_rev_v1';
const box: CSSProperties = { border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card, #fff)' };
const unit: Record<SalaryType, string> = { Monthly: 'month', Daily: 'day', Hourly: 'hour' };

const inr = (n: number): string => 'Rs ' + Math.round(n).toLocaleString('en-IN');
const monthly = (s: StaffMember): number =>
  s.salaryType === 'Monthly' ? s.baseSalary : s.salaryType === 'Daily' ? s.baseSalary * 26 : s.baseSalary * 8 * 26;
const masked = (a: string): string => (a ? '**** ' + a.slice(-4) : '-');
const hasBank = (s: StaffMember): boolean => Boolean(s.bankName && s.accountNo && s.ifsc);
const initials = (name: string): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const money = (amt: number, t: SalaryType): string => inr(amt) + ' / ' + unit[t];

function loadRev(): Revision[] {
  try {
    const raw = localStorage.getItem(REV_KEY);
    if (raw) return JSON.parse(raw) as Revision[];
  } catch {
    /* ignore */
  }
  return [];
}

export default function SalaryPage(): ReactNode {
  const { staff, updateStaff } = useStaff();
  const pg = usePaged(6);
  const [q, setQ] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [editId, setEditId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [revs, setRevs] = useState<Revision[]>(loadRev);

  const payable = staff.filter(s => s.status !== 'Inactive');
  const total = payable.reduce((sum, s) => sum + monthly(s), 0);
  const bankOk = staff.filter(hasBank).length;
  const shown = staff.filter(s =>
    (!onlyMissing || !hasBank(s)) &&
    (!q || (s.name + s.code).toLowerCase().includes(q.toLowerCase()))
  );
  const editing = staff.find(s => s.id === editId);

  function startEdit(s: StaffMember): void {
    setMsg(''); setErr('');
    setEditId(s.id);
    setDraft({ salaryType: s.salaryType, amount: String(s.baseSalary), bankName: s.bankName, accountNo: s.accountNo, ifsc: s.ifsc });
  }

  function save(): void {
    if (!draft || !editing) return;
    const amt = Number(draft.amount);
    const acc = draft.accountNo.trim();
    const ifsc = draft.ifsc.trim().toUpperCase();
    if (!Number.isFinite(amt) || amt < 0 || draft.amount.trim() === '') { setErr('Enter a valid salary amount.'); return; }
    if (acc && !/^\d{9,18}$/.test(acc)) { setErr('Account number must be 9 to 18 digits.'); return; }
    if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) { setErr('IFSC must be 11 characters, like SBIN0001234.'); return; }
    if (amt !== editing.baseSalary || draft.salaryType !== editing.salaryType) {
      const next = [{
        name: editing.name,
        oldText: money(editing.baseSalary, editing.salaryType),
        newText: money(amt, draft.salaryType),
        at: new Date().toLocaleString('en-IN'),
      }, ...revs].slice(0, 30);
      setRevs(next);
      try { localStorage.setItem(REV_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    }
    updateStaff(editing.id, { salaryType: draft.salaryType, baseSalary: amt, bankName: draft.bankName.trim(), accountNo: acc, ifsc });
    setMsg(`${editing.name} salary and bank details saved.`);
    setErr(''); setDraft(null); setEditId('');
  }

  function exportCsv(): void {
    const head = ['Code', 'Name', 'Salary type', 'Salary', 'Bank', 'Account ending', 'IFSC'];
    const lines = shown.map(s =>
      [s.code, s.name, s.salaryType, s.baseSalary, s.bankName, s.accountNo.slice(-4), s.ifsc]
        .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'salary-register.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const stat = (label: string, value: string | number, color?: string): ReactNode => (
    <div style={{ ...box, padding: '8px 12px' }}>
      <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
    </div>
  );
  const fld = (label: string, node: ReactNode): ReactNode => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11.5, color: 'var(--mut)' }}>{label}{node}</label>
  );

  return (
    <div style={{ height: 'calc(100vh - 180px)', minHeight: 440, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {stat('Employees', staff.length)}
        {stat('Monthly payroll (active)', inr(total))}
        {stat('Bank details complete', `${bankOk} of ${staff.length}`, 'var(--ok)')}
        {stat('Bank details missing', staff.length - bankOk, staff.length - bankOk ? 'var(--bad)' : undefined)}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or ID" aria-label="Search employee" />
        <label style={{ display: 'flex', gap: 5, alignItems: 'center', fontSize: 13 }}>
          <input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)} />
          Only missing bank details
        </label>
        {msg && <span className="att-note" role="status">{msg}</span>}
        <button type="button" className="mini" style={{ marginLeft: 'auto' }} onClick={exportCsv}>Export salary CSV</button>
      </div>

      {draft && editing && (
        <div style={{ ...box, padding: 10, background: 'var(--brand-soft)' }}>
          <div style={{ marginBottom: 6 }}><b>{editing.name}</b> <span style={{ color: 'var(--mut)', fontSize: 12 }}>({editing.code})</span></div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            {fld('Salary type',
              <select value={draft.salaryType} onChange={e => setDraft({ ...draft, salaryType: e.target.value as SalaryType })}>
                <option>Monthly</option><option>Daily</option><option>Hourly</option>
              </select>)}
            {fld('Amount (Rs)', <input type="number" min={0} style={{ width: 110 }} value={draft.amount} onChange={e => setDraft({ ...draft, amount: e.target.value })} />)}
            {fld('Bank name', <input style={{ width: 150 }} value={draft.bankName} onChange={e => setDraft({ ...draft, bankName: e.target.value })} />)}
            {fld('Account number', <input style={{ width: 170 }} value={draft.accountNo} onChange={e => setDraft({ ...draft, accountNo: e.target.value })} />)}
            {fld('IFSC', <input style={{ width: 130 }} value={draft.ifsc} onChange={e => setDraft({ ...draft, ifsc: e.target.value })} />)}
            <button type="button" className="primary" onClick={save}>Save</button>
            <button type="button" onClick={() => { setDraft(null); setEditId(''); setErr(''); }}>Cancel</button>
          </div>
          {err && <div style={{ color: 'var(--bad)', fontSize: 12.5, marginTop: 6 }}>{err}</div>}
        </div>
      )}

      <div style={{ ...box, flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <table style={{ width: '100%', tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={{ width: '24%' }}>Employee</th>
              <th style={{ width: '11%' }}>Salary type</th>
              <th style={{ width: '17%' }}>Salary</th>
              <th style={{ width: '15%' }}>Bank</th>
              <th style={{ width: '12%' }}>Account ending</th>
              <th style={{ width: '12%' }}>IFSC</th>
              <th style={{ width: '9%' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {pg.slice(shown).map(s => (
              <tr key={s.id} style={{ background: editId === s.id ? 'var(--brand-soft)' : undefined }}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span style={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0, background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 700, fontSize: 11 }}>
                      {initials(s.name)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</b>
                      <span style={{ color: 'var(--mut)', fontSize: 11.5 }}>{s.code}</span>
                    </div>
                  </div>
                </td>
                <td>{s.salaryType}</td>
                <td>{money(s.baseSalary, s.salaryType)}</td>
                <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {s.bankName || <span className="att-badge t-absent">Not added</span>}
                </td>
                <td>{masked(s.accountNo)}</td>
                <td>{s.ifsc || '-'}</td>
                <td><button type="button" className="mini" onClick={() => startEdit(s)}>Edit</button></td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--mut)' }}>No employees found.</td></tr>}
          </tbody><tfoot><Pager pg={pg} total={shown.length} cols={7} /></tfoot>
        </table>
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--mut)', minHeight: 20 }}>
        {revs.length > 0
          ? `Last salary change: ${revs[0].name}, ${revs[0].oldText} to ${revs[0].newText} (${revs[0].at}). ${revs.length} change(s) recorded.`
          : 'Salary changes are recorded here. Full account numbers are never shown in the table.'}
      </div>
    </div>
  );
}