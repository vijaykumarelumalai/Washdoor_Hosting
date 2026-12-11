import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, ExportBar, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { loadAudit } from './auditStore';
import type { AuditEntry } from './auditStore';

const BADGE: Record<string, string> = {
  Added: 't-present', Updated: 't-leave', Salary: 't-pending', Document: 't-leave', Review: 't-present', Deleted: 't-absent',
};
const when = (iso: string): string => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function AuditPage(): ReactNode {
  const [list, setList] = useState<AuditEntry[]>(loadAudit);
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');

  const actions = [...new Set(list.map(e => e.action))];
  const shown = list.filter(e => (!act || e.action === act) && (!q || (e.target + ' ' + e.detail).toLowerCase().includes(q.toLowerCase())));
  const todayKey = new Date().toISOString().slice(0, 10);

  const exportHead = ['Time', 'Action', 'Target', 'Detail', 'By'];
  const exportRows: (string | number)[][] = shown.map(e => [
    new Date(e.at).toLocaleString('en-IN'), e.action, e.target, e.detail, e.who,
  ]);

  return (
    <>
      <div className="att-stats">
        <Stat label="Total events" value={list.length} icon={<Icon name="activity" size={18} />} />
        <Stat label="Today" value={list.filter(e => e.at.slice(0, 10) === todayKey).length} tone="info" icon={<Icon name="shifts" size={18} />} />
        <Stat label="Salary & bank changes" value={list.filter(e => e.action === 'Salary').length} tone="warn" icon={<Icon name="payroll" size={18} />} />
        <Stat label="Profile edits" value={list.filter(e => e.action === 'Updated').length} tone="ok" icon={<Icon name="edit" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>Search</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Employee or detail..." aria-label="Search audit" />
              </div>
            </div>
            <Fld label="Action">
              <select value={act} onChange={e => setAct(e.target.value)} aria-label="Filter by action">
                <option value="">All actions</option>
                {actions.map(a => <option key={a}>{a}</option>)}
              </select>
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">Showing<strong>{shown.length}</strong>of<strong>{list.length}</strong></span>
            {(q || act) && (
              <button type="button" className="mini cancel" onClick={() => { setQ(''); setAct(''); }}>
                <Icon name="close" size={12} /> Clear
              </button>
            )}
            <button type="button" className="mini" onClick={() => setList(loadAudit())}>
              <Icon name="reset" size={13} /> Refresh
            </button>
          </div>
        </div>
      </div>

      <Card
        title="Staff Audit Log"
        icon={<Icon name="activity" size={16} />}
        right={<ExportBar filenameBase="staff-audit-log" title="Washdoor Staff Audit Log" head={exportHead} rows={exportRows} />}
      >
        <Tbl
          head={['When', 'Action', 'Employee / area', 'What changed', 'By']}
          defaultPageSize={10}
          empty="No activity found."
          rows={shown.map(e => [
            when(e.at),
            <span className={`att-badge ${BADGE[e.action] ?? 't-leave'}`}>{e.action}</span>,
            e.target,
            <span title={e.detail}>{e.detail}</span>,
            e.who,
          ])}
        />
      </Card>
    </>
  );
}
