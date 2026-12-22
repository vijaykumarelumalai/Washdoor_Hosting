import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { staffErrorMessage } from '@/hooks/staff/staffHookUtils';
import { listAllStaffAuditLogs } from '@/services/employeeService';
import type { StaffAuditDto } from '@/types/employee.types';
import { Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { mapStaffAuditDtoToEntry, type AuditEntry } from './auditStore';
import StaffSelect from './StaffSelect';
import { useStaffPrefs } from './staffPrefs';

let cachedAuditList: AuditEntry[] | null = null;

function mapUniqueAuditRows(rows: StaffAuditDto[]): AuditEntry[] {
  const seen = new Set<string>();
  const mapped: AuditEntry[] = [];
  for (const row of rows) {
    if (!row?.id || seen.has(row.id)) continue;
    seen.add(row.id);
    mapped.push(mapStaffAuditDtoToEntry(row));
  }
  return mapped;
}

const BADGE: Record<string, string> = {
  Added: 't-present', Updated: 't-leave', Salary: 't-pending', Document: 't-leave', Review: 't-present', Deleted: 't-absent',
};

const KNOWN_ACTIONS = ['Added', 'Updated', 'Deleted', 'Salary', 'Document', 'Review'];

function toLocalDateKey(value: Date): string {
  if (Number.isNaN(value.getTime())) return '';
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AuditPage(): ReactNode {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { dateLocale, t } = useStaffPrefs();
  const [list, setList] = useState<AuditEntry[]>(() => cachedAuditList ?? []);
  const [loading, setLoading] = useState(() => !cachedAuditList);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');
  const loadSeqRef = useRef(0);

  const loadEvents = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      if (!authLoading && !isAuthenticated) {
        cachedAuditList = null;
        setList([]);
        setLoading(false);
      }
      return;
    }
    const seq = ++loadSeqRef.current;
    if (!cachedAuditList) setLoading(true);
    setError('');
    try {
      const rows = await listAllStaffAuditLogs(
        { sortBy: 'timestamp', sortDescending: true, pageSize: 20 },
        partialRows => {
          if (seq !== loadSeqRef.current) return;
          const mappedPartial = mapUniqueAuditRows(partialRows);
          cachedAuditList = mappedPartial;
          setList(mappedPartial);
          setLoading(false);
        },
        { timeoutMs: 15000 },
      );
      if (seq !== loadSeqRef.current) return;
      const mapped = mapUniqueAuditRows(rows);
      cachedAuditList = mapped;
      setList(mapped);
    } catch (caught) {
      if (seq === loadSeqRef.current) setError(staffErrorMessage(caught));
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const when = (iso: string): string => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso || '-';
    return dt.toLocaleString(dateLocale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const actions = [...new Set([...KNOWN_ACTIONS, ...list.map(e => e.action)])];
  const needle = q.trim().toLowerCase();
  const shown = list.filter(e =>
    (!act || e.action === act) &&
    (!needle || [e.target, e.detail, e.who, e.action, e.employeeCode ?? ''].join(' ').toLowerCase().includes(needle)),
  );
  const todayKey = toLocalDateKey(new Date());

  const exportHead = ['Time', 'Action', 'Target', 'Detail', 'By'];
  const exportRows: (string | number)[][] = shown.map(e => [
    new Date(e.at).toLocaleString(dateLocale), e.action, e.target, e.detail, e.who,
  ]);

  return (
    <>
      {error && !loading && (
        <div className="staff-err" role="alert">
          {error}{' '}
          <button type="button" className="mini" onClick={() => void loadEvents()}>
            {t('staff_refresh', 'Refresh')}
          </button>
        </div>
      )}

      <div className="att-stats">
        <Stat label={t('staff_aud_total', 'Total events')} value={list.length} icon={<Icon name="activity" size={18} />} />
        <Stat label={t('staff_aud_today', 'Today')} value={list.filter(e => toLocalDateKey(new Date(e.at)) === todayKey).length} tone="info" icon={<Icon name="shifts" size={18} />} />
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
            <button type="button" className="mini" disabled={loading} onClick={() => void loadEvents()}>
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
          resizable
          resizeKey="washdoor_staff_audit_col_widths"
          head={[
            t('staff_aud_when', 'When'),
            t('staff_col_action', 'Action'),
            t('staff_aud_area', 'Employee / area'),
            t('staff_aud_what', 'What changed'),
            t('staff_aud_by', 'By'),
          ]}
          defaultPageSize={10}
          empty={loading ? 'Loading audit history...' : t('staff_aud_empty', 'No activity found.')}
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
