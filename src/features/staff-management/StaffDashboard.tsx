import type { ReactNode } from 'react';
import { Badge, Card, Icon, ProgressRing, Stat, Tbl } from '../attendance/attendanceUi';
import { branchName, dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

export default function StaffDashboard(): ReactNode {
  const { db } = useAttendanceDb();
  const today = todayStr();

  const rows = db.employees.map(e => {
    const s = dayStatus(db, e, today);
    return { e, label: s.label, checkIn: s.rec?.in || '-' };
  });

  const total = rows.length;
  const present = rows.filter(r => PRESENT.includes(r.label)).length;
  const absent = rows.filter(r => r.label === 'Absent').length;
  const onLeave = rows.filter(r => r.label === 'Leave').length;
  const pct = total ? (present / total) * 100 : 0;

  const depts = [...new Set(db.employees.map(e => e.dept))];
  const summary = (items: typeof rows): { total: number; present: number } => ({
    total: items.length,
    present: items.filter(r => PRESENT.includes(r.label)).length,
  });

  return (
    <>
      <div className="att-stats">
        <Stat label="Total Staff" value={total} icon={<Icon name="daily" size={18} />} />
        <Stat label="Present Today" value={present} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label="Absent Today" value={absent} tone="bad" icon={<Icon name="close" size={18} />} />
        <Stat label="On Leave" value={onLeave} tone="info" icon={<Icon name="plane" size={18} />} />
        <ProgressRing percent={pct} label="Attendance" />
      </div>

      <div className="att-grid2">
        <Card title="Department-wise summary" icon={<Icon name="branches" size={16} />}>
          {depts.map(d => {
            const s = summary(rows.filter(r => r.e.dept === d));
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
            const s = summary(rows.filter(r => r.e.branchId === b.id));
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
        <Tbl
          head={['Employee', 'Department', 'Branch', 'Check-in', 'Today']}
          defaultPageSize={10}
          empty="No employees found."
          rows={rows.map(r => [
            <div className="staff-emp" key={r.e.id}>
              <span className="staff-avatar">{initials(r.e.name)}</span>
              <div className="staff-emp-meta">
                <b>{r.e.name}</b>
                <small>{r.e.code}</small>
              </div>
            </div>,
            r.e.dept,
            branchName(db, r.e.branchId),
            r.checkIn,
            <Badge t={r.label} />,
          ])}
        />
      </Card>
    </>
  );
}
