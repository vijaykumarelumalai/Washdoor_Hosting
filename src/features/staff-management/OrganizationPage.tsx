import Pager, { usePaged } from './Pager';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Badge } from '../attendance/attendanceUi';
import { branchName, dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import { useStaff } from './staffStore';
import { useOrg } from './orgStore';
import type { CrmLevel } from './orgStore';
import type { StaffMember } from './staff.types';

type Kind = 'departments' | 'roles' | 'branches';
interface Draft { id?: string; name: string; extra: string; active: boolean }
interface Group { id: string; key: string; name: string; sub: string; raw: string; active: boolean; fixed?: boolean }

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const TABS: { key: Kind; label: string; one: string; extraLabel: string }[] = [
  { key: 'departments', label: 'Departments', one: 'department', extraLabel: 'Department head' },
  { key: 'roles', label: 'Roles', one: 'role', extraLabel: 'Default CRM access' },
  { key: 'branches', label: 'Branches', one: 'branch', extraLabel: 'Branch manager' },
];

const uid = (p: string): string => p + Date.now().toString(36);
const initials = (name: string): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const monthly = (s: StaffMember): number =>
  s.salaryType === 'Monthly' ? s.baseSalary : s.salaryType === 'Daily' ? s.baseSalary * 26 : s.baseSalary * 8 * 26;
const inr = (n: number): string => 'Rs ' + Math.round(n).toLocaleString('en-IN');

const box: React.CSSProperties = { border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card, #fff)' };

export default function OrganizationPage(): ReactNode {
  const { db, act } = useAttendanceDb();
  const { staff, updateStaff } = useStaff();
  const org = useOrg();
  const pg = usePaged(6);
  const today = todayStr();

  const [kind, setKind] = useState<Kind>('departments');
  const [selId, setSelId] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const tab = TABS.find(t => t.key === kind) as (typeof TABS)[number];
  const staffName = (id: string): string => staff.find(s => s.id === id)?.name ?? '-';
  const statusOf = (s: StaffMember): string => {
    const e = db.employees.find(x => x.id === s.id);
    return e ? dayStatus(db, e, today).label : '-';
  };
  const belongs = (s: StaffMember, key: string): boolean =>
    kind === 'departments' ? s.dept === key : kind === 'roles' ? s.role === key : s.branchId === key;

  // ---------- Items on the left ----------
  let groups: Group[] =
    kind === 'departments'
      ? org.departments.map(d => ({ id: d.id, key: d.name, name: d.name, sub: d.headId ? 'Head: ' + staffName(d.headId) : 'No head assigned', raw: d.headId, active: d.active }))
      : kind === 'roles'
      ? org.roles.map(r => ({ id: r.id, key: r.name, name: r.name, sub: 'CRM access: ' + r.crmAccess, raw: r.crmAccess, active: r.active }))
      : db.branches.map(b => ({
          id: b.id, key: b.id, name: b.name,
          sub: org.branchManagers[b.id] ? 'Manager: ' + staffName(org.branchManagers[b.id]) : 'No manager assigned',
          raw: org.branchManagers[b.id] ?? '', active: true,
        }));
  if (kind !== 'branches' && staff.some(s => !(kind === 'departments' ? s.dept : s.role))) {
    groups = [...groups, { id: '__none', key: '', name: 'Unassigned', sub: 'Employees without a ' + tab.one, raw: '', active: true, fixed: true }];
  }

  const selected = groups.find(g => g.id === selId) ?? groups[0];
  const members = selected ? staff.filter(s => belongs(s, selected.key)) : [];
  const shown = members.filter(s => !q || (s.name + s.code).toLowerCase().includes(q.toLowerCase()));
  const opened = members.find(s => s.id === openId);

  const presentIn = (list: StaffMember[]): number => list.filter(s => PRESENT.includes(statusOf(s))).length;
  const presentNow = presentIn(members);
  const leaveNow = members.filter(s => statusOf(s) === 'Leave').length;
  const absentNow = members.filter(s => statusOf(s) === 'Absent').length;
  const payroll = members.reduce((sum, s) => sum + monthly(s), 0);

  // ---------- One-line breakdown ----------
  function chips(title: string, getter: (s: StaffMember) => string): ReactNode {
    const map = new Map<string, number>();
    members.forEach(s => { const k = getter(s) || 'Unassigned'; map.set(k, (map.get(k) ?? 0) + 1); });
    const items = [...map.entries()].sort((a, b) => b[1] - a[1]);
    if (items.length === 0) return null;
    return (
      <div key={title} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5 }}>
        <span style={{ color: 'var(--mut)', minWidth: 78 }}>{title}</span>
        {items.slice(0, 5).map(([k, n]) => (
          <span key={k} style={{ padding: '2px 9px', borderRadius: 999, background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 600 }}>
            {k} {n}
          </span>
        ))}
        {items.length > 5 && <span style={{ color: 'var(--mut)' }}>+{items.length - 5} more</span>}
      </div>
    );
  }

  // ---------- Actions ----------
  function pick(k: Kind): void { setKind(k); setSelId(''); setQ(''); setOpenId(''); setDraft(null); setMsg(''); setErr(''); }
  function startAdd(): void { setMsg(''); setErr(''); setDraft({ name: '', extra: kind === 'roles' ? 'None' : '', active: true }); }
  function startEdit(g: Group): void { setMsg(''); setErr(''); setDraft({ id: g.id, name: g.name, extra: g.raw, active: g.active }); }

  function save(): void {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) { setErr(`Enter a ${tab.one} name.`); return; }
    if (groups.some(g => g.id !== draft.id && g.name.toLowerCase() === name.toLowerCase())) { setErr(`This ${tab.one} already exists.`); return; }
    const old = groups.find(g => g.id === draft.id);
    const id = draft.id ?? uid(kind === 'departments' ? 'd' : kind === 'roles' ? 'r' : 'b');

    if (kind === 'departments') {
      org.saveDepartment({ id, name, headId: draft.extra, active: draft.active });
      if (old && old.name !== name) {
        staff.filter(s => s.dept === old.name).forEach(s => updateStaff(s.id, { dept: name }));
        act(`Department renamed: ${old.name} to ${name}`, d => ({ ...d, employees: d.employees.map(e => (e.dept === old.name ? { ...e, dept: name } : e)) }));
      }
    } else if (kind === 'roles') {
      org.saveRole({ id, name, crmAccess: draft.extra as CrmLevel, active: draft.active });
      if (old && old.name !== name) staff.filter(s => s.role === old.name).forEach(s => updateStaff(s.id, { role: name }));
    } else {
      if (draft.id) act(`Branch renamed: ${name}`, d => ({ ...d, branches: d.branches.map(b => (b.id === id ? { ...b, name } : b)) }));
      else act(`Branch added: ${name}`, d => ({ ...d, branches: [...d.branches, { id, name }] }));
      org.setBranchManager(id, draft.extra);
    }
    setSelId(id);
    setMsg(`${name} ${old ? 'updated' : 'added'}.`);
    setErr('');
    setDraft(null);
  }

  function remove(g: Group): void {
    const used = staff.filter(s => belongs(s, g.key)).length;
    if (used > 0) { setMsg(''); setErr(`${g.name} still has ${used} employee(s). Move them first.`); return; }
    if (kind === 'departments') org.removeDepartment(g.id);
    else if (kind === 'roles') org.removeRole(g.id);
    else act(`Branch removed: ${g.name}`, d => ({ ...d, branches: d.branches.filter(b => b.id !== g.id) }));
    setSelId('');
    setErr('');
    setMsg(`${g.name} deleted.`);
  }

  function move(s: StaffMember, v: string): void {
    if (kind === 'departments') {
      updateStaff(s.id, { dept: v });
      act(`Department changed: ${s.name}`, d => ({ ...d, employees: d.employees.map(e => (e.id === s.id ? { ...e, dept: v } : e)) }));
    } else if (kind === 'roles') {
      updateStaff(s.id, { role: v });
    } else {
      updateStaff(s.id, { branchId: v });
      act(`Branch changed: ${s.name}`, d => ({ ...d, employees: d.employees.map(e => (e.id === s.id ? { ...e, branchId: v } : e)) }));
    }
    setErr('');
    setMsg(`${s.name} moved.`);
  }

  const moveOptions: { value: string; label: string }[] =
    kind === 'departments'
      ? [{ value: '', label: 'Unassigned' }, ...org.departments.filter(d => d.active).map(d => ({ value: d.name, label: d.name }))]
      : kind === 'roles'
      ? [{ value: '', label: 'Unassigned' }, ...org.roles.filter(r => r.active).map(r => ({ value: r.name, label: r.name }))]
      : db.branches.map(b => ({ value: b.id, label: b.name }));

  const miniStat = (label: string, value: string | number, color?: string): ReactNode => (
    <div style={{ ...box, padding: '8px 12px' }}>
      <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
    </div>
  );

  return (
    <div style={{ height: 'calc(100vh - 130px)', minHeight: 440, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      {/* ---------- Top bar ---------- */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.key} type="button" className={t.key === kind ? 'primary' : 'mini'} onClick={() => pick(t.key)}>
            {t.label} ({t.key === 'departments' ? org.departments.length : t.key === 'roles' ? org.roles.length : db.branches.length})
          </button>
        ))}
        {msg && <span className="att-note" role="status" style={{ marginLeft: 'auto' }}>{msg}</span>}
        {err && <span style={{ color: 'var(--bad)', marginLeft: 'auto', fontSize: 13 }}>{err}</span>}
      </div>

      <div style={{ display: 'flex', gap: 12, flex: 1, minHeight: 0 }}>
        {/* ---------- LEFT: list ---------- */}
        <div style={{ ...box, width: 250, flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid var(--line)' }}>
            <b>{tab.label}</b>
            <button type="button" className="primary" onClick={startAdd}>+ Add</button>
          </div>
          <div style={{ overflowY: 'auto', padding: 8, flex: 1 }}>
            {groups.map(g => {
              const list = staff.filter(s => belongs(s, g.key));
              const on = selected?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => { setSelId(g.id); setQ(''); setOpenId(''); setErr(''); setMsg(''); }}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                    width: '100%', textAlign: 'left', padding: '9px 10px', marginBottom: 4,
                    borderRadius: 9, cursor: 'pointer', color: 'inherit',
                    border: '1px solid ' + (on ? 'var(--brand)' : 'transparent'),
                    background: on ? 'var(--brand-soft)' : 'transparent',
                  }}
                >
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {g.name}{g.active ? '' : ' (off)'}
                    </b>
                    <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>{presentIn(list)} of {list.length} present</span>
                  </span>
                  <span style={{ fontWeight: 700, color: on ? 'var(--brand)' : 'var(--mut)' }}>{list.length}</span>
                </button>
              );
            })}
            {groups.length === 0 && <p style={{ color: 'var(--mut)', margin: 8 }}>Nothing yet. Click + Add.</p>}
          </div>
        </div>

        {/* ---------- RIGHT: details ---------- */}
        <div style={{ ...box, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: 12, minHeight: 0 }}>
          {selected ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0 }}>{selected.name}</h3>
                  <div style={{ color: 'var(--mut)', fontSize: 12.5 }}>{selected.sub}</div>
                </div>
                {!selected.fixed && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="mini" onClick={() => startEdit(selected)}>Edit</button>
                    <button type="button" className="mini" onClick={() => remove(selected)}>Delete</button>
                  </div>
                )}
              </div>

              {draft && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: 10, borderRadius: 10, background: 'var(--brand-soft)' }}>
                  <input
                    value={draft.name}
                    onChange={e => setDraft({ ...draft, name: e.target.value })}
                    placeholder={`${tab.one} name`}
                    autoFocus
                  />
                  {kind === 'roles' ? (
                    <select value={draft.extra} onChange={e => setDraft({ ...draft, extra: e.target.value })} aria-label={tab.extraLabel}>
                      <option>None</option><option>Limited</option><option>Full</option>
                    </select>
                  ) : (
                    <select value={draft.extra} onChange={e => setDraft({ ...draft, extra: e.target.value })} aria-label={tab.extraLabel}>
                      <option value="">{tab.extraLabel}: none</option>
                      {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  )}
                  {kind !== 'branches' && (
                    <label style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <input type="checkbox" checked={draft.active} onChange={e => setDraft({ ...draft, active: e.target.checked })} />
                      Active
                    </label>
                  )}
                  <button type="button" className="primary" onClick={save}>Save</button>
                  <button type="button" onClick={() => { setDraft(null); setErr(''); }}>Cancel</button>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                {miniStat('Employees', members.length)}
                {miniStat('Present today', presentNow, 'var(--ok)')}
                {miniStat('Absent / leave', `${absentNow} / ${leaveNow}`, 'var(--bad)')}
                {miniStat('Est. payroll / month', inr(payroll))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {kind !== 'departments' && chips('Departments', s => s.dept)}
                {kind !== 'roles' && chips('Roles', s => s.role)}
                {kind !== 'branches' && chips('Branches', s => (s.branchId ? branchName(db, s.branchId) : ''))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <b>Employees ({shown.length})</b>
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or ID" aria-label="Search employee" />
              </div>

              {/* Table: fixed width, no sideways scroll; only rows scroll if many */}
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', border: '1px solid var(--line)', borderRadius: 10 }}>
                <table style={{ width: '100%', tableLayout: 'fixed' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '34%' }}>Employee</th>
                      <th style={{ width: '24%' }}>{kind === 'departments' ? 'Role' : kind === 'roles' ? 'Department' : 'Dept / Role'}</th>
                      <th style={{ width: '16%' }}>Today</th>
                      <th style={{ width: '26%' }}>Move to {tab.one}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pg.slice(shown).map(s => (
                      <tr
                        key={s.id}
                        style={{ cursor: 'pointer', background: openId === s.id ? 'var(--brand-soft)' : undefined }}
                        onClick={() => setOpenId(openId === s.id ? '' : s.id)}
                      >
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span
                              style={{
                                width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0,
                                background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 700, fontSize: 11,
                              }}
                            >
                              {initials(s.name)}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</b>
                              <span style={{ color: 'var(--mut)', fontSize: 11.5 }}>{s.code}</span>
                            </div>
                          </div>
                        </td>
                        <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {kind === 'departments' ? s.role || '-' : kind === 'roles' ? s.dept || '-' : `${s.dept || '-'} / ${s.role || '-'}`}
                        </td>
                        <td>{statusOf(s) === '-' ? '-' : <Badge t={statusOf(s)} />}</td>
                        <td onClick={e => e.stopPropagation()}>
                          <select
                            style={{ width: '100%' }}
                            value={kind === 'departments' ? s.dept : kind === 'roles' ? s.role : s.branchId}
                            onChange={e => move(s, e.target.value)}
                            aria-label={`Move ${s.name}`}
                          >
                            {moveOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                    {shown.length === 0 && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--mut)' }}>No employees here.</td></tr>
                    )}
                  </tbody><tfoot><Pager pg={pg} total={shown.length} cols={4} /></tfoot>
                </table>
              </div>

              {/* Detail strip: fixed place, so the layout never jumps */}
              <div style={{ fontSize: 12.5, color: 'var(--mut)', minHeight: 20 }}>
                {opened ? (
                  <span style={{ color: 'inherit' }}>
                    <b style={{ color: 'var(--ink, inherit)' }}>{opened.name}</b>
                    {' | '}Phone: {opened.phone || '-'}
                    {' | '}Email: {opened.email || '-'}
                    {' | '}Joined: {opened.joinDate || '-'}
                    {' | '}{opened.employmentType}
                    {' | '}Salary: {inr(opened.baseSalary)} / {opened.salaryType.toLowerCase()}
                    {' | '}CRM: {opened.crmAccess ? 'Yes' : 'No'}
                  </span>
                ) : (
                  'Click an employee row to see phone, email, joined date and salary here.'
                )}
              </div>
            </>
          ) : (
            <p style={{ margin: 0, color: 'var(--mut)' }}>Add your first {tab.one} using the + Add button.</p>
          )}
        </div>
      </div>
    </div>
  );
}
