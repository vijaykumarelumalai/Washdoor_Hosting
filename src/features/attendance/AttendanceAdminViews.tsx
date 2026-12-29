import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  createCompOff,
  createHoliday,
  createLeaveType,
  createRegularization,
  decideOvertimeRequest,
  decideRecordOvertime,
  decideRegularization,
  deleteHoliday,
  formatWeeklyOffSetting,
  getBranchAttendanceSummary,
  getDepartmentAttendanceSummary,
  syncAttendanceToPayroll,
  updateAttendanceSettings,
  updateEmployeeWeeklyOff,
  updateHoliday,
  updateMonthLock,
  markCompOffUsed,
} from '@/services/attendanceApiService';
import type {
  ActivityCategory,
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
  persistAttendanceAction,
  printSheet,
  range,
  renderTemplateText,
  shiftOf,
  summary,
  todayStr,
  uid,
  formatDateDDMMYYYY,
} from './attendanceEngine';
import { Approve, Badge, Card, EmpSelect, ExportBar, Fld, Icon, Stat, Tbl } from './attendanceUi';
import { useTableColumns } from './attendanceColumns';
import StaffDatePicker from '../staff-management/StaffDatePicker';
import StaffSelect from '../staff-management/StaffSelect';

/* ---------- 6. weekly off and holidays ---------- */
export function Holidays({ db, onNotify, reload }: ViewProps): ReactNode {
  const [h, setH] = useState<{ date: string; name: string; category: HolidayCategory }>({ date: todayStr(), name: '', category: 'Public' });
  const [editHolId, setEditHolId] = useState('');
  const [compForm, setCompForm] = useState({ empId: '', workedDate: todayStr(), reason: '' });
  const [empOffId, setEmpOffId] = useState('');
  const selectedCompEmpId = compForm.empId || db.employees[0]?.id || '';
  const selectedEmpOffId = empOffId || db.employees[0]?.id || '';
  const today = todayStr();
  const [calMonth, setCalMonth] = useState(today.slice(0, 7));
  const [first, last] = monthRange(`${calMonth}-01`);
  const cells: (string | null)[] = [...Array(dateOf(first).getDay()).fill(null), ...range(first, last)];

  const shiftMonth = (delta: number): void => {
    const d = dateOf(first);
    d.setMonth(d.getMonth() + delta);
    setCalMonth(iso(d).slice(0, 7));
  };

  const toggleDefaultOff = (d: number): void => {
    const has = db.settings.weeklyOff.includes(d);
    const nextDays = has ? db.settings.weeklyOff.filter(x => x !== d) : [...db.settings.weeklyOff, d];
    void persistAttendanceAction(
      () =>
        updateAttendanceSettings({
          workHours: db.settings.workHours,
          graceMin: db.settings.graceMin,
          fullDayHours: db.settings.fullDayHours,
          halfDayHours: db.settings.halfDayHours,
          otMultiplier: db.settings.otRate,
          minOtMin: db.settings.minOtMin,
          weeklyOff: formatWeeklyOffSetting(nextDays),
          defaultExport: db.settings.defaultExport,
          printHeader: db.settings.printHeader,
        }).then(() => undefined),
      reload,
      onNotify,
      `Default weekly off updated (${DAYS[d]})`,
      'Failed to update default weekly off.',
    );
  };

  const targetEmp = empOf(db, selectedEmpOffId);
  const empOffDays = targetEmp?.weeklyOff ?? db.settings.weeklyOff;
  const toggleEmpOff = (d: number): void => {
    if (!targetEmp) return;
    const nextDays = empOffDays.includes(d) ? empOffDays.filter(x => x !== d) : [...empOffDays, d];
    void persistAttendanceAction(
      () => updateEmployeeWeeklyOff(targetEmp.id, { days: nextDays.map(idx => DAYS[idx]) }).then(() => undefined),
      reload,
      onNotify,
      `Weekly off updated for ${targetEmp.name}`,
      'Failed to update employee weekly off.',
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
        <Card title="Default weekly off days" icon={<Icon name="holidays" size={16} />}>
          <div className="att-chips">
            {DAYS.map((n, i) => (
              <label key={n} className={db.settings.weeklyOff.includes(i) ? 'on' : ''}>
                <input type="checkbox" checked={db.settings.weeklyOff.includes(i)} onChange={() => toggleDefaultOff(i)} />{n}
              </label>
            ))}
          </div>
          <p className="att-note" style={{ margin: '10px 0 0', fontSize: 12.5 }}>
            Default weekly off schedule applied across all employees unless customized.
          </p>
        </Card>

        <Card
          title="Employee-wise weekly off"
          icon={<Icon name="daily" size={16} />}
          right={
            <div className="att-inline">
              {targetEmp?.weeklyOff && (
                <button
                  type="button"
                  className="mini cancel"
                  onClick={() => {
                    void persistAttendanceAction(
                      () => updateEmployeeWeeklyOff(targetEmp.id, { days: db.settings.weeklyOff.map(idx => DAYS[idx]) }).then(() => undefined),
                      reload,
                      onNotify,
                      `Reset weekly off to default for ${targetEmp.name}`,
                      'Failed to reset employee weekly off.',
                    );
                  }}
                >
                  Use default
                </button>
              )}
              <StaffSelect
                size="sm"
                value={selectedEmpOffId}
                onChange={setEmpOffId}
                options={db.employees.map(e => ({ value: e.id, label: e.name }))}
                aria-label="Select employee for weekly off"
              />
            </div>
          }
        >
          <div className="att-chips">
            {DAYS.map((n, i) => (
              <label key={n} className={empOffDays.includes(i) ? 'on' : ''}>
                <input type="checkbox" checked={empOffDays.includes(i)} onChange={() => toggleEmpOff(i)} />{n}
              </label>
            ))}
          </div>
          <p className="att-note" style={{ margin: '10px 0 0', fontSize: 12.5 }}>
            {targetEmp?.weeklyOff
              ? `Custom weekly off active for ${targetEmp.name}.`
              : `Following default weekly off for ${targetEmp?.name ?? 'selected employee'}.`}
          </p>
        </Card>
      </div>

      <div className="att-grid2">
        <Card title="Public & festival holidays" icon={<Icon name="holidays" size={16} />} right={holCols.control}>
          <div className="att-form">
            <Fld label="Date">
              <StaffDatePicker
                size="sm"
                value={h.date}
                onChange={d => setH({ ...h, date: d })}
                aria-label="Holiday date"
              />
            </Fld>
            <Fld label="Holiday name"><input value={h.name} onChange={e => setH({ ...h, name: e.target.value })} placeholder="e.g. Pongal, Republic Day" /></Fld>
            <Fld label="Category">
              <StaffSelect
                size="sm"
                value={h.category}
                onChange={val => setH({ ...h, category: val as HolidayCategory })}
                options={[
                  { value: 'Public', label: 'Public Holiday' },
                  { value: 'Festival', label: 'Festival Holiday' },
                ]}
                aria-label="Holiday category"
              />
            </Fld>
            <button
              type="button"
              className="primary"
              disabled={!h.name.trim()}
              onClick={() => {
                if (editHolId) {
                  void persistAttendanceAction(
                    () => updateHoliday(editHolId, { date: h.date, name: h.name.trim(), category: h.category }).then(() => undefined),
                    reload,
                    onNotify,
                    `Holiday updated: ${h.name.trim()}`,
                    'Failed to update holiday.',
                  ).then(ok => {
                    if (ok) {
                      setEditHolId('');
                      setH({ date: todayStr(), name: '', category: 'Public' });
                    }
                  });
                } else {
                  void persistAttendanceAction(
                    () => createHoliday({ date: h.date, name: h.name.trim(), category: h.category }).then(() => undefined),
                    reload,
                    onNotify,
                    `Holiday added: ${h.name.trim()} (${h.date})`,
                    'Failed to add holiday.',
                  ).then(ok => {
                    if (ok) setH({ date: todayStr(), name: '', category: 'Public' });
                  });
                }
              }}
            >
              {editHolId ? 'Update holiday' : 'Add holiday'}
            </button>
            {editHolId && (
              <button type="button" className="mini cancel" onClick={() => { setEditHolId(''); setH({ date: todayStr(), name: '', category: 'Public' }); }}>Cancel</button>
            )}
          </div>
          <Tbl
            resizable
            resizeKey="washdoor_att_holidays_list_col_widths"
            head={holHead}
            visibleIndices={holCols.visibleIndices}
            empty="No holidays added."
            rows={[...db.holidays].sort((a, b) => a.date.localeCompare(b.date)).map(x => [
              formatDateDDMMYYYY(x.date),
              x.name,
              <Badge t={x.category} />,
              <span className="att-btns">
                <button type="button" className="mini" onClick={() => { setEditHolId(x.id); setH({ date: x.date, name: x.name, category: x.category }); }}>Edit</button>
                <button
                  type="button"
                  className="mini no"
                  onClick={() => {
                    void persistAttendanceAction(
                      () => deleteHoliday(x.id),
                      reload,
                      onNotify,
                      `Holiday removed: ${x.name}`,
                      'Failed to remove holiday.',
                    );
                  }}
                >
                  Remove
                </button>
              </span>,
            ])}
          />
        </Card>

        <Card
          title={dateOf(first).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}
          icon={<Icon name="calendarCheck" size={16} />}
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
              : <div key={`x${i}`} className="empty" aria-hidden="true" />)}
          </div>
          <div className="att-legend">
            <span className="att-legend-item"><i className="hol" /> Holiday</span>
            <span className="att-legend-item"><i className="off" /> Weekly off</span>
            <span className="att-legend-item"><i className="now" /> Today</span>
          </div>
        </Card>
      </div>

      <Card title="Working on holidays" icon={<Icon name="shifts" size={16} />} right={holWorkCols.control}>
        <Tbl
          resizable
          resizeKey="washdoor_att_holidays_workers_col_widths"
          head={holWorkHead}
          visibleIndices={holWorkCols.visibleIndices}
          empty="No attendance recorded on holiday dates."
          rows={holidayWorkers}
        />
      </Card>

      <Card title="Compensatory off management" icon={<Icon name="holidays" size={16} />} right={compOffCols.control}>
        <div className="att-form">
          <Fld label="Employee">
            <StaffSelect
              size="sm"
              value={selectedCompEmpId}
              onChange={v => setCompForm({ ...compForm, empId: v })}
              options={db.employees.map(e => ({ value: e.id, label: e.name }))}
              aria-label="Select employee for comp-off"
            />
          </Fld>
          <Fld label="Worked date">
            <StaffDatePicker
              size="sm"
              value={compForm.workedDate}
              maxDate={today}
              onChange={d => setCompForm({ ...compForm, workedDate: d })}
              aria-label="Comp-off worked date"
            />
          </Fld>
          <Fld label="Reason"><input value={compForm.reason} onChange={e => setCompForm({ ...compForm, reason: e.target.value })} placeholder="Holiday / Sunday duty" /></Fld>
          <button
            type="button"
            className="primary"
            disabled={!selectedCompEmpId || !compForm.reason.trim()}
            onClick={() => {
              void persistAttendanceAction(
                () =>
                  createCompOff({
                    employeeId: selectedCompEmpId,
                    workedDate: compForm.workedDate,
                    reason: compForm.reason.trim(),
                  }).then(() => undefined),
                reload,
                onNotify,
                `Comp-off granted to ${nameOf(db, selectedCompEmpId)}`,
                'Failed to grant compensatory off.',
              ).then(ok => {
                if (ok) setCompForm({ ...compForm, reason: '' });
              });
            }}
          >
            Grant Comp-Off
          </button>
        </div>
        <Tbl
          resizable
          resizeKey="washdoor_att_holidays_compoff_col_widths"
          head={compOffHead}
          visibleIndices={compOffCols.visibleIndices}
          empty="No compensatory offs granted."
          rows={db.compOffs.map(c => [
            nameOf(db, c.empId),
            formatDateDDMMYYYY(c.workedDate),
            c.reason,
            <Badge t={c.status} />,
            c.status === 'Available' ? (
              <button
                type="button"
                className="mini"
                onClick={() => {
                  void persistAttendanceAction(
                    () => markCompOffUsed(c.id, { usedDate: todayStr() }).then(() => undefined),
                    reload,
                    onNotify,
                    `Comp-off marked used: ${nameOf(db, c.empId)}`,
                    'Failed to mark comp-off as used.',
                  );
                }}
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
export function Overtime({ db, onNotify, reload }: ViewProps): ReactNode {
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
    void persistAttendanceAction(
      () =>
        (kind === 'rec'
          ? decideRecordOvertime(id, { status: 'Approved', reason: 'Approved' })
          : decideOvertimeRequest(id, { status: 'Approved', reason: 'Approved' })
        ).then(() => undefined),
      reload,
      onNotify,
      kind === 'rec' ? `Overtime approved: ${who}` : `Overtime request approved: ${who}`,
      'Failed to approve overtime.',
    );
  };

  return (
    <>
      {/* Summary stat cards temporarily commented out
      <div className="att-filter-bar staff-branch-toolbar">
        <div className="staff-branch-toolbar-info">
          <Icon name="branches" size={16} />
          <div>
            <strong>Branch &amp; Department Attendance</strong>
            <p className="att-note" style={{ margin: 0 }}>
              Select a date to compare branch-wise and department-wise attendance.
            </p>
          </div>
        </div>
        <div className="att-inline">
          <Fld label="Attendance Date">
            <StaffDatePicker
              size="sm"
              className="no-print"
              value={date}
              maxDate={today}
              onChange={handleDateChange}
              aria-label="Attendance date for branch summary"
            />
          </Fld>
          {date !== today && (
            <button type="button" className="mini cancel" onClick={() => handleDateChange(today)}>
              Today
            </button>
          )}
        </div>
      </div>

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
                const target = rejectTarget;
                const reason = rejectReason.trim();
                void persistAttendanceAction(
                  () =>
                    (target.kind === 'rec'
                      ? decideRecordOvertime(target.id, { status: 'Rejected', reason })
                      : decideOvertimeRequest(target.id, { status: 'Rejected', reason })
                    ).then(() => undefined),
                  reload,
                  onNotify,
                  target.kind === 'rec' ? `Overtime rejected: ${target.who}` : `Overtime request rejected: ${target.who}`,
                  'Failed to reject overtime.',
                ).then(ok => {
                  if (ok) {
                    setRejectTarget(null);
                    setRejectReason('');
                  }
                });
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
          resizable
          resizeKey="washdoor_att_overtime_hist_col_widths"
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
        <Tbl resizable resizeKey="washdoor_att_overtime_emp_col_widths" head={otEmpHead} visibleIndices={otEmpCols.visibleIndices} rows={empSummary} />
      </Card>
      <Card title="Branch-wise overtime" right={otBranchCols.control}>
        <Tbl resizable resizeKey="washdoor_att_overtime_branch_col_widths" head={otBranchHead} visibleIndices={otBranchCols.visibleIndices} rows={branchSummary} />
      </Card>
    </>
  );
}

/* ---------- 8. branches ---------- */
export function Branches({ db, reload }: ViewProps): ReactNode {
  const today = todayStr();
  const [date, setDate] = useState(today);
  const [branchSummaryApi, setBranchSummaryApi] = useState<Record<string, { present: number; absent: number; late: number; total: number }>>({});
  const [deptSummaryApi, setDeptSummaryApi] = useState<Record<string, { present: number; absent: number; late: number; total: number }>>({});

  const handleDateChange = (nextDate: string): void => {
    setDate(nextDate);
    if (nextDate.slice(0, 7) !== date.slice(0, 7)) {
      void reload?.([nextDate.slice(0, 7)]);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      getBranchAttendanceSummary(date),
      getDepartmentAttendanceSummary(date),
    ])
      .then(([branchesRes, deptsRes]) => {
        if (!active) return;
        const bMap: Record<string, { present: number; absent: number; late: number; total: number }> = {};
        branchesRes.forEach(item => {
          bMap[item.groupKey || item.groupName] = item;
        });
        const dMap: Record<string, { present: number; absent: number; late: number; total: number }> = {};
        deptsRes.forEach(item => {
          dMap[item.groupName || item.groupKey] = item;
        });
        setBranchSummaryApi(bMap);
        setDeptSummaryApi(dMap);
      })
      .catch(() => {
        /* summary falls back cleanly to hydrated employee/record counts */
      });
    return () => {
      active = false;
    };
  }, [date, db.records.length]);

  const computeStats = (
    list: typeof db.employees,
    apiRow?: { present: number; absent: number; late: number; total: number },
  ): { total: number; pres: number; half: number; late: number; absent: number; leave: number; pctNum: number } => {
    const s = list.map(e => dayStatus(db, e, date).label);
    const c = (...l: string[]): number => s.filter(x => l.includes(x)).length;
    const total = apiRow ? apiRow.total : list.length;
    const pres = apiRow ? apiRow.present : c('Present', 'Late', 'Worked on Holiday');
    const half = c('Half-day');
    const late = apiRow ? apiRow.late : c('Late');
    const absent = apiRow ? apiRow.absent : c('Absent');
    const leave = c('Leave');
    const pctNum = total ? Math.round(((pres + half * 0.5) / total) * 100) : 0;
    return { total, pres, half, late, absent, leave, pctNum };
  };

  const renderSummaryCells = (
    name: string,
    stats: ReturnType<typeof computeStats>,
  ): ReactNode[] => {
    const pctCls =
      stats.pctNum >= 80 ? 'is-active' : stats.pctNum >= 50 ? 'is-leave' : stats.pctNum > 0 ? 'is-probation' : 'is-inactive';
    return [
      <strong className="staff-grid-strong" key={`${name}-lbl`}>{name}</strong>,
      <span className="staff-grid-chip is-count" key={`${name}-tot`}>{stats.total}</span>,
      <span className={`att-badge ${stats.pres > 0 ? 't-present' : 't-leave'}`} key={`${name}-pres`}>{stats.pres}</span>,
      stats.half > 0 ? <span className="att-badge t-pending" key={`${name}-half`}>{stats.half}</span> : <span className="att-mut" key={`${name}-half`}>0</span>,
      stats.late > 0 ? <span className="att-badge t-pending" key={`${name}-late`}>{stats.late}</span> : <span className="att-mut" key={`${name}-late`}>0</span>,
      stats.absent > 0 ? <span className="att-badge t-absent" key={`${name}-abs`}>{stats.absent}</span> : <span className="att-mut" key={`${name}-abs`}>0</span>,
      stats.leave > 0 ? <span className="att-badge t-leave" key={`${name}-lv`}>{stats.leave}</span> : <span className="att-mut" key={`${name}-lv`}>0</span>,
      <div className="staff-grid-progress" key={`${name}-pct`}>
        <div className="staff-grid-progress-track">
          <div className={`staff-grid-progress-fill ${pctCls}`} style={{ width: `${Math.min(100, stats.pctNum)}%` }} />
        </div>
        <span className="staff-grid-mono">{stats.pctNum}%</span>
      </div>,
    ];
  };

  const toExportRow = (name: string, stats: ReturnType<typeof computeStats>): (string | number)[] => [
    name, stats.total, stats.pres, stats.half, stats.late, stats.absent, stats.leave, `${stats.pctNum}%`,
  ];

  const depts = [...new Set(db.employees.map(e => e.dept).filter(Boolean))];
  const branchHead = ['Branch', 'Employees', 'Present', 'Half-day', 'Late', 'Absent', 'On leave', 'Attendance %'];
  const branchStats = db.branches.map(b => ({
    name: b.name,
    stats: computeStats(db.employees.filter(e => e.branchId === b.id), branchSummaryApi[b.id] ?? branchSummaryApi[b.name]),
  }));
  const branchRows = branchStats.map(b => renderSummaryCells(b.name, b.stats));
  const branchExportRows = branchStats.map(b => toExportRow(b.name, b.stats));
  const branchCols = useTableColumns('branches-summary', branchHead);

  const deptHead = ['Department', 'Employees', 'Present', 'Half-day', 'Late', 'Absent', 'On leave', 'Attendance %'];
  const deptStats = depts.map(d => ({
    name: d,
    stats: computeStats(db.employees.filter(e => e.dept === d), deptSummaryApi[d]),
  }));
  const deptRows = deptStats.map(d => renderSummaryCells(d.name, d.stats));
  const deptExportRows = deptStats.map(d => toExportRow(d.name, d.stats));
  const deptCols = useTableColumns('branches-dept', deptHead);

  const overallStats = computeStats(db.employees);

  return (
    <>
      <div className="att-filter-bar staff-branch-toolbar">
        <div className="staff-branch-toolbar-info">
          <Icon name="branches" size={16} />
          <div>
            <strong>Branch &amp; Department Attendance</strong>
            <p className="att-note" style={{ margin: 0 }}>
              Select a date to compare branch-wise and department-wise attendance.
            </p>
          </div>
        </div>
        <div className="att-inline">
          <Fld label="Attendance Date">
            <StaffDatePicker
              size="sm"
              className="no-print"
              value={date}
              maxDate={today}
              onChange={handleDateChange}
              aria-label="Attendance date for branch summary"
            />
          </Fld>
          {date !== today && (
            <button type="button" className="mini cancel" onClick={() => handleDateChange(today)}>
              Today
            </button>
          )}
        </div>
      </div>

      <div className="att-stats">
        <Stat label="Branches" value={db.branches.length} sub="Active locations" icon={<Icon name="branches" size={18} />} />
        <Stat label="Departments" value={depts.length} sub="Active teams" icon={<Icon name="daily" size={18} />} />
        <Stat label="Present" value={overallStats.pres} tone="ok" sub={formatDateDDMMYYYY(date)} icon={<Icon name="check" size={18} />} />
        <Stat
          label="Overall attendance"
          value={`${overallStats.pctNum}%`}
          tone={overallStats.pctNum >= 80 ? 'ok' : overallStats.pctNum >= 50 ? 'info' : 'warn'}
          sub={`${overallStats.pres} of ${overallStats.total} staff`}
          icon={<Icon name="reports" size={18} />}
        />
      </div>

      <Card
        title="Branch-wise attendance summary"
        icon={<Icon name="branches" size={16} />}
        right={
          <div className="att-inline">
            {branchCols.control}
            <span className="att-head-date no-print" style={{ padding: '6px 10px', fontSize: 12.5 }}>
              <Icon name="calendarCheck" size={13} />
              <span>{formatDateDDMMYYYY(date)}</span>
            </span>
            <span className="att-print-date">{formatDateDDMMYYYY(date)}</span>
            <ExportBar
              filenameBase={`branch-attendance-${date}`}
              title={`Branch Attendance (${formatDateDDMMYYYY(date)})`}
              head={branchCols.visibleHead}
              rows={branchCols.filterRows(branchExportRows)}
            />
          </div>
        }
      >
        <Tbl
          resizable
          resizeKey="washdoor_att_branches_summary_col_widths"
          head={branchHead}
          visibleIndices={branchCols.visibleIndices}
          empty="No branches found."
          rows={branchRows}
        />
      </Card>

      <Card
        title="Department-wise attendance"
        icon={<Icon name="daily" size={16} />}
        right={
          <div className="att-inline">
            {deptCols.control}
            <span className="att-head-date no-print" style={{ padding: '6px 10px', fontSize: 12.5 }}>
              <Icon name="calendarCheck" size={13} />
              <span>{formatDateDDMMYYYY(date)}</span>
            </span>
            <span className="att-print-date">{formatDateDDMMYYYY(date)}</span>
            <ExportBar
              filenameBase={`department-attendance-${date}`}
              title={`Department Attendance (${formatDateDDMMYYYY(date)})`}
              head={deptCols.visibleHead}
              rows={deptCols.filterRows(deptExportRows)}
            />
          </div>
        }
      >
        <Tbl
          resizable
          resizeKey="washdoor_att_departments_summary_col_widths"
          head={deptHead}
          visibleIndices={deptCols.visibleIndices}
          empty="No departments found."
          rows={deptRows}
        />
      </Card>
    </>
  );
}

/* ---------- 9. regularization & approval management ---------- */
export function Regularize({ db, act, onNotify, reload }: ViewProps): ReactNode {
  const [f, setF] = useState<{
    empId: string; type: RegularizationType; date: string; in: string; out: string; reason: string;
  }>({
    empId: '',
    type: 'Missed Check-out',
    date: addDays(todayStr(), -1),
    in: '09:00',
    out: '18:00',
    reason: '',
  });
  const selectedRegEmpId = f.empId || db.employees[0]?.id || '';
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
          <Fld label="Employee"><EmpSelect db={db} value={selectedRegEmpId} onChange={v => setF({ ...f, empId: v })} /></Fld>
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
            disabled={!selectedRegEmpId || !f.reason.trim()}
            onClick={() => {
              void persistAttendanceAction(
                () =>
                  createRegularization({
                    employeeId: selectedRegEmpId,
                    reqType: f.type,
                    workDate: f.date,
                    requestedIn: f.in,
                    requestedOut: f.out,
                    reason: f.reason.trim(),
                  }).then(() => undefined),
                reload,
                onNotify,
                `${f.type} requested: ${nameOf(db, selectedRegEmpId)} (${f.date})`,
                'Failed to submit regularization request.',
              ).then(ok => {
                if (ok) setF({ ...f, reason: '' });
              });
            }}
          >
            Submit request
          </button>
        </div>
      </Card>

      {missingPunches.length > 0 && (
        <Card title="Missing check-in / check-out punches detected" right={missingCols.control}>
          <Tbl
            resizable
            resizeKey="washdoor_att_reg_missing_col_widths"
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
          resizable
          resizeKey="washdoor_att_reg_hist_col_widths"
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
                  void persistAttendanceAction(
                    () => decideRegularization(r.id, { status: 'Approved', reason: 'Approved by manager' }).then(() => undefined),
                    reload,
                    onNotify,
                    `Regularization approved: ${nameOf(db, r.empId)} (${r.date})`,
                    'Failed to approve regularization.',
                  );
                }}
                onNo={() => {
                  void persistAttendanceAction(
                    () => decideRegularization(r.id, { status: 'Rejected', reason: 'Rejected by manager' }).then(() => undefined),
                    reload,
                    onNotify,
                    `Regularization rejected: ${nameOf(db, r.empId)} (${r.date})`,
                    'Failed to reject regularization.',
                  );
                }}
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
          resizable
          resizeKey="washdoor_att_reg_review_col_widths"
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
          <Fld label="Month">
            <StaffDatePicker
              mode="month"
              value={lockMonth}
              onChange={setLockMonth}
              aria-label="Attendance lock month"
            />
          </Fld>
          <Fld label={isLocked ? 'Reopen reason *' : 'Lock note'}><input value={lockReason} onChange={e => setLockReason(e.target.value)} placeholder={isLocked ? 'Reason to reopen...' : 'Payroll finalized'} /></Fld>
          {isLocked ? (
            <button
              type="button"
              className="primary"
              disabled={!lockReason.trim()}
              onClick={() => {
                void persistAttendanceAction(
                  () => updateMonthLock(lockMonth, { month: lockMonth, locked: false, reason: lockReason.trim() }).then(() => undefined),
                  reload,
                  onNotify,
                  `Attendance period reopened: ${lockMonth}`,
                  'Failed to reopen attendance period.',
                ).then(ok => {
                  if (ok) setLockReason('');
                });
              }}
            >
              <Icon name="unlock" size={14} /> Reopen Period
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={() => {
                void persistAttendanceAction(
                  () => updateMonthLock(lockMonth, { month: lockMonth, locked: true, reason: lockReason.trim() || 'Month closed' }).then(() => undefined),
                  reload,
                  onNotify,
                  `Attendance period locked: ${lockMonth}`,
                  'Failed to lock attendance period.',
                ).then(ok => {
                  if (ok) setLockReason('');
                });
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
      <Tbl resizable resizeKey={`washdoor_att_reports_${type}_col_widths`} head={head} visibleIndices={reportCols.visibleIndices} rows={rows} empty="No data for these filters." />
    </Card>
  );
}

/* ---------- 11. payroll ---------- */
export function Payroll({ db, onNotify, reload }: ViewProps): ReactNode {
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
          <StaffDatePicker
            mode="month"
            size="sm"
            className="no-print"
            value={month}
            onChange={setMonth}
            aria-label="Payroll sync month"
          />
          <span className="att-print-date">{month}</span>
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
      <Tbl resizable resizeKey="washdoor_att_payroll_sync_col_widths" head={head} visibleIndices={payrollCols.visibleIndices} rows={tableRows} />
      <div className="att-foot">
        <span>{sent ? <>Synced to payroll on {sent} <Badge t="Approved" /></> : 'Not synced yet for this month'}</span>
        <button
          type="button"
          className="primary"
          onClick={() => {
            void persistAttendanceAction(
              () => syncAttendanceToPayroll({ month }).then(() => undefined),
              reload,
              onNotify,
              `Payroll attendance synced for ${month}`,
              'Failed to sync attendance to payroll.',
            );
          }}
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
          resizable
          resizeKey="washdoor_att_notices_col_widths"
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
      icon={<Icon name="activity" size={16} />}
      right={
        <div className="att-inline">
          <span className="att-count-pill">{filtered.length} logs</span>
          {activityCols.control}
          <select value={cat} onChange={e => setCat(e.target.value as '' | ActivityCategory)} aria-label="Filter activity by category">
            {categories.map(c => <option key={c || 'all'} value={c}>{c || 'All categories'}</option>)}
          </select>
          <div className="att-activity-search">
            <Icon name="search" size={14} />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search logs, reason, actor..." aria-label="Filter activity history" />
          </div>
        </div>
      }
    >
      <Tbl resizable resizeKey="washdoor_att_activity_col_widths" head={head} visibleIndices={activityCols.visibleIndices} empty="No matching activity logs." rows={rows} />
    </Card>
  );
}

/* ---------- 14. settings ---------- */
export function SettingsView({ db, onNotify, reload }: ViewProps): ReactNode {
  const [s, setS] = useState(db.settings);
  const [lt, setLt] = useState({ name: '', days: 10, isPaid: true, carryForward: 2 });
  const leavePolicyHead = ['Leave type', 'Payroll', 'Days / year', 'Carry forward', ''];
  const leavePolicyCols = useTableColumns('settings-leave-types', leavePolicyHead);

  useEffect(() => {
    setS(db.settings);
  }, [db.settings]);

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

  const saveSettings = (successMsg: string): void => {
    void persistAttendanceAction(
      () =>
        updateAttendanceSettings({
          workHours: s.workHours,
          graceMin: s.graceMin,
          fullDayHours: s.fullDayHours,
          halfDayHours: s.halfDayHours,
          otMultiplier: s.otRate,
          minOtMin: s.minOtMin,
          weeklyOff: formatWeeklyOffSetting(s.weeklyOff),
          defaultExport: s.defaultExport,
          printHeader: s.printHeader,
        }).then(() => undefined),
      reload,
      onNotify,
      successMsg,
      'Failed to save attendance settings.',
    );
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
          <button type="button" className="primary" onClick={() => saveSettings('Attendance rules updated')}>Save rules</button>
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
              void persistAttendanceAction(
                () =>
                  createLeaveType({
                    name: lt.name.trim(),
                    annualDays: lt.days,
                    isPaid: lt.isPaid,
                    carryForwardDays: lt.carryForward,
                  }).then(() => undefined),
                reload,
                onNotify,
                `Leave type added: ${lt.name.trim()}`,
                'Failed to add leave type.',
              ).then(ok => {
                if (ok) setLt({ name: '', days: 10, isPaid: true, carryForward: 2 });
              });
            }}
          >
            Add leave type
          </button>
        </div>
        <Tbl
          resizable
          resizeKey="washdoor_att_settings_leave_col_widths"
          head={leavePolicyHead}
          visibleIndices={leavePolicyCols.visibleIndices}
          rows={db.leaveTypes.map(x => [
            x.name,
            <Badge t={x.isPaid ? 'Paid' : 'Unpaid'} />,
            x.days,
            `${x.carryForward} days`,
            '-',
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
            <button type="button" className="primary" onClick={() => saveSettings('Export & print preferences saved')}>Save</button>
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
                db.employees.map(e => [e.code, e.name, branchName(db, e.branchId), e.dept, shiftOf(db, e)?.name ?? '-'])
              )}
            >
              <Icon name="download" size={14} /> Export Roster ({s.defaultExport.toUpperCase()})
            </button>
            <button type="button" className="mini" onClick={() => printSheet()}>
              <Icon name="printer" size={14} /> Print Sheet
            </button>
          </div>
        </Card>

        <Card title="Attendance data export">
          <p className="att-note">
            Synced with Spring Boot backend ({db.records.length} attendance records, {db.employees.length} employees, {db.logs.length} audit logs).
          </p>
          <div className="att-inline">
            <button type="button" className="mini" onClick={handleBackup}><Icon name="download" size={14} /> Download Snapshot (JSON)</button>
          </div>
        </Card>
      </div>
    </>
  );
}
