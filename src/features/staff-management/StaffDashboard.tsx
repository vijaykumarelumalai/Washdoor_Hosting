import { useState } from 'react';
import type { ReactNode } from 'react';
import { Badge, Card, Icon, Stat } from '../attendance/attendanceUi';
import { branchName, dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import Pager, { usePaged } from './Pager';

// Attendance labels that count as "present" (same rule as the Attendance dashboard)
const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

export default function StaffDashboard(): ReactNode {
  const { db } = useAttendanceDb();
  const pg = usePaged(5);
  const today = todayStr();
  const [branch, setBranch] = useState('');
  const [dept, setDept] = useState('');
  const [q, setQ] = useState('');

  const rows = db.employees.map(e => {
    const s = dayStatus(db, e, today);
    return { e, label: s.label, checkIn: s.rec?.in || '-' };
  });

  const list = rows.filter(r =>
    (!branch || r.e.branchId === branch) &&
    (!dept || r.e.dept === dept) &&
    (!q || (r.e.name + r.e.code).toLowerCase().includes(q.toLowerCase()))
  );

  const total = list.length;
  const present = list.filter(r => PRESENT.includes(r.label)).length;
  const absent = list.filter(r => r.label === 'Absent').length;
  const onLeave = list.filter(r => r.label === 'Leave').length;

  const depts = [...new Set(db.employees.map(e => e.dept))];
  const summary = (items: typeof rows): { total: number; present: number } => ({
    total: items.length,
    present: items.filter(r => PRESENT.includes(r.label)).length,
  });

  return (
    <>
      <div className="att-filter-bar">
        <div className="att-inline">
          <select value={branch} onChange={e => { setBranch(e.target.value); pg.setPage(1); }} aria-label="Filter by branch">
            <option value="">All branches</option>
            {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select value={dept} onChange={e => { setDept(e.target.value); pg.setPage(1); }} aria-label="Filter by department">
            <option value="">All departments</option>
            {depts.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <input
            value={q}
            onChange={e => { setQ(e.target.value); pg.setPage(1); }}
            placeholder="Search name or ID"
            aria-label="Search employee"
          />
        </div>
      </div>

      <div className="att-stats">
        <Stat label="Total Staff" value={total} icon={<Icon name="daily" size={18} />} />
        <Stat label="Present Today" value={present} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label="Absent Today" value={absent} tone="bad" icon={<Icon name="close" size={18} />} />
        <Stat label="On Leave" value={onLeave} tone="info" icon={<Icon name="plane" size={18} />} />
      </div>

      <div className="att-grid2">
        <Card title="Department-wise summary" icon={<Icon name="branches" size={16} />}>
          {depts.map(d => {
            const s = summary(rows.filter(r => r.e.dept === d && (!branch || r.e.branchId === branch)));
            return (
              <div key={d} className="att-prog">
                <div><b>{d}</b><span>{s.present} of {s.total} present</span></div>
                <div className="track"><i style={{ width: `${s.total ? (s.present / s.total) * 100 : 0}%` }} /></div>
              </div>
            );
          })}
        </Card>

        <Card title="Branch-wise summary" icon={<Icon name="branches" size={16} />}>
          {db.branches.map(b => {
            const s = summary(rows.filter(r => r.e.branchId === b.id && (!dept || r.e.dept === dept)));
            return (
              <div key={b.id} className="att-prog">
                <div><b>{b.name}</b><span>{s.present} of {s.total} present</span></div>
                <div className="track"><i style={{ width: `${s.total ? (s.present / s.total) * 100 : 0}%` }} /></div>
              </div>
            );
          })}
        </Card>
      </div>

      <Card title="Team directory" icon={<Icon name="daily" size={16} />}>
        <div className="att-scroll">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department</th>
                <th>Branch</th>
                <th>Check-in</th>
                <th>Today</th>
              </tr>
            </thead>
            <tbody>
              {pg.slice(list).map(r => (
                <tr key={r.e.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 700, fontSize: 12 }}>
                        {initials(r.e.name)}
                      </span>
                      <div>
                        <b>{r.e.name}</b>
                        <div style={{ color: 'var(--mut)', fontSize: 12 }}>{r.e.code}</div>
                      </div>
                    </div>
                  </td>
                  <td>{r.e.dept}</td>
                  <td>{branchName(db, r.e.branchId)}</td>
                  <td>{r.checkIn}</td>
                  <td><Badge t={r.label} /></td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--mut)' }}>No employees found.</td></tr>
              )}
            </tbody>
            <tfoot><Pager pg={pg} total={list.length} cols={5} /></tfoot>
          </table>
        </div>
      </Card>
    </>
  );
}