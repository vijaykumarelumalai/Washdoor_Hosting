import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Badge, Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { branchName, dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import { monthlyEstimate, useStaff } from './staffStore';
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
const inr = (n: number): string => 'Rs ' + Math.round(n).toLocaleString('en-IN');

export default function OrganizationPage({ onNotify }: { onNotify?: (msg: string) => void }): ReactNode {
  const { db, act } = useAttendanceDb();
  const { staff, updateStaff } = useStaff();
  const org = useOrg();
  const today = todayStr();

  const [kind, setKind] = useState<Kind>('departments');
  const [selId, setSelId] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { setDraft(null); setErr(''); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft]);

  const tab = TABS.find(t => t.key === kind) as (typeof TABS)[number];
  const staffName = (id: string): string => staff.find(s => s.id === id)?.name ?? '-';
  const statusOf = (s: StaffMember): string => {
    const e = db.employees.find(x => x.id === s.id);
    return e ? dayStatus(db, e, today).label : '-';
  };
  const belongs = (s: StaffMember, key: string): boolean =>
    kind === 'departments' ? s.dept === key : kind === 'roles' ? s.role === key : s.branchId === key;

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
  const payroll = members.reduce((sum, s) => sum + monthlyEstimate(s), 0);

  function chips(title: string, getter: (s: StaffMember) => string): ReactNode {
    const map = new Map<string, number>();
    members.forEach(s => { const k = getter(s) || 'Unassigned'; map.set(k, (map.get(k) ?? 0) + 1); });
    const items = [...map.entries()].sort((a, b) => b[1] - a[1]);
    if (items.length === 0) return null;
    return (
      <div key={title} className="staff-chips">
        <span className="staff-chip-lbl">{title}</span>
        {items.slice(0, 5).map(([k, n]) => (
          <span key={k} className="staff-chip">{k} ({n})</span>
        ))}
        {items.length > 5 && <span className="att-mut">+{items.length - 5} more</span>}
      </div>
    );
  }

  function pick(k: Kind): void { setKind(k); setSelId(''); setQ(''); setOpenId(''); setDraft(null); setErr(''); }
  function startAdd(): void { setErr(''); setDraft({ name: '', extra: kind === 'roles' ? 'None' : '', active: true }); }
  function startEdit(g: Group): void { setErr(''); setDraft({ id: g.id, name: g.name, extra: g.raw, active: g.active }); }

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
    onNotify?.(`${name} ${old ? 'updated' : 'added'}.`);
    setErr('');
    setDraft(null);
  }

  function remove(g: Group): void {
    const used = staff.filter(s => belongs(s, g.key)).length;
    if (used > 0) { onNotify?.(`${g.name} still has ${used} employee(s). Move them first.`); return; }
    if (kind === 'departments') org.removeDepartment(g.id);
    else if (kind === 'roles') org.removeRole(g.id);
    else act(`Branch removed: ${g.name}`, d => ({ ...d, branches: d.branches.filter(b => b.id !== g.id) }));
    setSelId('');
    onNotify?.(`${g.name} deleted.`);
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
    onNotify?.(`${s.name} moved.`);
  }

  const moveOptions: { value: string; label: string }[] =
    kind === 'departments'
      ? [{ value: '', label: 'Unassigned' }, ...org.departments.filter(d => d.active).map(d => ({ value: d.name, label: d.name }))]
      : kind === 'roles'
      ? [{ value: '', label: 'Unassigned' }, ...org.roles.filter(r => r.active).map(r => ({ value: r.name, label: r.name }))]
      : db.branches.map(b => ({ value: b.id, label: b.name }));

  return (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          {TABS.map(t => (
            <button key={t.key} type="button" className={`mini${t.key === kind ? ' on' : ''}`} onClick={() => pick(t.key)}>
              {t.label} ({t.key === 'departments' ? org.departments.length : t.key === 'roles' ? org.roles.length : db.branches.length})
            </button>
          ))}
        </div>
        <button type="button" className="primary" onClick={startAdd}>+ Add {tab.one}</button>
      </div>

      {selected && (
        <div className="att-stats">
          <Stat label="Employees" value={members.length} icon={<Icon name="daily" size={18} />} />
          <Stat label="Present today" value={presentNow} tone="ok" icon={<Icon name="check" size={18} />} />
          <Stat label="Absent / leave" value={`${absentNow} / ${leaveNow}`} tone={absentNow ? 'bad' : 'info'} icon={<Icon name="close" size={18} />} />
          <Stat label="Est. payroll / month" value={inr(payroll)} icon={<Icon name="payroll" size={18} />} />
        </div>
      )}

      <div className="staff-split">
        <Card title={tab.label} icon={<Icon name="branches" size={16} />}>
          <div className="staff-side-list">
            {groups.map(g => {
              const list = staff.filter(s => belongs(s, g.key));
              const on = selected?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  className={`staff-side-item${on ? ' on' : ''}`}
                  onClick={() => { setSelId(g.id); setQ(''); setOpenId(''); }}
                >
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {g.name}{g.active ? '' : ' (off)'}
                    </b>
                    <small>{presentIn(list)} of {list.length} present</small>
                  </span>
                  <span className="staff-side-count">{list.length}</span>
                </button>
              );
            })}
            {groups.length === 0 && <p className="att-empty">Nothing yet. Click + Add.</p>}
          </div>
        </Card>

        {selected ? (
          <Card
            title={selected.name}
            icon={<Icon name="branches" size={16} />}
            right={
              <div className="att-inline">
                <span className="att-note" style={{ marginBottom: 0, fontSize: 12.5 }}>{selected.sub}</span>
                {!selected.fixed && (
                  <>
                    <button type="button" className="mini" onClick={() => startEdit(selected)}>
                      <Icon name="edit" size={13} /> Edit
                    </button>
                    <button type="button" className="mini no" onClick={() => remove(selected)}>Delete</button>
                  </>
                )}
              </div>
            }
          >
            {kind !== 'departments' && chips('Departments', s => s.dept)}
            {kind !== 'roles' && chips('Roles', s => s.role)}
            {kind !== 'branches' && chips('Branches', s => (s.branchId ? branchName(db, s.branchId) : ''))}

            <div className="staff-filter-top" style={{ marginBottom: 12 }}>
              <b>Members ({shown.length})</b>
              <div className="staff-filter-actions" style={{ flex: '0 1 280px' }}>
                <div className="staff-search-wrap">
                  <Icon name="search" size={15} />
                  <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or ID..." aria-label="Search employee" />
                </div>
                {q && (
                  <button type="button" className="mini cancel" onClick={() => setQ('')}>
                    <Icon name="close" size={12} /> Clear
                  </button>
                )}
              </div>
            </div>

            <Tbl
              head={['Employee', kind === 'departments' ? 'Role' : kind === 'roles' ? 'Department' : 'Dept / Role', 'Today', `Move ${tab.one}`, 'Details']}
              defaultPageSize={8}
              empty="No employees here."
              rows={shown.map(s => [
                <div className="staff-emp" key={s.id}>
                  <span className="staff-avatar">{initials(s.name)}</span>
                  <div className="staff-emp-meta">
                    <b>{s.name}</b>
                    <small>{s.code}</small>
                  </div>
                </div>,
                kind === 'departments' ? s.role || '-' : kind === 'roles' ? s.dept || '-' : `${s.dept || '-'} / ${s.role || '-'}`,
                statusOf(s) === '-' ? '-' : <Badge t={statusOf(s)} />,
                <select
                  value={kind === 'departments' ? s.dept : kind === 'roles' ? s.role : s.branchId}
                  onChange={e => move(s, e.target.value)}
                  aria-label={`Move ${s.name}`}
                >
                  {moveOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>,
                <button type="button" className={`mini${openId === s.id ? ' on' : ''}`} onClick={() => setOpenId(openId === s.id ? '' : s.id)}>
                  <Icon name="eye" size={13} /> {openId === s.id ? 'Hide' : 'Info'}
                </button>,
              ])}
            />

            {opened && (
              <div className="att-preview-line" style={{ marginTop: 12 }}>
                <b>{opened.name}</b>
                {' • '}Phone: {opened.phone || '-'}
                {' • '}Email: {opened.email || '-'}
                {' • '}Joined: {opened.joinDate || '-'}
                {' • '}{opened.employmentType}
                {' • '}Salary: {inr(opened.baseSalary)} / {opened.salaryType.toLowerCase()}
                {' • '}CRM: {opened.crmAccess ? 'Yes' : 'No'}
              </div>
            )}
          </Card>
        ) : (
          <Card title={tab.label}><p className="att-empty">Add your first {tab.one} using + Add.</p></Card>
        )}
      </div>

      {draft && (
        <div
          className="att-modal-overlay"
          onClick={() => { setDraft(null); setErr(''); }}
          role="dialog"
          aria-modal="true"
          aria-label={draft.id ? `Edit ${tab.one}` : `Add ${tab.one}`}
        >
          <div className="att-modal" onClick={e => e.stopPropagation()} style={{ width: 'min(520px, 100%)' }}>
            <div className="att-modal-head">
              <h3>{draft.id ? `Edit ${tab.one}` : `Add ${tab.one}`}</h3>
              <button type="button" className="att-modal-close" onClick={() => { setDraft(null); setErr(''); }} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="att-form">
                <Fld label={`${tab.one[0].toUpperCase()}${tab.one.slice(1)} name *`}>
                  <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder={`Enter ${tab.one} name`} autoFocus />
                </Fld>
                <Fld label={tab.extraLabel}>
                  {kind === 'roles' ? (
                    <select value={draft.extra} onChange={e => setDraft({ ...draft, extra: e.target.value })}>
                      <option>None</option><option>Limited</option><option>Full</option>
                    </select>
                  ) : (
                    <select value={draft.extra} onChange={e => setDraft({ ...draft, extra: e.target.value })}>
                      <option value="">None</option>
                      {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  )}
                </Fld>
                {kind !== 'branches' && (
                  <label className="staff-check">
                    <input type="checkbox" checked={draft.active} onChange={e => setDraft({ ...draft, active: e.target.checked })} />
                    Active
                  </label>
                )}
              </div>
              {err && <div className="staff-err" role="alert">{err}</div>}
            </div>
            <div className="att-modal-foot">
              <button type="button" className="cancel" onClick={() => { setDraft(null); setErr(''); }}>Cancel</button>
              <button type="button" className="primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
