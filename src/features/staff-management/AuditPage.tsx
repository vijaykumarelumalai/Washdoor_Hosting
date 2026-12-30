import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { staffErrorMessage } from '@/features/staff-management/hooks/staffHookUtils';
import { listAllStaffAuditLogs } from '@/features/staff-management/services/employeeService';
import { fetchPayrollStateFromApi, type HydratedPayrollState } from '@/features/staff-management/services/payrollHydrationService';
import type { StaffAuditDto } from '@/features/staff-management/types/employee.types';
import type { AttendanceDb } from './attendance/attendance.types';
import { Card, Fld, Icon, Stat, Tbl } from './attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { mapStaffAuditDtoToEntry, type AuditEntry, type AuditModule } from './auditStore';
import { CLASSIFICATION_META, readExportHistory } from './staffReportExporter';
import StaffSelect from './StaffSelect';
import { matchesSearch } from './tableSearch';
import { useStaffPrefs } from './staffPrefs';
import { loadStaticAdvanceStore } from '../expenses/employeeAdvanceStatic';

const AUDIT_CACHE_TTL_MS = 30_000;
let cachedAuditList: AuditEntry[] | null = null;
let cachedAuditAt = 0;
let inflightAuditPromise: Promise<AuditEntry[]> | null = null;

function mapUniqueAuditRows(rows: StaffAuditDto[]): AuditEntry[] {
  const seen = new Set<string>();
  const mapped: AuditEntry[] = [];
  for (const row of rows) {
    if (!row?.id || seen.has(row.id)) continue;
    seen.add(row.id);
    mapped.push({
      ...mapStaffAuditDtoToEntry(row),
      module: 'Staff & HR',
    });
  }
  return mapped;
}

const BADGE: Record<string, string> = {
  Added: 't-present',
  Updated: 't-leave',
  Salary: 't-pending',
  Document: 't-leave',
  Review: 't-present',
  Deleted: 't-absent',
  Attendance: 't-present',
  Payroll: 't-pending',
  Export: 't-leave',
};

const KNOWN_ACTIONS = ['Added', 'Updated', 'Deleted', 'Salary', 'Document', 'Review', 'Attendance', 'Payroll', 'Export'];
const MODULES: AuditModule[] = ['Staff & HR', 'Attendance', 'Payroll', 'Reports'];

function toLocalDateKey(value: Date): string {
  if (Number.isNaN(value.getTime())) return '';
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AuditPage({ attDb }: { attDb?: AttendanceDb } = {}): ReactNode {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { dateLocale, t } = useStaffPrefs();
  const [staffLogs, setStaffLogs] = useState<AuditEntry[]>(() => cachedAuditList ?? []);
  const [payrollState, setPayrollState] = useState<HydratedPayrollState | null>(null);
  const [loading, setLoading] = useState(() => !cachedAuditList);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');
  const [modFilter, setModFilter] = useState<'' | AuditModule>('');
  const loadSeqRef = useRef(0);

  const loadEvents = useCallback(async (force = false): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      if (!authLoading && !isAuthenticated) {
        cachedAuditList = null;
        cachedAuditAt = 0;
        inflightAuditPromise = null;
        setStaffLogs([]);
        setLoading(false);
      }
      return;
    }

    // Load Payroll activity in parallel (non-blocking)
    void fetchPayrollStateFromApi(undefined, force)
      .then(res => setPayrollState(res))
      .catch(() => undefined);

    if (!force && cachedAuditList && Date.now() - cachedAuditAt < AUDIT_CACHE_TTL_MS) {
      setStaffLogs(cachedAuditList);
      setLoading(false);
      return;
    }
    const seq = ++loadSeqRef.current;
    if (!cachedAuditList || force) setLoading(true);
    setError('');
    try {
      if (!inflightAuditPromise || force) {
        inflightAuditPromise = listAllStaffAuditLogs(
          { sortBy: 'timestamp', sortDescending: true, pageSize: 100 },
          partialRows => {
            if (seq !== loadSeqRef.current) return;
            const mappedPartial = mapUniqueAuditRows(partialRows);
            cachedAuditList = mappedPartial;
            cachedAuditAt = Date.now();
            setStaffLogs(mappedPartial);
            setLoading(false);
          },
          { timeoutMs: 30000 },
        ).then(rows => {
          const mapped = mapUniqueAuditRows(rows);
          cachedAuditList = mapped;
          cachedAuditAt = Date.now();
          return mapped;
        }).finally(() => {
          inflightAuditPromise = null;
        });
      }
      const mapped = await inflightAuditPromise;
      if (seq !== loadSeqRef.current) return;
      setStaffLogs(mapped);
    } catch (caught) {
      if (seq === loadSeqRef.current) setError(staffErrorMessage(caught));
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  // Merge all Staff Management activity sources: Staff/HR + Attendance + Payroll + Reports Exports
  const list = useMemo(() => {
    const merged: AuditEntry[] = [...staffLogs];

    if (attDb?.logs?.length) {
      for (const log of attDb.logs) {
        merged.push({
          id: `att_${log.id}`,
          at: log.at,
          who: log.actor || 'System',
          module: 'Attendance',
          action: 'Attendance',
          target: log.category ? `${log.category}` : 'Attendance & Schedule',
          detail: log.reason ? `${log.text} (${log.reason})` : log.text,
        });
      }
    }

    if (payrollState?.db?.logs?.length) {
      for (const pLog of payrollState.db.logs) {
        merged.push({
          id: `pay_${pLog.id}`,
          at: pLog.at,
          who: pLog.by || 'Payroll Admin',
          module: 'Payroll',
          action: 'Payroll',
          target: 'Payroll & Salary',
          detail: pLog.text,
        });
      }
    }

    const exports = readExportHistory();
    for (const exp of exports) {
      const parsedTime = Date.parse(exp.timestamp);
      merged.push({
        id: `exp_${exp.id}`,
        at: Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : exp.timestamp,
        who: 'Authorized User',
        module: 'Reports',
        action: 'Export',
        target: `${exp.reportTitle} (${exp.format.toUpperCase()})`,
        detail: `${CLASSIFICATION_META[exp.classification].label} · ${exp.recordCount} row(s) · ${exp.filterSummary}`,
      });
    }

    const staticAdvanceLogs = loadStaticAdvanceStore().auditLogs;
    for (const sLog of staticAdvanceLogs) {
      merged.push({
        id: `adv_${sLog.id}`,
        at: sLog.at,
        who: sLog.actor || 'Owner / Admin',
        module: 'Payroll',
        action: sLog.action === 'Synced' || sLog.action === 'Repayment' ? 'Payroll' : 'Salary',
        target: sLog.target,
        detail: [sLog.details, sLog.notes, sLog.attachmentName ? `Attachment: ${sLog.attachmentName}` : '']
          .filter(Boolean)
          .join(' · '),
      });
    }

    // Deduplicate and sort newest-first
    const seen = new Set<string>();
    const unique = merged.filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    unique.sort((a, b) => {
      const ta = Date.parse(a.at);
      const tb = Date.parse(b.at);
      if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
      return String(b.at).localeCompare(String(a.at));
    });
    return unique;
  }, [attDb?.logs, payrollState?.db?.logs, staffLogs]);

  const when = (iso: string): string => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso || '-';
    return dt.toLocaleString(dateLocale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const actions = [...new Set([...KNOWN_ACTIONS, ...list.map(e => e.action)])];
  const shown = list.filter(e =>
    (!modFilter || (e.module ?? 'Staff & HR') === modFilter) &&
    (!act || e.action === act) &&
    matchesSearch(q, [when(e.at), e.module, e.action, e.target, e.detail, e.who, e.employeeCode]),
  );
  const todayKey = toLocalDateKey(new Date());

  const exportHead = ['Time', 'Module', 'Action', 'Target', 'Detail', 'By'];
  const exportRows: (string | number)[][] = shown.map(e => [
    new Date(e.at).toLocaleString(dateLocale), e.module ?? 'Staff & HR', e.action, e.target, e.detail, e.who,
  ]);

  return (
    <>
      {error && !loading && (
        <div className="staff-err" role="alert">
          {error}{' '}
          <button type="button" className="mini" onClick={() => void loadEvents(true)}>
            {t('staff_refresh', 'Refresh')}
          </button>
        </div>
      )}

      <div className="att-stats">
        <Stat label={t('staff_aud_total', 'Total events')} value={list.length} icon={<Icon name="activity" size={18} />} />
        <Stat
          label={t('staff_aud_today', 'Today')}
          value={list.filter(e => toLocalDateKey(new Date(e.at)) === todayKey).length}
          tone="ok"
          icon={<Icon name="daily" size={18} />}
        />
        <Stat
          label={t('staff_aud_salary_bank', 'Salary & payroll')}
          value={list.filter(e => e.action === 'Salary' || e.action === 'Payroll').length}
          tone="warn"
          icon={<Icon name="dollar" size={18} />}
        />
        <Stat
          label={t('staff_aud_attendance_ops', 'Attendance & schedule')}
          value={list.filter(e => e.action === 'Attendance').length}
          icon={<Icon name="check" size={18} />}
        />
      </div>

      <div className="staff-filter-bar staff-audit-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld staff-audit-search-fld">
              <div className="staff-search-wrap">
                <Icon name="search" size={13} />
                <input
                  type="search"
                  value={q}
                  onChange={e => setQ(e.target.value)}
                  placeholder={t('staff_aud_search_placeholder', 'Employee, module or detail...')}
                  aria-label="Search audit events"
                />
              </div>
            </div>
            <div className="att-fld">
              <StaffSelect
                size="sm"
                value={modFilter}
                onChange={v => setModFilter(v as '' | AuditModule)}
                placeholder="All modules"
                options={MODULES}
                aria-label="Filter by module"
              />
            </div>
            <div className="att-fld">
              <StaffSelect
                size="sm"
                value={act}
                onChange={setAct}
                placeholder={t('staff_aud_all_actions', 'All actions')}
                options={actions}
                aria-label="Filter by action"
              />
            </div>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">{t('staff_showing', 'Showing')}<strong>{shown.length}</strong>{t('staff_of', 'of')}<strong>{list.length}</strong></span>
            {(q || act || modFilter) && (
              <button type="button" className="mini cancel" onClick={() => { setQ(''); setAct(''); setModFilter(''); }}>
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
            <button type="button" className="mini" disabled={loading} onClick={() => void loadEvents(true)}>
              <Icon name="reset" size={13} /> {loading ? 'Refreshing...' : t('staff_refresh', 'Refresh')}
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
            'Module',
            t('staff_col_action', 'Action'),
            t('staff_aud_area', 'Employee / area'),
            t('staff_aud_what', 'What changed'),
            t('staff_aud_by', 'By'),
          ]}
          defaultPageSize={10}
          empty={loading && list.length === 0 ? 'Loading audit history...' : t('staff_aud_empty', 'No activity found.')}
          rows={shown.map(e => [
            when(e.at),
            <span className="staff-grid-chip">{e.module ?? 'Staff & HR'}</span>,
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
