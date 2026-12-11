import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { loadAudit } from './auditStore';
import type { AuditEntry } from './auditStore';
import { downloadCsv } from './docUtils';
import Pager, { usePaged } from './Pager';

const BADGE: Record<string, string> = {
  Added: 't-present', Updated: 't-leave', Salary: 't-pending', Document: 't-leave', Review: 't-present', Deleted: 't-absent',
};
const box: CSSProperties = { border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card, #fff)' };
const when = (iso: string): string => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function AuditPage(): ReactNode {
  const [list, setList] = useState<AuditEntry[]>(loadAudit);
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');
  const pg = usePaged(6);

  const actions = [...new Set(list.map(e => e.action))];
  const shown = list.filter(e => (!act || e.action === act) && (!q || (e.target + ' ' + e.detail).toLowerCase().includes(q.toLowerCase())));
  const todayKey = new Date().toISOString().slice(0, 10);

  const stat = (label: string, value: number): ReactNode => (
    <div style={{ ...box, padding: '8px 12px' }}>
      <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
    </div>
  );

  return (
    <div style={{ height: 'calc(100vh - 180px)', minHeight: 440, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {stat('Total events', list.length)}
        {stat('Today', list.filter(e => e.at.slice(0, 10) === todayKey).length)}
        {stat('Salary & bank changes', list.filter(e => e.action === 'Salary').length)}
        {stat('Profile edits', list.filter(e => e.action === 'Updated').length)}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search employee or detail" aria-label="Search audit" />
        <select value={act} onChange={e => setAct(e.target.value)} aria-label="Filter by action">
          <option value="">All actions</option>
          {actions.map(a => <option key={a}>{a}</option>)}
        </select>
        <button type="button" className="mini" onClick={() => setList(loadAudit())}>Refresh</button>
        <button
          type="button"
          className="mini"
          style={{ marginLeft: 'auto' }}
          onClick={() => downloadCsv('audit-log.csv', ['Time', 'Action', 'Target', 'Detail', 'By'], shown.map(e => [new Date(e.at).toLocaleString('en-IN'), e.action, e.target, e.detail, e.who]))}
        >
          Export CSV
        </button>
      </div>

      <div style={{ ...box, flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <table style={{ width: '100%', tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={{ width: '15%' }}>When</th>
              <th style={{ width: '11%' }}>Action</th>
              <th style={{ width: '22%' }}>Employee / area</th>
              <th style={{ width: '40%' }}>What changed</th>
              <th style={{ width: '12%' }}>By</th>
            </tr>
          </thead>
          <tbody>
            {pg.slice(shown).map(e => (
              <tr key={e.id}>
                <td>{when(e.at)}</td>
                <td><span className={`att-badge ${BADGE[e.action] ?? 't-leave'}`}>{e.action}</span></td>
                <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.target}</td>
                <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.detail}>{e.detail}</td>
                <td>{e.who}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--mut)' }}>No activity found.</td></tr>}
          </tbody>
          <tfoot><Pager pg={pg} total={shown.length} cols={5} /></tfoot>
        </table>
      </div>
    </div>
  );
}