import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { loadAudit } from './auditStore';
import StaffSelect from './StaffSelect';
import { useStaffPrefs } from './staffPrefs';
import type { AuditEntry } from './auditStore';

const BADGE: Record<string, string> = {
  Added: 't-present', Updated: 't-leave', Salary: 't-pending', Document: 't-leave', Review: 't-present', Deleted: 't-absent',
};

export default function AuditPage(): ReactNode {
  const { dateLocale, t } = useStaffPrefs();
  const [list, setList] = useState<AuditEntry[]>(loadAudit);
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');
  const when = (iso: string): string => new Date(iso).toLocaleString(dateLocale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  const actions = [...new Set(list.map(e => e.action))];
  const shown = list.filter(e => (!act || e.action === act) && (!q || (e.target + ' ' + e.detail).toLowerCase().includes(q.toLowerCase())));
  const todayKey = new Date().toISOString().slice(0, 10);

  const exportHead = ['Time', 'Action', 'Target', 'Detail', 'By'];
  const exportRows: (string | number)[][] = shown.map(e => [
    new Date(e.at).toLocaleString(dateLocale), e.action, e.target, e.detail, e.who,
  ]);

  return (
    <>
      <div className="att-stats">
        <Stat label={t('staff_aud_total', 'Total events')} value={list.length} icon={<Icon name="activity" size={18} />} />
        <Stat label={t('staff_aud_today', 'Today')} value={list.filter(e => e.at.slice(0, 10) === todayKey).length} tone="info" icon={<Icon name="shifts" size={18} />} />
        <Stat label={t('staff_aud_salary_chg', 'Salary & bank changes')} value={list.filter(e => e.action === 'Salary').length} tone="warn" icon={<Icon name="payroll" size={18} />} />
        <Stat label={t('staff_aud_profile_edits', 'Profile edits')} value={list.filter(e => e.action === 'Updated').length} tone="ok" icon={<Icon name="edit" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>{t('staff_search', 'Search')}</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Employee or detail..." aria-label="Search audit" />
              </div>
            </div>
            <Fld label={t('staff_action', 'Action')}>
              <StaffSelect
                value={act}
                onChange={setAct}
                placeholder={t('staff_aud_all_actions', 'All actions')}
                options={actions}
                aria-label="Filter by action"
              />
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">{t('staff_showing', 'Showing')}<strong>{shown.length}</strong>{t('staff_of', 'of')}<strong>{list.length}</strong></span>
            {(q || act) && (
              <button type="button" className="mini cancel" onClick={() => { setQ(''); setAct(''); }}>
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
            <button type="button" className="mini" onClick={() => setList(loadAudit())}>
              <Icon name="reset" size={13} /> {t('staff_refresh', 'Refresh')}
            </button>
          </div>
        </div>
      </div>

      <Card
        title={t('staff_aud_log', 'Staff Audit Log')}
        icon={<Icon name="activity" size={16} />}
        right={<StaffExportBar filenameBase="staff-audit-log" title="Washdoor Staff Audit Log" head={exportHead} rows={exportRows} />}
      >
        <Tbl
          head={[
            t('staff_aud_when', 'When'),
            t('staff_col_action', 'Action'),
            t('staff_aud_area', 'Employee / area'),
            t('staff_aud_what', 'What changed'),
            t('staff_aud_by', 'By'),
          ]}
          defaultPageSize={10}
          empty={t('staff_aud_empty', 'No activity found.')}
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
