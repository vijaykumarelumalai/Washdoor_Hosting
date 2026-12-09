import { useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import type {
  ActivityCategory,
  AttendanceDb,
  DecisionStatus,
  ExportFormat,
  HolidayCategory,
  NotificationChannel,
  NotificationRecipient,
  RegularizationType,
  ViewProps,
} from './attendance.types';
import {
  DAYS,
  addDays,
  branchName,
  buildSummaryVariables,
  calc,
  dateOf,
  dayStatus,
  dedupeOtRequests,
  dow,
  empOf,
  exportTabularData,
  filterLogsByCategory,
  getNotes,
  hm,
  iso,
  isMonthLocked,
  money,
  monthRange,
  nameOf,
  printSheet,
  range,
  renderTemplateText,
  seed,
  setStatus,
  shiftOf,
  summary,
  todayStr,
  uid,
  upsertRec,
} from './attendanceEngine';
import { Approve, Badge, Card, EmpSelect, ExportBar, Fld, Icon, Tbl } from './attendanceUi';
import { useTableColumns } from './attendanceColumns';

/* ---------- 6. weekly off and holidays ---------- */
export function Holidays({ db, act }: ViewProps): ReactNode {
  const [h, setH] = useState<{ date: string; name: string; category: HolidayCategory }>({ date: todayStr(), name: '', category: 'Public' });
  const [editHolId, setEditHolId] = useState('');
  const [compForm, setCompForm] = useState({ empId: db.employees[0]?.id ?? '', workedDate: todayStr(), reason: '' });
  const [empOffId, setEmpOffId] = useState(db.employees[0]?.id ?? '');
  const today = todayStr();
  const [calMonth, setCalMonth] = useState(today.slice(0, 7));
  const [first, last] = monthRange(`${calMonth}-01`);
  const cells: (string | null)[] = [...Array(dateOf(first).getDay()).fill(null), ...range(first, last)];

  const shiftMonth = (delta: number): void => {
    const d = dateOf(first);
    d.setMonth(d.getMonth() + delta);
    setCalMonth(iso(d).slice(0, 7));
  };

  const toggleDefaultOff = (d: number): void =>
    act(`Default weekly off updated (${DAYS[d]})`, s => {
      const has = s.settings.weeklyOff.includes(d);
      return {
        ...s,
        settings: { ...s.settings, weeklyOff: has ? s.settings.weeklyOff.filter(x => x !== d) : [...s.settings.weeklyOff, d] },
      };
    }, { category: 'System' });

  const targetEmp = empOf(db, empOffId);
  const empOffDays = targetEmp?.weeklyOff ?? db.settings.weeklyOff;
  const toggleEmpOff = (d: number): void => {
    if (!targetEmp) return;
    const nextDays = empOffDays.includes(d) ? empOffDays.filter(x => x !== d) : [...empOffDays, d];
    act(
      `Weekly off updated for ${targetEmp.name}`,
      s => ({ ...s, employees: s.employees.map(x => (x.id === targetEmp.id ? { ...x, weeklyOff: nextDays } : x)) }),
      { category: 'System', newValue: nextDays.map(i => DAYS[i]).join(', ') || 'None' }
    );
  };

  const holidayWorkers = db.records.flatMap(r => {
    const hol = db.holidays.find(x => x.date === r.date);
    const emp = empOf(db, r.empId);
    if (!hol || !emp) return [];
    const c = calc(r, shiftOf(db, emp), db.settings);
    return [[r.date, hol.name, emp.name, r.in || '-', r.out || '-', r.out ? hm(c.worked) : '-']];
  });

  const holHead = ['Date', 'Holiday', 'Category', 'Action'];
  const holCols = useTableColumns('holidays-list', holHead, { required: ['Holiday'] });
  const holWorkHead = ['Date', 'Holiday', 'Employee', 'In', 'Out', 'Worked'];
  const holWorkCols = useTableColumns('holidays-workers', holWorkHead, { required: ['Employee'] });
  const compOffHead = ['Employee', 'Worked Date', 'Reason', 'Status', 'Action'];
  const compOffCols = useTableColumns('holidays-compoff', compOffHead);

  return (
    <>
      <div className="att-grid2">
        <Card title="Default weekly off days">
          <div className="att-chips">
            {DAYS.map((n, i) => (
              <label key={n} className={db.settings.weeklyOff.includes(i) ? 'on' : ''}>
                <input type="checkbox" checked={db.settings.weeklyOff.includes(i)} onChange={() => toggleDefaultOff(i)} />{n}
              </label>
            ))}
          </div>
        </Card>

        <Card
          title="Employee-wise weekly off"
          right={<EmpSelect db={db} value={empOffId} onChange={setEmpOffId} />}
        >
          <div className="att-chips">
            {DAYS.map((n, i) => (
              <label key={n} className={empOffDays.includes(i) ? 'on' : ''}>
                <input type="checkbox" checked={empOffDays.includes(i)} onChange={() => toggleEmpOff(i)} />{n}
              </label>
            ))}
          </div>
          {targetEmp?.weeklyOff && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="mini"
                onClick={() => act(`Reset weekly off to default for ${targetEmp.name}`, s => ({ ...s, employees: s.employees.map(x => (x.id === targetEmp.id ? { ...x, weeklyOff: undefined } : x)) }))}
              >
                Use default weekly off
              </button>
            </div>
          )}
        </Card>
      </div>

      <div className="att-grid2">
        <Card title="Public & festival holidays" right={holCols.control}>
          <div className="att-form">
            <Fld label="Date"><input type="date" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></Fld>
            <Fld label="Holiday name"><input value={h.name} onChange={e => setH({ ...h, name: e.target.value })} placeholder="e.g. Pongal, Republic Day" /></Fld>
            <Fld label="Category">
              <select value={h.category} onChange={e => setH({ ...h, category: e.target.value as HolidayCategory })}>
                <option value="Public">Public Holiday</option>
                <option value="Festival">Festival Holiday</option>
              </select>
            </Fld>
            <button
              type="button"
              className="primary"
              disabled={!h.name.trim()}
              onClick={() => {
                if (editHolId) {
                  act(
                    `Holiday updated: ${h.name.trim()}`,
                    d => ({ ...d, holidays: d.holidays.map(x => (x.id === editHolId ? { ...x, date: h.date, name: h.name.trim(), category: h.category } : x)) }),
                    { category: 'System' }
                  );
                  setEditHolId('');
                } else {
                  act(
                    `Holiday added: ${h.name.trim()} (${h.date})`,
                    d => ({ ...d, holidays: [...d.holidays, { id: uid(), date: h.date, name: h.name.trim(), category: h.category }] }),
                    { category: 'System' }
                  );
                }
                setH({ date: todayStr(), name: '', category: 'Public' });
              }}
            >
              {editHolId ? 'Update holiday' : 'Add holiday'}
            </button>
            {editHolId && (
              <button type="button" className="mini" onClick={() => { setEditHolId(''); setH({ date: todayStr(), name: '', category: 'Public' }); }}>Cancel</button>
            )}
          </div>
          <Tbl
            head={holHead}
            visibleIndices={holCols.visibleIndices}
            empty="No holidays added."
            rows={[...db.holidays].sort((a, b) => a.date.localeCompare(b.date)).map(x => [
              x.date,
              x.name,
              <Badge t={x.category} />,
              <span className="att-btns">
                <button type="button" className="mini" onClick={() => { setEditHolId(x.id); setH({ date: x.date, name: x.name, category: x.category }); }}>Edit</button>
                <button type="button" className="mini no" onClick={() => act(`Holiday removed: ${x.name}`, d => ({ ...d, holidays: d.holidays.filter(y => y.id !== x.id) }), { category: 'System' })}>Remove</button>
              </span>,
            ])}
          />
        </Card>

        <Card
          title={dateOf(first).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}
          right={
            <div className="att-inline">
              <button type="button" className="mini" onClick={() => shiftMonth(-1)} aria-label="Previous month"><Icon name="chevLeft" size={14} /></button>
              <button type="button" className="mini" onClick={() => setCalMonth(today.slice(0, 7))}>Today</button>
              <button type="button" className="mini" onClick={() => shiftMonth(1)} aria-label="Next month"><Icon name="chevRight" size={14} /></button>
            </div>
          }
        >
          <div className="att-cal">
            {DAYS.map(n => <b key={n}>{n}</b>)}
            {cells.map((d, i) => d
              ? <div key={d} className={`${db.holidays.some(x => x.date === d) ? 'hol' : db.settings.weeklyOff.includes(dow(d)) ? 'off' : ''} ${d === today ? 'now' : ''}`} title={db.holidays.find(x => x.date === d)?.name}>{Number(d.slice(8))}</div>
              : <div key={`x${i}`} />)}
          </div>
          <p className="att-legend"><span className="hol" /> Holiday <span className="off" /> Weekly off</p>
        </Card>
      </div>

      <Card title="Working on holidays" right={holWorkCols.control}>
        <Tbl
          head={holWorkHead}
          visibleIndices={holWorkCols.visibleIndices}
          empty="No attendance recorded on holiday dates."
          rows={holidayWorkers}
        />
      </Card>

      <Card title="Compensatory off management" right={compOffCols.control}>
        <div className="att-form">
          <Fld label="Employee"><EmpSelect db={db} value={compForm.empId} onChange={v => setCompForm({ ...compForm, empId: v })} /></Fld>
          <Fld label="Worked date"><input type="date" value={compForm.workedDate} onChange={e => setCompForm({ ...compForm, workedDate: e.target.value })} /></Fld>
          <Fld label="Reason"><input value={compForm.reason} onChange={e => setCompForm({ ...compForm, reason: e.target.value })} placeholder="Holiday / Sunday duty" /></Fld>
          <button
            type="button"
            className="primary"
            disabled={!compForm.reason.trim()}
            onClick={() => {
              act(
                `Comp-off granted to ${nameOf(db, compForm.empId)}`,
                d => ({ ...d, compOffs: [{ id: uid(), ...compForm, reason: compForm.reason.trim(), status: 'Available' }, ...d.compOffs] }),
                { category: 'Leave' }
              );
              setCompForm({ ...compForm, reason: '' });
            }}
          >
            Grant Comp-Off
          </button>
        </div>
        <Tbl
          head={compOffHead}
          visibleIndices={compOffCols.visibleIndices}
          empty="No compensatory offs granted."
          rows={db.compOffs.map(c => [
            nameOf(db, c.empId),
            c.workedDate,
            c.reason,
            <Badge t={c.status} />,
            c.status === 'Available' ? (
              <button
                type="button"
                className="mini"
                onClick={() => act(`Comp-off marked used: ${nameOf(db, c.empId)}`, d => ({ ...d, compOffs: d.compOffs.map(x => (x.id === c.id ? { ...x, status: 'Used', usedDate: todayStr() } : x)) }), { category: 'Leave' })}
              >
                Mark Used
              </button>
            ) : (c.usedDate ?? 'Used'),
          ])}
        />
      </Card>
    </>
  );
}

/* ---------- 7. overtime ---------- */
export function Overtime({ db, act }: ViewProps): ReactNode {
  const [statusFilter, setStatusFilter] = useState('');
  const [rejectTarget, setRejectTarget] = useState<{ kind: 'rec' | 'req'; id: string; who: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const dedupedManualReqs = dedupeOtRequests(db.otRequests);
  const manualKeys = new Set(dedupedManualReqs.map(r => `${r.empId}__${r.date}`));

  const autoRows = db.records.flatMap(r => {
    if (manualKeys.has(`${r.empId}__${r.date}`)) return [];
    const e = empOf(db, r.empId);
    if (!e) return [];
    const c = calc(r, shiftOf(db, e), db.settings);
    if (c.ot <= 0) return [];
    const status: DecisionStatus = db.otStatus[r.id] ?? 'Pending';
    return [{
      kind: 'rec' as const,
      id: r.id,
      date: r.date,
      emp: e,
      sourceLabel: `Shift ended ${shiftOf(db, e).end} (left ${r.out})`,
      ot: c.ot,
      status,
      reason: db.otReasons[r.id] ?? '-',
      amount: (c.ot / 60) * (e.rate / db.settings.workHours) * db.settings.otRate,
    }];
  });

  const manualRows = dedupedManualReqs.flatMap(r => {
    const e = empOf(db, r.empId);
    if (!e) return [];
    const billableOt = r.minutes >= db.settings.minOtMin ? r.minutes : 0;
    return [{
      kind: 'req' as const,
      id: r.id,
      date: r.date,
      emp: e,
      sourceLabel: `Request: ${r.reason}`,
      ot: r.minutes,
      status: r.status,
      reason: r.decisionReason ?? '-',
      amount: (billableOt / 60) * (e.rate / db.settings.workHours) * db.settings.otRate,
    }];
  });

  const allRows = [...manualRows, ...autoRows].sort((a, b) => b.date.localeCompare(a.date));
  // const ap = allRows.filter(x => x.status === 'Approved');
  const filtered = allRows.filter(x => !statusFilter || x.status === statusFilter);

  const empSummary = db.employees.map(e => {
    const list = allRows.filter(x => x.emp.id === e.id);
    const totalMin = list.reduce((a, x) => a + x.ot, 0);
    const appRows = list.filter(x => x.status === 'Approved');
    return [e.name, branchName(db, e.branchId), list.length, hm(totalMin), hm(appRows.reduce((a, x) => a + x.ot, 0)), money(appRows.reduce((a, x) => a + x.amount, 0))];
  });

  const branchSummary = db.branches.map(b => {
    const list = allRows.filter(x => x.emp.branchId === b.id);
    const appRows = list.filter(x => x.status === 'Approved');
    return [b.name, list.length, hm(list.reduce((a, x) => a + x.ot, 0)), hm(appRows.reduce((a, x) => a + x.ot, 0)), money(appRows.reduce((a, x) => a + x.amount, 0))];
  });

  const otHistHead = ['Date', 'Employee', 'Branch', 'Details', 'Overtime', 'Amount', 'Status', 'Decision Note', 'Action'];
  const otHistCols = useTableColumns('overtime-history', otHistHead, { required: ['Employee'] });
  const otEmpHead = ['Employee', 'Branch', 'Entries', 'Total OT', 'Approved OT', 'Payable'];
  const otEmpCols = useTableColumns('overtime-emp', otEmpHead);
  const otBranchHead = ['Branch', 'Entries', 'Total OT', 'Approved OT', 'Payable'];
  const otBranchCols = useTableColumns('overtime-branch', otBranchHead);

  const approveItem = (kind: 'rec' | 'req', id: string, who: string): void => {
    if (kind === 'rec') {
      act(`Overtime approved: ${who}`, d => ({ ...d, otStatus: { ...d.otStatus, [id]: 'Approved' }, otReasons: { ...d.otReasons, [id]: 'Approved' } }), { category: 'Overtime', oldValue: 'Pending', newValue: 'Approved' });
    } else {
      act(`Overtime request approved: ${who}`, d => ({ ...d, otRequests: setStatus(d.otRequests, id, 'Approved', 'Approved') }), { category: 'Overtime', oldValue: 'Pending', newValue: 'Approved' });
    }
  };

  return (
    <>
      {/* Summary stat cards temporarily commented out
      <div className="att-stats">
        <Stat label="Overtime logged" value={hm(allRows.reduce((a, x) => a + x.ot, 0))} icon={<Icon name="overtime" size={18} />} />
        <Stat label="Approved" value={hm(ap.reduce((a, x) => a + x.ot, 0))} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label="Pending entries" value={allRows.filter(x => x.status === 'Pending').length} tone="warn" icon={<Icon name="listAlert" size={18} />} />
        <Stat label="Approved amount" value={money(ap.reduce((a, x) => a + x.amount, 0))} tone="info" icon={<Icon name="payroll" size={18} />} />
      </div>
      */}

      {rejectTarget && (
        <Card title={`Reject overtime: ${rejectTarget.who}`}>
          <div className="att-form">
            <Fld label="Rejection reason *"><input value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Unapproved extra stay" /></Fld>
            <button
              type="button"
              className="primary"
              disabled={!rejectReason.trim()}
              onClick={() => {
                if (rejectTarget.kind === 'rec') {
                  act(`Overtime rejected: ${rejectTarget.who}`, d => ({ ...d, otStatus: { ...d.otStatus, [rejectTarget.id]: 'Rejected' }, otReasons: { ...d.otReasons, [rejectTarget.id]: rejectReason.trim() } }), { category: 'Overtime', oldValue: 'Pending', newValue: 'Rejected', reason: rejectReason.trim() });
                } else {
                  act(`Overtime request rejected: ${rejectTarget.who}`, d => ({ ...d, otRequests: setStatus(d.otRequests, rejectTarget.id, 'Rejected', rejectReason.trim()) }), { category: 'Overtime', oldValue: 'Pending', newValue: 'Rejected', reason: rejectReason.trim() });
                }
                setRejectTarget(null);
                setRejectReason('');
              }}
            >
              Confirm Rejection
            </button>
            <button type="button" className="mini" onClick={() => setRejectTarget(null)}>Cancel</button>
          </div>
        </Card>
      )}

      <Card
        title={`Overtime tracking & history (${db.settings.otRate}x rate, min ${db.settings.minOtMin} min)`}
        right={
          <div className="att-inline">
            {otHistCols.control}
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label="Filter overtime by status">
              <option value="">All statuses</option>
              {['Pending', 'Approved', 'Rejected'].map(st => <option key={st} value={st}>{st}</option>)}
            </select>
          </div>
        }
      >
        <Tbl
          head={otHistHead}
          visibleIndices={otHistCols.visibleIndices}
          empty="No overtime recorded."
          rows={filtered.map(item => [
            item.date,
            item.emp.name,
            branchName(db, item.emp.branchId),
            item.sourceLabel,
            hm(item.ot),
            money(item.amount),
            <Badge t={item.status} />,
            item.reason,
            item.status === 'Pending' ? (
              <Approve
                onOk={() => approveItem(item.kind, item.id, item.emp.name)}
                onNo={() => { setRejectTarget({ kind: item.kind, id: item.id, who: item.emp.name }); setRejectReason(''); }}
              />
            ) : '-',
          ])}
        />
      </Card>

      <Card title="Employee-wise overtime" right={otEmpCols.control}>
        <Tbl head={otEmpHead} visibleIndices={otEmpCols.visibleIndices} rows={empSummary} />
      </Card>
      <Card title="Branch-wise overtime" right={otBranchCols.control}>
        <Tbl head={otBranchHead} visibleIndices={otBranchCols.visibleIndices} rows={branchSummary} />
      </Card>
    </>
  );
}

/* ---------- 8. branches ---------- */
export function Branches({ db, act }: ViewProps): ReactNode {
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayStr());
  const [transfer, setTransfer] = useState({
    empId: db.employees[0]?.id ?? '',
    toBranchId: db.branches[1]?.id ?? db.branches[0]?.id ?? '',
    effectiveDate: todayStr(),
    reason: '',
  });

  const stat = (list: Employee[]): (string | number)[] => {
    const s = list.map(e => dayStatus(db, e, date).label);
    const c = (...l: string[]): number => s.filter(x => l.includes(x)).length;
    const pres = c('Present', 'Late', 'Worked on Holiday');
    const half = c('Half-day');
    const pct = list.length ? `${Math.round(((pres + half * 0.5) / list.length) * 100)}%` : '0%';
    return [list.length, pres, half, c('Late'), c('Absent'), c('Leave'), pct];
  };
  const depts = [...new Set(db.employees.map(e => e.dept))];
  const branchHead = ['Branch', 'Employees', 'Present', 'Half-day', 'Late', 'Absent', 'On leave', 'Attendance %'];
  const branchRows = db.branches.map(b => [b.name, ...stat(db.employees.filter(e => e.branchId === b.id))]);
  const branchCols = useTableColumns('branches-summary', branchHead);
  const deptHead = ['Department', 'Employees', 'Present', 'Half-day', 'Late', 'Absent', 'On leave', 'Attendance %'];
  const deptCols = useTableColumns('branches-dept', deptHead);
  const transferHead = ['When', 'Employee', 'From Branch', 'To Branch', 'Effective Date', 'Reason'];
  const transferCols = useTableColumns('branches-transfer', transferHead, { required: ['Employee'] });

  return (
    <>
      <Card title="Add branch">
        <div className="att-form">
          <Fld label="Branch name"><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Vellore Hub" /></Fld>
          <button
            type="button"
            className="primary"
            disabled={!name.trim()}
            onClick={() => {
              act(`Branch added: ${name.trim()}`, d => ({ ...d, branches: [...d.branches, { id: uid(), name: name.trim() }] }), { category: 'System' });
              setName('');
            }}
          >
            Add branch
          </button>
        </div>
      </Card>

      <Card
        title="Branch-wise attendance summary"
        right={
          <div className="att-inline">
            {branchCols.control}
            <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Attendance date for branch summary" />
            <ExportBar
              filenameBase={`branch-attendance-${date}`}
              title={`Branch Attendance (${date})`}
              head={branchCols.visibleHead}
              rows={branchCols.filterRows(branchRows)}
            />
          </div>
        }
      >
        <Tbl head={branchHead} visibleIndices={branchCols.visibleIndices} rows={branchRows} />
      </Card>

      <Card
        title="Department-wise attendance"
        right={
          <div className="att-inline">
            {deptCols.control}
            <span className="att-note">{date}</span>
          </div>
        }
      >
        <Tbl
          head={deptHead}
          visibleIndices={deptCols.visibleIndices}
          rows={depts.map(d => [d, ...stat(db.employees.filter(e => e.dept === d))])}
        />
      </Card>

      <Card title="Employee transfer management" right={transferCols.control}>
        <div className="att-form">
          <Fld label="Employee"><EmpSelect db={db} value={transfer.empId} onChange={v => setTransfer({ ...transfer, empId: v })} /></Fld>
          <Fld label="Transfer to branch">
            <select value={transfer.toBranchId} onChange={e => setTransfer({ ...transfer, toBranchId: e.target.value })}>
              {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Fld>
          <Fld label="Effective date"><input type="date" value={transfer.effectiveDate} onChange={e => setTransfer({ ...transfer, effectiveDate: e.target.value })} /></Fld>
          <Fld label="Reason"><input value={transfer.reason} onChange={e => setTransfer({ ...transfer, reason: e.target.value })} placeholder="Workload balancing" /></Fld>
          <button
            type="button"
            className="primary"
            disabled={!transfer.reason.trim()}
            onClick={() => {
              const emp = empOf(db, transfer.empId);
              if (!emp || emp.branchId === transfer.toBranchId) return;
              const fromId = emp.branchId;
              act(
                `Branch transfer: ${emp.name} (${branchName(db, fromId)} -> ${branchName(db, transfer.toBranchId)})`,
                d => ({
                  ...d,
                  employees: d.employees.map(x => (x.id === emp.id ? { ...x, branchId: transfer.toBranchId } : x)),
                  branchTransfers: [
                    {
                      id: uid(),
                      empId: emp.id,
                      fromBranchId: fromId,
                      toBranchId: transfer.toBranchId,
                      effectiveDate: transfer.effectiveDate,
                      reason: transfer.reason.trim(),
                      at: new Date().toLocaleString(),
                    },
                    ...d.branchTransfers,
                  ],
                }),
                { category: 'System', oldValue: branchName(db, fromId), newValue: branchName(db, transfer.toBranchId), reason: transfer.reason.trim() }
              );
              setTransfer({ ...transfer, reason: '' });
            }}
          >
            Transfer Employee
          </button>
        </div>
        <Tbl
          head={transferHead}
          visibleIndices={transferCols.visibleIndices}
          empty="No branch transfers recorded yet."
          rows={db.branchTransfers.map(t => [t.at, nameOf(db, t.empId), branchName(db, t.fromBranchId), branchName(db, t.toBranchId), t.effectiveDate, t.reason])}
        />
      </Card>
    </>
  );
}

/* ---------- 9. regularization & approval management ---------- */
export function Regularize({ db, act, onNotify }: ViewProps): ReactNode {
  const [f, setF] = useState<{
    empId: string; type: RegularizationType; date: string; in: string; out: string; reason: string;
  }>({
    empId: db.employees[0]?.id ?? '',
    type: 'Missed Check-out',
    date: addDays(todayStr(), -1),
    in: '09:00',
    out: '18:00',
    reason: '',
  });
  const [reviewDate, setReviewDate] = useState(todayStr());
  const [lockMonth, setLockMonth] = useState(todayStr().slice(0, 7));
  const [lockReason, setLockReason] = useState('');

  const missingPunches = db.records.filter(r => !r.in || !r.out).sort((a, b) => b.date.localeCompare(a.date));
  const currentLock = db.monthLocks[lockMonth];
  const isLocked = Boolean(currentLock?.locked);
  const reviewRows = db.records.filter(r => r.date === reviewDate);

  const totalPending =
    db.regs.filter(r => r.status === 'Pending').length +
    db.leaves.filter(l => l.status === 'Pending').length +
    db.otRequests.filter(o => o.status === 'Pending').length;

  const missingHead = ['Employee', 'Date', 'Check-in', 'Check-out', 'Action'];
  const missingCols = useTableColumns('reg-missing', missingHead);
  const regHistHead = ['Employee', 'Type', 'Date', 'Check-in', 'Check-out', 'Reason', 'Status', 'Action'];
  const regHistCols = useTableColumns('reg-history', regHistHead);
  const reviewHead = ['Employee', 'In–Out', 'Manager Review', 'Supervisor', 'Verified'];
  const reviewCols = useTableColumns('reg-review', reviewHead);

  return (
    <>
      <Card title="Request attendance correction">
        <div className="att-form">
          <Fld label="Employee"><EmpSelect db={db} value={f.empId} onChange={v => setF({ ...f, empId: v })} /></Fld>
          <Fld label="Request type">
            <select value={f.type} onChange={e => setF({ ...f, type: e.target.value as RegularizationType })}>
              <option value="Missed Check-in">Missed Check-in</option>
              <option value="Missed Check-out">Missed Check-out</option>
              <option value="Incorrect Attendance">Incorrect Attendance</option>
            </select>
          </Fld>
          <Fld label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Fld>
          <Fld label="Correct check-in"><input type="time" value={f.in} onChange={e => setF({ ...f, in: e.target.value })} /></Fld>
          <Fld label="Correct check-out"><input type="time" value={f.out} onChange={e => setF({ ...f, out: e.target.value })} /></Fld>
          <Fld label="Reason"><input value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} placeholder="Missed punch, biometric issue..." /></Fld>
          <button
            type="button"
            className="primary"
            disabled={!f.reason.trim()}
            onClick={() => {
              act(
                `${f.type} requested: ${nameOf(db, f.empId)} (${f.date})`,
                d => ({ ...d, regs: [{ id: uid(), ...f, reason: f.reason.trim(), status: 'Pending' }, ...d.regs] }),
                { category: 'Correction', newValue: `${f.in}-${f.out}`, reason: f.reason.trim() }
              );
              setF({ ...f, reason: '' });
            }}
          >
            Submit request
          </button>
        </div>
      </Card>

      {missingPunches.length > 0 && (
        <Card title="Missing check-in / check-out punches detected" right={missingCols.control}>
          <Tbl
            head={missingHead}
            visibleIndices={missingCols.visibleIndices}
            rows={missingPunches.map(r => {
              const e = empOf(db, r.empId);
              const sh = e ? shiftOf(db, e) : db.shifts[0];
              const isMissIn = !r.in;
              return [
                nameOf(db, r.empId),
                r.date,
                r.in || <Badge t="Missing In" />,
                r.out || <Badge t="Missing Out" />,
                <button
                  type="button"
                  className="mini"
                  onClick={() => setF({
                    empId: r.empId,
                    type: isMissIn ? 'Missed Check-in' : 'Missed Check-out',
                    date: r.date,
                    in: r.in || sh.start,
                    out: r.out || sh.end,
                    reason: isMissIn ? 'Missed check-in' : 'Missed check-out',
                  })}
                >
                  Prefill correction
                </button>,
              ];
            })}
          />
        </Card>
      )}

      <Card title={`Regularization requests & history (Pending approvals: ${totalPending})`} right={regHistCols.control}>
        <Tbl
          head={regHistHead}
          visibleIndices={regHistCols.visibleIndices}
          rows={db.regs.map(r => [
            nameOf(db, r.empId),
            r.type,
            r.date,
            r.in,
            r.out,
            r.reason,
            <Badge t={r.status} />,
            r.status === 'Pending' ? (
              <Approve
                onOk={() => {
                  if (isMonthLocked(db, r.date)) {
                    onNotify?.(`Month ${r.date.slice(0, 7)} is locked.`);
                    return;
                  }
                  act(
                    `Regularization approved: ${nameOf(db, r.empId)} (${r.date})`,
                    d => {
                      const e = empOf(d, r.empId);
                      return {
                        ...upsertRec(d, { empId: r.empId, date: r.date, in: r.in, out: r.out, breakMin: e ? shiftOf(d, e).breakMin : 60, source: 'Manual', remarks: r.reason }),
                        regs: setStatus(d.regs, r.id, 'Approved', 'Approved by manager'),
                      };
                    },
                    { category: 'Correction', oldValue: 'Pending', newValue: `${r.in}-${r.out}`, reason: r.reason }
                  );
                }}
                onNo={() => act(`Regularization rejected: ${nameOf(db, r.empId)} (${r.date})`, d => ({ ...d, regs: setStatus(d.regs, r.id, 'Rejected', 'Rejected by manager') }), { category: 'Correction', oldValue: 'Pending', newValue: 'Rejected' })}
              />
            ) : '-',
          ])}
        />
      </Card>

      <Card
        title="Manager review, supervisor sign-off & verification"
        right={
          <div className="att-inline">
            {reviewCols.control}
            <input type="date" value={reviewDate} onChange={e => setReviewDate(e.target.value)} />
          </div>
        }
      >
        <Tbl
          head={reviewHead}
          visibleIndices={reviewCols.visibleIndices}
          empty="No attendance records on this date."
          rows={reviewRows.map(r => [
            nameOf(db, r.empId),
            `${r.in || '-'} – ${r.out || '-'}`,
            <button
              type="button"
              className={`mini${r.reviewed ? ' on' : ''}`}
              disabled={isMonthLocked(db, r.date)}
              onClick={() => act(`Manager review toggled: ${nameOf(db, r.empId)}`, d => ({ ...d, records: d.records.map(x => (x.id === r.id ? { ...x, reviewed: !x.reviewed } : x)) }), { category: 'Attendance Change' })}
            >
              {r.reviewed ? 'Reviewed' : 'Review'}
            </button>,
            <button
              type="button"
              className={`mini${r.supervisorApproved ? ' on' : ''}`}
              disabled={isMonthLocked(db, r.date)}
              onClick={() => act(`Supervisor approval toggled: ${nameOf(db, r.empId)}`, d => ({ ...d, records: d.records.map(x => (x.id === r.id ? { ...x, supervisorApproved: !x.supervisorApproved } : x)) }), { category: 'Attendance Change' })}
            >
              {r.supervisorApproved ? 'Approved' : 'Sign off'}
            </button>,
            <button
              type="button"
              className={`mini${r.verified ? ' on' : ''}`}
              disabled={isMonthLocked(db, r.date)}
              onClick={() => act(`Attendance verification toggled: ${nameOf(db, r.empId)}`, d => ({ ...d, records: d.records.map(x => (x.id === r.id ? { ...x, verified: !x.verified } : x)) }), { category: 'Attendance Change' })}
            >
              {r.verified ? 'Verified' : 'Verify'}
            </button>,
          ])}
        />
      </Card>

      <Card title="Attendance locking & reopening">
        <div className="att-form">
          <Fld label="Month"><input type="month" value={lockMonth} onChange={e => setLockMonth(e.target.value)} /></Fld>
          <Fld label={isLocked ? 'Reopen reason *' : 'Lock note'}><input value={lockReason} onChange={e => setLockReason(e.target.value)} placeholder={isLocked ? 'Reason to reopen...' : 'Payroll finalized'} /></Fld>
          {isLocked ? (
            <button
              type="button"
              className="primary"
              disabled={!lockReason.trim()}
              onClick={() => {
                act(
                  `Attendance period reopened: ${lockMonth}`,
                  d => ({
                    ...d,
                    monthLocks: {
                      ...d.monthLocks,
                      [lockMonth]: { locked: false, reason: lockReason.trim(), updatedAt: new Date().toLocaleString(), updatedBy: 'Admin' },
                    },
                  }),
                  { category: 'System', oldValue: 'Locked', newValue: 'Reopened', reason: lockReason.trim() }
                );
                setLockReason('');
              }}
            >
              <Icon name="unlock" size={14} /> Reopen Period
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={() => {
                act(
                  `Attendance period locked: ${lockMonth}`,
                  d => ({
                    ...d,
                    monthLocks: {
                      ...d.monthLocks,
                      [lockMonth]: { locked: true, reason: lockReason.trim() || 'Month closed', updatedAt: new Date().toLocaleString(), updatedBy: 'Admin' },
                    },
                  }),
                  { category: 'System', oldValue: 'Open', newValue: 'Locked', reason: lockReason.trim() || 'Month closed' }
                );
                setLockReason('');
              }}
            >
              <Icon name="lock" size={14} /> Lock Month
            </button>
          )}
        </div>
        <p className="att-note">
          Status for <strong>{lockMonth}</strong>: <Badge t={isLocked ? 'Locked' : 'Open'} />{' '}
          {currentLock?.updatedAt && <span>({currentLock.reason} • {currentLock.updatedAt})</span>}
        </p>
      </Card>
    </>
  );
}

/* ---------- 10. reports ---------- */
export function Reports({ db }: ViewProps): ReactNode {
  const [type, setType] = useState('monthly');
  const [fromDate, setFromDate] = useState(monthRange(todayStr())[0]);
  const [toDate, setToDate] = useState(todayStr());
  const [empId, setEmpId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [search, setSearch] = useState('');

  const depts = [...new Set(db.employees.map(e => e.dept))];
  const needle = search.trim().toLowerCase();
  const effectiveFrom = type === 'daily' ? toDate : type === 'weekly' ? addDays(toDate, -6) : fromDate;
  const effectiveTo = toDate;

  const filteredEmps = db.employees.filter(e =>
    (!empId || e.id === empId) &&
    (!branchId || e.branchId === branchId) &&
    (!dept || e.dept === dept) &&
    (!shiftId || e.shiftId === shiftId) &&
    (!needle || e.name.toLowerCase().includes(needle) || e.code.toLowerCase().includes(needle))
  );

  let head: string[];
  let rows: (string | number)[][];

  if (type === 'branch') {
    head = ['Branch', 'Employees', 'Present days', 'Half-days', 'Late', 'Absent days', 'Leave days', 'Worked', 'Overtime'];
    rows = db.branches
      .filter(b => !branchId || b.id === branchId)
      .map(b => {
        const list = filteredEmps.filter(e => e.branchId === b.id).map(e => summary(db, e, effectiveFrom, effectiveTo));
        const t = (k: 'present' | 'halfDays' | 'late' | 'absent' | 'leave' | 'worked' | 'ot') => list.reduce((a, x) => a + x[k], 0);
        return [b.name, list.length, t('present'), t('halfDays'), t('late'), t('absent'), t('leave'), hm(t('worked')), hm(t('ot'))];
      });
  } else if (type === 'employee' || type === 'daily' || type === 'late' || type === 'absence' || type === 'leave' || type === 'hours') {
    head = ['Date', 'Employee', 'Branch', 'Department', 'Shift', 'Status', 'Check-in', 'Check-out', 'Worked', 'Late (min)', 'Overtime'];
    rows = [];
    for (const d of range(effectiveFrom, effectiveTo)) {
      for (const e of filteredEmps) {
        const s = dayStatus(db, e, d);
        if (status && s.label !== status) continue;
        if (type === 'late' && s.label !== 'Late') continue;
        if (type === 'absence' && s.label !== 'Absent') continue;
        if (type === 'leave' && s.label !== 'Leave') continue;
        const c = s.rec ? calc(s.rec, shiftOf(db, e), db.settings) : null;
        rows.push([
          d,
          e.name,
          branchName(db, e.branchId),
          e.dept,
          shiftOf(db, e).name,
          s.label,
          s.rec?.in || '-',
          s.rec?.out || '-',
          c && s.rec?.out ? hm(c.worked) : '-',
          c?.late ?? 0,
          c?.ot ? hm(c.ot) : '-',
        ]);
      }
    }
  } else if (type === 'overtime') {
    head = ['Employee', 'Branch', 'Department', 'Shift', 'Total OT', 'Approved OT', 'Estimated OT Pay'];
    rows = filteredEmps.map(e => {
      const s = summary(db, e, effectiveFrom, effectiveTo);
      const pay = (s.otApproved / 60) * (e.rate / db.settings.workHours) * db.settings.otRate;
      return [e.name, branchName(db, e.branchId), e.dept, shiftOf(db, e).name, hm(s.ot), hm(s.otApproved), money(pay)];
    });
  } else {
    head = ['Employee', 'Department', 'Branch', 'Shift', 'Present', 'Half-days', 'Late', 'Absent', 'Leave', 'Worked', 'Overtime'];
    rows = filteredEmps.map(e => {
      const s = summary(db, e, effectiveFrom, effectiveTo);
      return [e.name, e.dept, branchName(db, e.branchId), shiftOf(db, e).name, s.present, s.halfDays, s.late, s.absent, s.leave, hm(s.worked), hm(s.ot)];
    });
  }

  const reportCols = useTableColumns(`reports-${type}`, head, {
    required: head.includes('Employee') ? ['Employee'] : head.slice(0, 1),
  });

  return (
    <Card
      title={`Report (${type}): ${effectiveFrom} to ${effectiveTo}`}
      right={
        <div className="att-inline">
          {reportCols.control}
          <ExportBar
            filenameBase={`attendance-${type}-${effectiveFrom}`}
            title={`Washdoor Attendance Report (${type})`}
            head={reportCols.visibleHead}
            rows={reportCols.filterRows(rows)}
          />
        </div>
      }
    >
      <div className="att-form compact">
        <Fld label="Report type">
          <select value={type} onChange={e => setType(e.target.value)}>
            <option value="daily">Daily Attendance Report</option>
            <option value="weekly">Weekly Attendance Report</option>
            <option value="monthly">Monthly Attendance Report</option>
            <option value="employee">Employee-wise Report</option>
            <option value="branch">Branch-wise Report</option>
            <option value="late">Late Arrival Report</option>
            <option value="absence">Absence Report</option>
            <option value="leave">Leave Report</option>
            <option value="overtime">Overtime Report</option>
            <option value="hours">Working Hours Report</option>
          </select>
        </Fld>
        {type !== 'daily' && type !== 'weekly' && (
          <Fld label="From"><input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></Fld>
        )}
        <Fld label={type === 'daily' ? 'Date' : 'To'}><input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></Fld>
        <Fld label="Employee"><EmpSelect all db={db} value={empId} onChange={setEmpId} /></Fld>
        <Fld label="Branch">
          <select value={branchId} onChange={e => setBranchId(e.target.value)}>
            <option value="">All branches</option>
            {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Fld>
        <Fld label="Department">
          <select value={dept} onChange={e => setDept(e.target.value)}>
            <option value="">All departments</option>
            {depts.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </Fld>
        <Fld label="Shift">
          <select value={shiftId} onChange={e => setShiftId(e.target.value)}>
            <option value="">All shifts</option>
            {db.shifts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Fld>
        <Fld label="Status">
          <select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['Present', 'Late', 'Absent', 'Half-day', 'Leave', 'Week Off', 'Holiday'].map(st => <option key={st} value={st}>{st}</option>)}
          </select>
        </Fld>
        <Fld label="Employee search"><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or EMP code..." /></Fld>
      </div>
      <Tbl head={head} visibleIndices={reportCols.visibleIndices} rows={rows} empty="No data for these filters." />
    </Card>
  );
}

/* ---------- 11. payroll ---------- */
export function Payroll({ db, act }: ViewProps): ReactNode {
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [from, to] = monthRange(`${month}-01`);
  const rows = db.employees.map(e => {
    const s = summary(db, e, from, to);
    const payableDays = s.present + s.halfDays * 0.5 + s.paidLeave;
    const otPay = (s.otApproved / 60) * (e.rate / db.settings.workHours) * db.settings.otRate;
    const deduction = s.unpaidLeave * e.rate + s.absent * e.rate;
    const net = payableDays * e.rate + otPay;
    return { e, s, payableDays, otPay, deduction, net };
  });
  const sent = db.payroll[month];
  const head = ['Employee', 'Present', 'Half-day', 'Absent', 'Paid Leave', 'Unpaid Leave', 'Net Payable Days', 'Approved OT', 'Unpaid/Absent Deduction', 'Estimated Net Pay'];
  const payrollCols = useTableColumns('payroll-sync', head);
  const tableRows = rows.map(({ e, s, payableDays, otPay, deduction, net }) => [
    e.name, s.present, s.halfDays, s.absent, s.paidLeave, s.unpaidLeave, payableDays, hm(s.otApproved), money(deduction), `${money(net)}${otPay ? ` (incl. OT ${money(otPay)})` : ''}`,
  ]);

  return (
    <Card
      title="Payroll attendance sync"
      right={
        <div className="att-inline">
          {payrollCols.control}
          <input type="month" value={month} onChange={e => setMonth(e.target.value)} />
          <ExportBar
            filenameBase={`payroll-attendance-${month}`}
            title={`Payroll Summary (${month})`}
            head={payrollCols.visibleHead}
            rows={payrollCols.filterRows(tableRows)}
          />
        </div>
      }
    >
      <p className="att-note">Net payable days = Present + (0.5 × Half-days) + Paid leave. Unpaid leave &amp; absences count as deductions; only approved overtime is added.</p>
      <Tbl head={head} visibleIndices={payrollCols.visibleIndices} rows={tableRows} />
      <div className="att-foot">
        <span>{sent ? <>Synced to payroll on {sent} <Badge t="Approved" /></> : 'Not synced yet for this month'}</span>
        <button
          type="button"
          className="primary"
          onClick={() => act(`Payroll attendance synced for ${month}`, d => ({ ...d, payroll: { ...d.payroll, [month]: new Date().toLocaleString() } }), { category: 'System' })}
        >
          {sent ? 'Sync again' : 'Sync to payroll'}
        </button>
      </div>
    </Card>
  );
}

/* ---------- 12. notifications ---------- */
export function Notices({ db, act }: ViewProps): ReactNode {
  const [kind, setKind] = useState('');
  const [selectedTplId, setSelectedTplId] = useState(db.templates[0]?.id ?? '');
  const [channel, setChannel] = useState<NotificationChannel>(db.templates[0]?.channel ?? 'WhatsApp');
  const [recipient, setRecipient] = useState<NotificationRecipient>(db.templates[0]?.recipient ?? 'Owner');
  const [customBody, setCustomBody] = useState('');
  const [summaryRecipient, setSummaryRecipient] = useState<NotificationRecipient>('Owner');
  const [summaryChannel, setSummaryChannel] = useState<NotificationChannel>('WhatsApp');

  const n = getNotes(db);

  const filtered = kind ? n.filter(x => x.kind === kind) : n;
  const kinds = ['All', 'Late arrival', 'Absence', 'Missing punch', 'Leave', 'Approval'];
  const noticeHead = ['When', 'Event', 'Channel', 'Recipient', 'Message', 'Status'];
  const noticeCols = useTableColumns('notices-history', noticeHead, { required: ['Event'] });
  const activeTpl = db.templates.find(t => t.id === selectedTplId) ?? db.templates[0];
  const vars = buildSummaryVariables(db);
  const templateBody = customBody || (activeTpl?.body ?? '');
  const preview = renderTemplateText(templateBody, vars);
  const today = todayStr();
  const todayCounts = db.employees.map(e => dayStatus(db, e, today).label);
  const presentCount = todayCounts.filter(l => ['Present', 'Late', 'Worked on Holiday'].includes(l)).length;
  const halfDayCount = todayCounts.filter(l => l === 'Half-day').length;
  const absentCount = todayCounts.filter(l => l === 'Absent').length;
  const lateCount = todayCounts.filter(l => l === 'Late').length;
  const onLeaveCount = todayCounts.filter(l => l === 'Leave').length;
  const totalHeadcount = db.employees.length;
  const pct = totalHeadcount ? Math.round(((presentCount + halfDayCount * 0.5) / totalHeadcount) * 100) : 0;
  const summaryMsg = `Attendance Summary (${today}): ${presentCount}/${totalHeadcount} present (${pct}%), ${lateCount} late, ${absentCount} absent, ${halfDayCount} half-day, ${onLeaveCount} on leave.`;

  const handleSendOwnerAlert = (): void => {
    act(
      `Notification sent to ${summaryRecipient} via ${summaryChannel}`,
      d => ({
        ...d,
        notificationLogs: [
          {
            id: uid(),
            at: new Date().toLocaleString(),
            event: 'Daily Summary Alert',
            channel: summaryChannel,
            recipient: summaryRecipient,
            target: `${summaryRecipient} (${summaryChannel})`,
            message: summaryMsg,
            status: 'Sent',
          },
          ...d.notificationLogs,
        ],
      }),
      { category: 'System', actor: 'Admin', newValue: `${summaryRecipient} via ${summaryChannel}` }
    );
  };

  return (
    <>
      <Card title="Notify Owner / Admin" icon={<Icon name="send" size={16} />}>
        <div className="att-form compact">
          <Fld label="Recipient">
            <select value={summaryRecipient} onChange={e => setSummaryRecipient(e.target.value as NotificationRecipient)}>
              <option value="Owner">Owner</option>
              <option value="Admin">Admin</option>
              <option value="Branch Manager">Branch Manager</option>
            </select>
          </Fld>
          <Fld label="Channel">
            <select value={summaryChannel} onChange={e => setSummaryChannel(e.target.value as NotificationChannel)}>
              <option value="WhatsApp">WhatsApp</option>
              <option value="Email">Email</option>
            </select>
          </Fld>
          <button type="button" className="primary" onClick={handleSendOwnerAlert}>Send Alert</button>
        </div>
        <p className="att-preview-line">{summaryMsg}</p>
      </Card>

      <Card
        title="Live attendance alerts"
        right={
          <div className="att-inline">
            {kinds.map(k => (
              <button
                key={k}
                type="button"
                className={`mini${(k === 'All' ? !kind : kind === k) ? ' on' : ''}`}
                onClick={() => setKind(k === 'All' ? '' : k)}
              >
                {k}
              </button>
            ))}
          </div>
        }
      >
        {filtered.length === 0 ? <p className="att-empty">No alerts right now.</p> : (
          <ul className="att-notes">
            {filtered.map((x, i) => (
              <li key={i} className={x.tone}>
                <i />
                <span className="att-note-text">{x.text}</span>
                <span className="att-badge">{x.kind}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Notification templates & dispatch (Email / WhatsApp)" icon={<Icon name="send" size={16} />}>
        <div className="att-form">
          <Fld label="Event template">
            <select
              value={activeTpl?.id ?? ''}
              onChange={e => {
                const tpl = db.templates.find(t => t.id === e.target.value);
                setSelectedTplId(e.target.value);
                if (tpl) {
                  setChannel(tpl.channel);
                  setRecipient(tpl.recipient);
                  setCustomBody(tpl.body);
                }
              }}
            >
              {db.templates.map(t => <option key={t.id} value={t.id}>{t.event}</option>)}
            </select>
          </Fld>
          <Fld label="Channel">
            <select value={channel} onChange={e => setChannel(e.target.value as NotificationChannel)}>
              <option value="WhatsApp">WhatsApp</option>
              <option value="Email">Email</option>
            </select>
          </Fld>
          <Fld label="Recipient">
            <select value={recipient} onChange={e => setRecipient(e.target.value as NotificationRecipient)}>
              <option value="Owner">Owner</option>
              <option value="Admin">Admin</option>
              <option value="Branch Manager">Branch Manager</option>
              <option value="Employee">Employee</option>
            </select>
          </Fld>
        </div>
        <div className="att-form">
          <Fld label="Message template">
            <input value={templateBody} onChange={e => setCustomBody(e.target.value)} style={{ minWidth: 320 }} />
          </Fld>
          <button
            type="button"
            className="mini"
            onClick={() => act(
              `Notification template saved: ${activeTpl?.event ?? 'Template'}`,
              d => ({ ...d, templates: d.templates.map(t => (t.id === activeTpl?.id ? { ...t, channel, recipient, body: templateBody } : t)) }),
              { category: 'System' }
            )}
          >
            Save Template
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => act(
              `${activeTpl?.event ?? 'Notification'} sent to ${recipient} (${channel})`,
              d => ({
                ...d,
                notificationLogs: [
                  {
                    id: uid(),
                    at: new Date().toLocaleString(),
                    event: activeTpl?.event ?? 'Alert',
                    channel,
                    recipient,
                    target: `${recipient} (${channel})`,
                    message: preview,
                    status: 'Sent',
                  },
                  ...d.notificationLogs,
                ],
              }),
              { category: 'System' }
            )}
          >
            Send Notification
          </button>
        </div>
        <div className="att-preview-box">
          <strong>Message Preview ({channel} → {recipient})</strong>
          <p>{preview}</p>
        </div>
      </Card>

      <Card title="Notification history" right={noticeCols.control}>
        <Tbl
          head={noticeHead}
          visibleIndices={noticeCols.visibleIndices}
          empty="No notifications dispatched yet."
          rows={db.notificationLogs.map(nLog => [nLog.at, nLog.event, nLog.channel, nLog.recipient, nLog.message, <Badge t={nLog.status} />])}
        />
      </Card>
    </>
  );
}

/* ---------- 13. activity ---------- */
export function Activity({ db }: ViewProps): ReactNode {
  const [cat, setCat] = useState<'' | ActivityCategory>('');
  const [q, setQ] = useState('');
  const categories: ('' | ActivityCategory)[] = ['', 'Attendance Change', 'Manual Entry', 'Correction', 'Leave', 'Overtime', 'System'];
  const filtered = filterLogsByCategory(db.logs, cat, q);
  const head = ['When', 'Actor', 'Category', 'Activity', 'Old → New', 'Reason'];
  const activityCols = useTableColumns('activity-history', head, { required: ['Activity'] });
  const rows = filtered.map(l => [
    l.at,
    l.actor,
    <Badge t={l.category} />,
    l.text,
    l.oldValue || l.newValue ? `${l.oldValue ?? '-'} → ${l.newValue ?? '-'}` : '-',
    l.reason ?? '-',
  ]);

  return (
    <Card
      title="Activity & audit history"
      right={
        <div className="att-inline">
          {activityCols.control}
          <select value={cat} onChange={e => setCat(e.target.value as '' | ActivityCategory)} aria-label="Filter activity by category">
            {categories.map(c => <option key={c || 'all'} value={c}>{c || 'All categories'}</option>)}
          </select>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search logs, reason, actor..." aria-label="Filter activity history" />
        </div>
      }
    >
      <Tbl head={head} visibleIndices={activityCols.visibleIndices} empty="No matching activity logs." rows={rows} />
    </Card>
  );
}

/* ---------- 14. settings ---------- */
export function SettingsView({ db, act, onNotify }: ViewProps): ReactNode {
  const [s, setS] = useState(db.settings);
  const [lt, setLt] = useState({ name: '', days: 10, isPaid: true, carryForward: 2 });
  const leavePolicyHead = ['Leave type', 'Payroll', 'Days / year', 'Carry forward', ''];
  const leavePolicyCols = useTableColumns('settings-leave-types', leavePolicyHead);

  const handleBackup = (): void => {
    const json = JSON.stringify(db, null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `washdoor-attendance-backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Attendance backup exported.');
  };

  const handleRestore = (ev: ChangeEvent<HTMLInputElement>): void => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AttendanceDb;
        if (!Array.isArray(parsed.employees) || !Array.isArray(parsed.records)) {
          onNotify?.('Invalid backup file format.');
          return;
        }
        act('Attendance backup restored from JSON', () => parsed, { category: 'System' });
      } catch {
        onNotify?.('Unable to parse backup JSON.');
      }
    };
    reader.readAsText(file);
    ev.target.value = '';
  };

  return (
    <>
      <Card title="Attendance rules, half-day & overtime configuration">
        <div className="att-form">
          <Fld label="Standard work hours"><input type="number" min={1} max={24} value={s.workHours} onChange={e => setS({ ...s, workHours: Number(e.target.value) })} /></Fld>
          <Fld label="Grace period (min)"><input type="number" min={0} value={s.graceMin} onChange={e => setS({ ...s, graceMin: Number(e.target.value) })} /></Fld>
          <Fld label="Full-day min hours"><input type="number" min={1} max={24} step={0.5} value={s.fullDayHours} onChange={e => setS({ ...s, fullDayHours: Number(e.target.value) })} /></Fld>
          <Fld label="Half-day min hours"><input type="number" min={1} max={12} step={0.5} value={s.halfDayHours} onChange={e => setS({ ...s, halfDayHours: Number(e.target.value) })} /></Fld>
          <Fld label="Overtime multiplier"><input type="number" min={1} step={0.25} value={s.otRate} onChange={e => setS({ ...s, otRate: Number(e.target.value) })} /></Fld>
          <Fld label="Min OT minutes"><input type="number" min={0} step={5} value={s.minOtMin} onChange={e => setS({ ...s, minOtMin: Number(e.target.value) })} /></Fld>
          <button type="button" className="primary" onClick={() => act('Attendance rules updated', d => ({ ...d, settings: { ...d.settings, ...s } }), { category: 'System' })}>Save rules</button>
        </div>
      </Card>

      <Card title="Leave policy configuration" right={leavePolicyCols.control}>
        <div className="att-form">
          <Fld label="Leave type"><input value={lt.name} onChange={e => setLt({ ...lt, name: e.target.value })} placeholder="Leave name" /></Fld>
          <Fld label="Days / year"><input type="number" min={1} value={lt.days} onChange={e => setLt({ ...lt, days: Number(e.target.value) })} /></Fld>
          <Fld label="Carry-forward limit"><input type="number" min={0} value={lt.carryForward} onChange={e => setLt({ ...lt, carryForward: Number(e.target.value) })} /></Fld>
          <Fld label="Payroll impact">
            <select value={lt.isPaid ? 'paid' : 'unpaid'} onChange={e => setLt({ ...lt, isPaid: e.target.value === 'paid' })}>
              <option value="paid">Paid Leave</option>
              <option value="unpaid">Unpaid Leave</option>
            </select>
          </Fld>
          <button
            type="button"
            className="primary"
            disabled={!lt.name.trim()}
            onClick={() => {
              act(`Leave type added: ${lt.name.trim()}`, d => ({ ...d, leaveTypes: [...d.leaveTypes, { id: uid(), name: lt.name.trim(), days: lt.days, isPaid: lt.isPaid, carryForward: lt.carryForward }] }), { category: 'System' });
              setLt({ name: '', days: 10, isPaid: true, carryForward: 2 });
            }}
          >
            Add leave type
          </button>
        </div>
        <Tbl
          head={leavePolicyHead}
          visibleIndices={leavePolicyCols.visibleIndices}
          rows={db.leaveTypes.map(x => [
            x.name,
            <Badge t={x.isPaid ? 'Paid' : 'Unpaid'} />,
            x.days,
            `${x.carryForward} days`,
            <button type="button" className="mini no" disabled={db.leaveTypes.length < 2} onClick={() => act(`Leave type removed: ${x.name}`, d => ({ ...d, leaveTypes: d.leaveTypes.filter(y => y.id !== x.id) }), { category: 'System' })}>Remove</button>,
          ])}
        />
      </Card>

      <div className="att-grid2">
        <Card title="Export & print preferences">
          <div className="att-form">
            <Fld label="Default export format">
              <select value={s.defaultExport} onChange={e => setS({ ...s, defaultExport: e.target.value as ExportFormat })}>
                <option value="csv">CSV</option>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="pdf">PDF (.pdf)</option>
              </select>
            </Fld>
            <Fld label="Print sheet header"><input value={s.printHeader} onChange={e => setS({ ...s, printHeader: e.target.value })} /></Fld>
            <button type="button" className="primary" onClick={() => act('Export & print preferences saved', d => ({ ...d, settings: { ...d.settings, defaultExport: s.defaultExport, printHeader: s.printHeader } }), { category: 'System' })}>Save</button>
          </div>
          <div className="att-inline">
            <button
              type="button"
              className="mini"
              onClick={() => exportTabularData(
                s.defaultExport,
                `attendance-sheet-${todayStr()}`,
                s.printHeader || 'Washdoor Attendance Register',
                ['Code', 'Employee', 'Branch', 'Department', 'Shift'],
                db.employees.map(e => [e.code, e.name, branchName(db, e.branchId), e.dept, shiftOf(db, e).name])
              )}
            >
              <Icon name="download" size={14} /> Export Roster ({s.defaultExport.toUpperCase()})
            </button>
            <button type="button" className="mini" onClick={() => printSheet()}>
              <Icon name="printer" size={14} /> Print Sheet
            </button>
          </div>
        </Card>

        <Card title="Attendance data storage & backup">
          <p className="att-note">
            Stored locally in browser storage ({db.records.length} attendance records, {db.employees.length} employees, {db.logs.length} audit logs).
          </p>
          <div className="att-inline">
            <button type="button" className="mini" onClick={handleBackup}><Icon name="download" size={14} /> Download Backup (JSON)</button>
            <label className="mini att-file-btn">
              <span>Restore Backup</span>
              <input type="file" accept="application/json" onChange={handleRestore} style={{ display: 'none' }} />
            </label>
            <button
              type="button"
              className="mini no"
              onClick={() => { if (window.confirm('Reset all attendance data to the sample set?')) act('Data reset to sample set', () => seed(), { category: 'System' }); }}
            >
              Reset sample data
            </button>
          </div>
        </Card>
      </div>
    </>
  );
}
