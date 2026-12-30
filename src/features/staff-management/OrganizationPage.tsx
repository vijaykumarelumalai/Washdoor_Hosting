import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Badge, Card, Fld, Icon, Stat, Tbl } from './attendance/attendanceUi';
import { dayStatus, todayStr, useAttendanceDb } from './attendance/attendanceEngine';
import { Branches } from './attendance/AttendanceAdminViews';
import type { ActFn, AttendanceDb, ViewProps } from './attendance/attendance.types';
import { monthlyEstimate, useStaff } from './staffStore';
import { useOrg } from './orgStore';
import StaffSelect from './StaffSelect';
import EmployeeViewProfile from './EmployeeViewProfile';
import { confirmDialog } from './confirmDialog';
import { matchesSearch } from './tableSearch';
import { useStaffPrefs } from './staffPrefs';
import type { CrmLevel } from './orgStore';
import type { StaffMember } from './staff.types';
import { staffBranchLabel } from './staffApiAdapter';
import { StoreRefreshError } from '@/services/storeService';
import { staffErrorMessage } from '@/features/staff-management/hooks/staffHookUtils';

type Kind = 'departments' | 'roles' | 'branches';
type OrgTab = Kind | 'branch_mgmt';
interface Draft { id?: string; name: string; extra: string; active: boolean }
interface Group { id: string; key: string; name: string; sub: string; raw: string; active: boolean; fixed?: boolean }

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const TABS: { key: Kind; labelKey: string; label: string; addKey: string; addLabel: string; one: string; extraLabel: string }[] = [
  { key: 'departments', labelKey: 'staff_org_depts', label: 'Departments', addKey: 'staff_org_add_dept', addLabel: '+ Add department', one: 'department', extraLabel: 'Department head' },
  { key: 'roles', labelKey: 'staff_org_roles', label: 'Roles', addKey: 'staff_org_add_role', addLabel: '+ Add role', one: 'role', extraLabel: 'Default CRM access' },
  { key: 'branches', labelKey: 'staff_org_branches', label: 'Branches', addKey: 'staff_org_add_branch', addLabel: '+ Add branch', one: 'branch', extraLabel: 'Branch manager' },
];

const uid = (p: string): string => p + Date.now().toString(36);
const initials = (name: string): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const ORG_TAB_STORAGE_KEY = 'washdoor_staff_org_tab';

function readStoredOrgTab(fallback: OrgTab): OrgTab {
  try {
    const raw = localStorage.getItem(ORG_TAB_STORAGE_KEY);
    if (raw === 'departments' || raw === 'roles' || raw === 'branches' || raw === 'branch_mgmt') {
      return raw;
    }
  } catch {
    /* ignore storage errors */
  }
  return fallback;
}

export default function OrganizationPage({
  onNotify,
  attDb,
  attAct,
  reload,
  mergeRecords,
  initialTab,
}: {
  onNotify?: (msg: string) => void;
  attDb?: AttendanceDb;
  attAct?: ActFn;
  reload?: ViewProps['reload'];
  mergeRecords?: ViewProps['mergeRecords'];
  initialTab?: OrgTab;
}): ReactNode {
  const localAtt = useAttendanceDb();
  const db = attDb ?? localAtt.db;
  const act = attAct ?? localAtt.act;
  const effectiveReload = reload ?? localAtt.reload;
  const effectiveMergeRecords = mergeRecords ?? localAtt.mergeRecords;
  const { staff, loading, error, reload: reloadStaff, updateStaff } = useStaff();
  const { formatMoney, t } = useStaffPrefs();
  const inr = (n: number): string => formatMoney(n);
  const org = useOrg();
  const today = todayStr();

  const [activeTab, setActiveTab] = useState<OrgTab>(() => initialTab ?? readStoredOrgTab('departments'));
  const kind: Kind = activeTab === 'branch_mgmt' ? 'branches' : activeTab;
  const [selId, setSelId] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState('');
  const [profileEmpId, setProfileEmpId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [savingOrg, setSavingOrg] = useState(false);
  const [branchRefreshRetryOnly, setBranchRefreshRetryOnly] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!draft && !profileEmpId) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (profileEmpId) setProfileEmpId('');
        else { setDraft(null); setErr(''); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft, profileEmpId]);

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
      ? org.departments.map(d => ({ id: d.id, key: d.name, name: d.name, sub: d.headId ? `${staffName(d.headId)}` : t('staff_no_head', 'No head assigned'), raw: d.headId, active: d.active }))
      : kind === 'roles'
      ? org.roles.map(r => ({ id: r.id, key: r.name, name: r.name, sub: 'CRM: ' + r.crmAccess, raw: r.crmAccess, active: r.active }))
      : org.stores.map(store => ({
          id: store.id, key: store.id, name: store.name,
          sub: org.branchManagers[store.id] ? `${staffName(org.branchManagers[store.id])}` : t('staff_no_manager', 'No manager assigned'),
          raw: org.branchManagers[store.id] ?? '', active: true,
        }));
  if (kind !== 'branches' && staff.some(s => !(kind === 'departments' ? s.dept : s.role))) {
    groups = [...groups, { id: '__none', key: '', name: t('staff_unassigned', 'Unassigned'), sub: 'Employees without a ' + tab.one, raw: '', active: true, fixed: true }];
  }

  const selected = groups.find(g => g.id === selId) ?? groups[0];
  const members = selected ? staff.filter(s => belongs(s, selected.key)) : [];
  const shown = members.filter(s => matchesSearch(q, [s.name, s.code, s.role, s.dept, statusOf(s), kind === 'branches' ? staffBranchLabel(s.branchId, db, org.stores) : '']));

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

  function pick(k: OrgTab): void {
    setActiveTab(k);
    try {
      localStorage.setItem(ORG_TAB_STORAGE_KEY, k);
    } catch {
      /* ignore storage errors */
    }
    setSelId('');
    setQ('');
    setOpenId('');
    setProfileEmpId('');
    setDraft(null);
    setErr('');
  }
  function startAdd(): void { setErr(''); setBranchRefreshRetryOnly(false); setDraft({ name: '', extra: kind === 'roles' ? 'None' : '', active: true }); }
  function startEdit(g: Group): void { setErr(''); setBranchRefreshRetryOnly(false); setDraft({ id: g.id, name: g.name, extra: g.raw, active: g.active }); }

  async function retryBranchRefresh(): Promise<void> {
    if (savingOrg) return;
    try {
      setSavingOrg(true);
      await org.reloadStores();
      setBranchRefreshRetryOnly(false);
      setErr('');
      setDraft(null);
      onNotify?.('Branch list refreshed.');
    } catch (caught) {
      setErr(staffErrorMessage(caught));
    } finally {
      setSavingOrg(false);
    }
  }

  async function save(): Promise<void> {
    if (!draft || savingOrg) return;
    if (branchRefreshRetryOnly) {
      await retryBranchRefresh();
      return;
    }
    const name = draft.name.trim();
    if (!name) { setErr(`Enter a ${tab.one} name.`); return; }
    if (groups.some(g => g.id !== draft.id && g.name.toLowerCase() === name.toLowerCase())) { setErr(`This ${tab.one} already exists.`); return; }
    const old = groups.find(g => g.id === draft.id);
    const id = draft.id ?? uid(kind === 'departments' ? 'd' : kind === 'roles' ? 'r' : 'b');

    try {
      setSavingOrg(true);
      let nextSelectedId = id;
      if (kind === 'departments') {
        await org.saveDepartment({ id, name, headId: draft.extra, active: draft.active });
        if (old && old.name !== name) {
          await Promise.all(staff.filter(s => s.dept === old.name).map(s => updateStaff(s.id, { dept: name })));
          act(`Department renamed: ${old.name} to ${name}`, d => ({ ...d, employees: d.employees.map(e => (e.dept === old.name ? { ...e, dept: name } : e)) }));
        }
      } else if (kind === 'roles') {
        await org.saveRole({ id, name, crmAccess: draft.extra as CrmLevel, active: draft.active });
        if (old && old.name !== name) {
          await Promise.all(staff.filter(s => s.role === old.name).map(s => updateStaff(s.id, { role: name })));
        }
      } else {
        const savedBranch = draft.id
          ? await org.updateBranch(draft.id, { name, branchManagerEmployeeId: draft.extra || undefined })
          : await org.createBranch({ name, branchManagerEmployeeId: draft.extra || undefined });
        nextSelectedId = savedBranch.id;
      }
      setSelId(nextSelectedId);
      onNotify?.(`${name} ${old ? 'updated' : 'added'}.`);
      setErr('');
      setBranchRefreshRetryOnly(false);
      setDraft(null);
    } catch (caught) {
      if (caught instanceof StoreRefreshError) {
        setSelId(caught.createdStore.id);
        setBranchRefreshRetryOnly(true);
      }
      setErr(staffErrorMessage(caught));
    } finally {
      setSavingOrg(false);
    }
  }

  async function remove(g: Group): Promise<void> {
    const used = staff.filter(s => belongs(s, g.key)).length;
    if (used > 0) { onNotify?.(`${g.name} still has ${used} employee(s). Move them first.`); return; }
    if (!(await confirmDialog(`Delete ${g.name}? This cannot be undone.`))) return;
    try {
      if (kind === 'departments') await org.removeDepartment(g.id);
      else if (kind === 'roles') await org.removeRole(g.id);
      else await org.removeBranch(g.id);
      setSelId('');
      onNotify?.(`${g.name} deleted.`);
    } catch (caught) {
      onNotify?.(staffErrorMessage(caught));
    }
  }

  async function move(s: StaffMember, v: string): Promise<void> {
    try {
      if (kind === 'departments') {
        await updateStaff(s.id, { dept: v });
        act(`Department changed: ${s.name}`, d => ({ ...d, employees: d.employees.map(e => (e.id === s.id ? { ...e, dept: v } : e)) }));
      } else if (kind === 'roles') {
        await updateStaff(s.id, { role: v });
      } else {
        await updateStaff(s.id, { branchId: v });
        act(`Branch changed: ${s.name}`, d => ({ ...d, employees: d.employees.map(e => (e.id === s.id ? { ...e, branchId: v } : e)) }));
      }
      onNotify?.(`${s.name} moved.`);
    } catch (caught) {
      onNotify?.(staffErrorMessage(caught));
    }
  }

  const moveOptions: { value: string; label: string }[] =
    kind === 'departments'
      ? [{ value: '', label: 'Unassigned' }, ...org.departments.filter(d => d.active).map(d => ({ value: d.name, label: d.name }))]
      : kind === 'roles'
      ? [{ value: '', label: 'Unassigned' }, ...org.roles.filter(r => r.active).map(r => ({ value: r.name, label: r.name }))]
      : org.stores.map(s => ({ value: s.id, label: s.name }));

  return (
    <>
      <div className="att-filter-bar staff-org-bar">
        <div className="staff-org-tabs" role="tablist" aria-label="Organization sections">
          {TABS.map(tb => {
            const tabCount =
              tb.key === 'departments'
                ? (org.loading && org.departments.length === 0 ? '...' : org.departments.length)
                : tb.key === 'roles'
                  ? (org.loading && org.roles.length === 0 ? '...' : org.roles.length)
                  : org.stores.length;
            const tabIcon = tb.key === 'departments' ? 'daily' : tb.key === 'roles' ? 'shifts' : 'branches';
            const isActive = tb.key === activeTab;
            return (
              <button
                key={tb.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`staff-org-tab${isActive ? ' on' : ''}`}
                onClick={() => pick(tb.key)}
              >
                <Icon name={tabIcon} size={14} />
                <span>{t(tb.labelKey, tb.label)}</span>
                <span className="staff-org-tab-cnt">{tabCount}</span>
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'branch_mgmt'}
            className={`staff-org-tab${activeTab === 'branch_mgmt' ? ' on' : ''}`}
            onClick={() => pick('branch_mgmt')}
          >
            <Icon name="reports" size={14} />
            <span>Branch Attendance</span>
          </button>
        </div>
        {activeTab !== 'branch_mgmt' && (
          <button type="button" className="primary" onClick={startAdd}>{t(tab.addKey, tab.addLabel)}</button>
        )}
      </div>

      {activeTab === 'branch_mgmt' ? (
        <Branches
          db={db}
          act={act}
          onNotify={onNotify}
          reload={effectiveReload}
          mergeRecords={effectiveMergeRecords}
        />
      ) : (
      <>
      {(error || org.error) && !loading && !org.loading && (
        <div className="staff-err" role="alert">
          <span>{error || org.error}</span>
          <button type="button" className="mini" onClick={() => { void Promise.all([reloadStaff(), org.reloadStores()]); }}>
            {t('staff_refresh', 'Refresh')}
          </button>
        </div>
      )}

      {selected && (
        <div className="att-stats">
          <Stat label={t('staff_employees_lbl', 'Employees')} value={members.length} icon={<Icon name="daily" size={18} />} />
          <Stat label={t('staff_present_today', 'Present today')} value={presentNow} tone="ok" icon={<Icon name="check" size={18} />} />
          <Stat label={t('staff_absent_leave', 'Absent / leave')} value={`${absentNow} / ${leaveNow}`} tone={absentNow ? 'bad' : 'info'} icon={<Icon name="close" size={18} />} />
          <Stat label={t('staff_est_payroll', 'Est. payroll / month')} value={inr(payroll)} icon={<Icon name="payroll" size={18} />} />
        </div>
      )}

      <div className="staff-split">
        <Card title={t(tab.labelKey, tab.label)} icon={<Icon name="branches" size={16} />}>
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
                    <small>{t('staff_present_of_total', { present: presentIn(list), total: list.length })}</small>
                  </span>
                  <span className="staff-side-count">{list.length}</span>
                </button>
              );
            })}
            {groups.length === 0 && (
              <p className="att-empty">
                {loading || org.loading ? `Loading ${tab.label.toLowerCase()}...` : 'Nothing yet.'}
              </p>
            )}
          </div>
        </Card>

        {selected ? (
          <Card
            title={selected.name}
            icon={<Icon name="branches" size={16} />}
            right={
              <div className="att-inline">
                <span className="staff-org-sub-pill">
                  <span>{kind === 'departments' ? 'Head:' : kind === 'branches' ? 'Manager:' : 'Access:'}</span>
                  <strong>{selected.sub}</strong>
                </span>
                {!selected.fixed && (
                  <>
                    <button type="button" className="mini" onClick={() => startEdit(selected)}>
                      <Icon name="edit" size={13} /> {t('staff_edit', 'Edit')}
                    </button>
                    <button type="button" className="mini no" onClick={() => remove(selected)}>
                      <Icon name="close" size={13} /> {t('staff_delete', 'Delete')}
                    </button>
                  </>
                )}
              </div>
            }
          >
            <div className="staff-split-body">
              <div className="staff-org-chips-box">
                <div className="staff-org-chips-list">
                  {kind !== 'departments' && chips(t('staff_org_depts', 'Departments'), s => s.dept)}
                  {kind !== 'roles' && chips(t('staff_org_roles', 'Roles'), s => s.role)}
                  {kind !== 'branches' && chips(t('staff_org_branches', 'Branches'), s => staffBranchLabel(s.branchId, db, org.stores))}
                </div>
                <div className="staff-org-search-actions">
                  <div className="staff-search-wrap">
                    <Icon name="search" size={15} />
                    <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('staff_ph_search_id', 'Search name or ID...')} aria-label="Search employee" />
                  </div>
                  {q && (
                    <button type="button" className="mini cancel" onClick={() => setQ('')}>
                      <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
                    </button>
                  )}
                </div>
              </div>

              <Tbl
                resizable
                resizeKey={`washdoor_staff_org_${kind}_col_widths`}
                head={[
                  t('staff_col_employee', 'Employee'),
                  kind === 'departments' ? t('staff_col_role', 'Role') : kind === 'roles' ? t('staff_col_department', 'Department') : t('staff_col_dept_role', 'Dept / Role'),
                  t('staff_col_today', 'Today'),
                  kind === 'departments' ? t('staff_move_dept', 'Move department') : kind === 'roles' ? t('staff_move_role', 'Move role') : t('staff_move_branch', 'Move branch'),
                  t('staff_col_details', 'Details'),
                ]}
                defaultPageSize={8}
                empty={loading && staff.length === 0 ? 'Loading employees...' : t('staff_no_emp_here', 'No employees here.')}
                rowClasses={shown.map(s => (openId === s.id ? 'staff-org-row-open' : ''))}
                renderExpandedRow={idx => {
                  const m = shown[idx];
                  if (!m || m.id !== openId) return null;
                  return (
                    <div className="staff-org-detail-card">
                      <div className="staff-org-detail-head">
                        <div className="staff-org-detail-title">
                          <span className="staff-avatar">{initials(m.name)}</span>
                          <div>
                            <b>{m.name}</b>
                            <span className="staff-org-detail-code">{m.code}</span>
                            <span className="att-mut">{m.role || 'Staff'} · {m.dept || 'Unassigned'}</span>
                          </div>
                        </div>
                        <div className="att-inline">
                          <span className={`att-badge ${m.status === 'Active' ? 't-present' : m.status === 'Probation' ? 't-pending' : m.status === 'On Leave' ? 't-leave' : 't-absent'}`}>
                            {m.status}
                          </span>
                          <span className="att-badge t-leave">{m.employmentType}</span>
                          <button type="button" className="mini" onClick={() => setProfileEmpId(m.id)}>
                            <Icon name="eye" size={12} /> Full Profile
                          </button>
                          <button type="button" className="mini" onClick={() => setOpenId('')} aria-label={`Hide details for ${m.name}`}>
                            <Icon name="close" size={12} /> {t('staff_hide', 'Hide')}
                          </button>
                        </div>
                      </div>
                      <div className="staff-org-detail-grid">
                        <div className="staff-org-detail-item">
                          <span>Phone</span>
                          <strong>{m.phone || '-'}</strong>
                        </div>
                        <div className="staff-org-detail-item">
                          <span>Email</span>
                          <strong>{m.email || '-'}</strong>
                        </div>
                        <div className="staff-org-detail-item">
                          <span>Joined</span>
                          <strong>{m.joinDate || '-'}</strong>
                        </div>
                        <div className="staff-org-detail-item">
                          <span>Salary</span>
                          <strong>{inr(m.baseSalary)} / {m.salaryType.toLowerCase()}</strong>
                        </div>
                        <div className="staff-org-detail-item">
                          <span>{t('staff_col_branch', 'Branch')}</span>
                          <strong>{staffBranchLabel(m.branchId, db, org.stores)}</strong>
                        </div>
                        <div className="staff-org-detail-item">
                          <span>CRM Access</span>
                          <strong>{m.crmAccess ? (m.username ? `Yes (@${m.username})` : 'Yes') : 'No'}</strong>
                        </div>
                      </div>
                    </div>
                  );
                }}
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
                  <StaffSelect
                    size="sm"
                    value={kind === 'departments' ? s.dept : kind === 'roles' ? s.role : s.branchId}
                    onChange={v => move(s, v)}
                    options={moveOptions}
                    aria-label={`Move ${s.name}`}
                  />,
                  <button type="button" className={`mini${openId === s.id ? ' on' : ''}`} onClick={() => setOpenId(openId === s.id ? '' : s.id)}>
                    <Icon name="eye" size={13} /> {openId === s.id ? t('staff_hide', 'Hide') : t('staff_info', 'Info')}
                  </button>,
                ])}
              />
            </div>
          </Card>
        ) : (
          <Card title={tab.label}>
            <p className="att-empty">
              {loading || org.loading ? `Loading ${tab.label.toLowerCase()}...` : `Add your first ${tab.one} using + Add.`}
            </p>
          </Card>
        )}
      </div>

      {profileEmpId && (() => {
        const viewed = staff.find(x => x.id === profileEmpId);
        if (!viewed) return null;
        const viewedShiftObj = db.shifts.find(sh => sh.id === viewed.shiftId);
        const viewedShift = viewedShiftObj
          ? `${viewedShiftObj.name} (${viewedShiftObj.start}-${viewedShiftObj.end})`
          : t('staff_not_assigned', 'Not assigned');
        return (
          <div
            className="att-modal-overlay att-view-modal-overlay"
            onClick={() => setProfileEmpId('')}
            role="dialog"
            aria-modal="true"
            aria-label={`Profile: ${viewed.name}`}
          >
            <div className="att-modal staff-emp-modal staff-emp-dialog" onClick={e => e.stopPropagation()}>
              <div className="att-modal-head">
                <div className="att-inline">
                  <h3>{viewed.name} ({viewed.code})</h3>
                  <span className={`att-badge ${viewed.status === 'Active' ? 't-present' : viewed.status === 'Probation' ? 't-pending' : viewed.status === 'On Leave' ? 't-leave' : 't-absent'}`}>
                    {viewed.status}
                  </span>
                </div>
                <button type="button" className="att-modal-close" onClick={() => setProfileEmpId('')} aria-label={t('staff_close', 'Close')}>
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div className="att-modal-body staff-vp-modal-body">
                <EmployeeViewProfile
                  employee={viewed}
                  branch={staffBranchLabel(viewed.branchId, db, org.stores)}
                  shiftLabel={viewedShift}
                />
              </div>
              <div className="att-modal-foot staff-vp-modal-foot">
                <div className="staff-vp-foot-actions">
                  <button type="button" className="cancel" onClick={() => setProfileEmpId('')}>{t('staff_close', 'Close')}</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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
                    <StaffSelect
                      value={draft.extra}
                      onChange={v => setDraft({ ...draft, extra: v })}
                      options={['None', 'Limited', 'Full']}
                      aria-label={tab.extraLabel}
                    />
                  ) : (
                    <StaffSelect
                      value={draft.extra}
                      onChange={v => setDraft({ ...draft, extra: v })}
                      placeholder="None"
                      options={staff.map(s => ({ value: s.id, label: s.name }))}
                      aria-label={tab.extraLabel}
                    />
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
              <button type="button" className="cancel" disabled={savingOrg} onClick={() => { setDraft(null); setErr(''); setBranchRefreshRetryOnly(false); }}>{t('staff_cancel', 'Cancel')}</button>
              <button type="button" className="primary" disabled={savingOrg} onClick={() => { void save(); }}>
                {savingOrg ? 'Saving...' : branchRefreshRetryOnly ? 'Retry Refresh' : t('staff_save', 'Save')}
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </>
  );
}
