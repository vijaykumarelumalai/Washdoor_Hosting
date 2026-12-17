import type { ReactNode } from 'react';
import { Badge, Card, Icon, ProgressRing, Stat, Tbl } from '../attendance/attendanceUi';
import { branchName, dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import { useStaff } from './staffStore';
import { useOrg } from './orgStore';
import { useStaffPrefs } from './staffPrefs';

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

export default function StaffDashboard(): ReactNode {
  const { db } = useAttendanceDb();
const { staff } = useStaff();
  const { stores } = useOrg();
  const { t } = useStaffPrefs();
  const today = todayStr();

  const rows = staff?.map(e => ({ e, label: 'Not marked', checkIn: '-' })) ?? [];

  const total = staff?.length ?? 0;
  const present = rows.filter(r => PRESENT.includes(r.label)).length;
  const absent = rows.filter(r => r.label === 'Absent').length;
  const onLeave = rows.filter(r => r.label === 'Leave').length;
  const pct = total ? (present / total) * 100 : 0;

  const depts = [...new Set(staff?.map(e => e.dept).filter(Boolean) ?? [])];
  const summary = (items: typeof rows): { total: number; present: number } => ({
    total: items.length,
    present: items.filter(r => PRESENT.includes(r.label)).length,
  });

  return (
    <>
      <div className="att-stats">
        <Stat label={t('staff_total_staff', 'Total Staff')} value={total} icon={<Icon name="daily" size={18} />} />
        <Stat label={t('staff_present_today', 'Present Today')} value={present} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_absent_today', 'Absent Today')} value={absent} tone="bad" icon={<Icon name="close" size={18} />} />
        <Stat label={t('staff_on_leave', 'On Leave')} value={onLeave} tone="info" icon={<Icon name="plane" size={18} />} />
        <ProgressRing percent={pct} label={t('staff_attendance', 'Attendance')} />
      </div>

      <div className="att-grid2">
        <Card title={t('staff_dept_summary', 'Department-wise summary')} icon={<Icon name="branches" size={16} />}>
          {depts.map(d => {
            const s = summary(rows.filter(r => r.e.dept === d));
            return (
              <div key={d} className="att-prog">
                <div><b>{d}</b><span>{t('staff_present_of_total', { present: s.present, total: s.total })}</span></div>
                <div className="track"><i style={{ width: `${s.total ? (s.present / s.total) * 100 : 0}%` }} /></div>
              </div>
            );
          })}
        </Card>

        <Card title={t('staff_branch_summary', 'Branch-wise summary')} icon={<Icon name="branches" size={16} />}>
          {stores?.map(b => {
            const s = summary(rows.filter(r => r.e.branchId === b.id));
            return (
              <div key={b.id} className="att-prog">
                <div><b>{b.name}</b><span>{t('staff_present_of_total', { present: s.present, total: s.total })}</span></div>
                <div className="track"><i style={{ width: `${s.total ? (s.present / s.total) * 100 : 0}%` }} /></div>
              </div>
            );
          })}
        </Card>
      </div>

      <Card title={t('staff_team_directory', 'Team directory')} icon={<Icon name="daily" size={16} />}>
        <Tbl
          head={[
            t('staff_col_employee', 'Employee'),
            t('staff_col_department', 'Department'),
            t('staff_col_branch', 'Branch'),
            t('staff_col_checkin', 'Check-in'),
            t('staff_col_today', 'Today'),
          ]}
          defaultPageSize={10}
          empty={t('staff_no_employees', 'No employees found.')}
          rows={rows.map(r => [
            <div className="staff-emp" key={r.e.id}>
              <span className="staff-avatar">{initials(r.e.name)}</span>
              <div className="staff-emp-meta">
                <b>{r.e.name}</b>
                <small>{r.e.code}</small>
              </div>
            </div>,
            r.e.dept,
            r.e.branchId ? (stores?.find(st => st.id === r.e.branchId)?.name ?? '-') : '-',
            r.checkIn,
            <Badge t={r.label} />,
          ])}
        />
      </Card>
    </>
  );
}
