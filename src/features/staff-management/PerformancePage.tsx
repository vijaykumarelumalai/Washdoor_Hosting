import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import type { AttendanceDb } from './attendance/attendance.types';
import { branchName, dayStatus, shiftOf, todayStr } from './attendance/attendanceEngine';
import { Badge, Card, Fld, Icon, Stat, Tbl } from './attendance/attendanceUi';
import { useTableColumns } from './attendance/attendanceColumns';
import StaffExportBar from './StaffExportBar';
import { SALARY_UNIT, monthlyEstimate, useStaff } from './staffStore';
import { useOrg } from './orgStore';
import {
  createPerformanceReview,
  listAllPerformanceReviews,
  updatePerformanceReview,
} from '@/features/staff-management/services/employeePerformanceService';
import { staffBranchLabel, toPerformanceRequest } from './staffApiAdapter';
import { staffErrorMessage } from '@/features/staff-management/hooks/staffHookUtils';
import StaffSelect from './StaffSelect';
import StaffDatePicker from './StaffDatePicker';
import { matchesSearch } from './tableSearch';
import { useStaffPrefs } from './staffPrefs';
import type { StaffMember } from './staff.types';

interface Review {
  id?: string;
  staffId: string; period: string; orders: number; onTime: number;
  quality: number; punctuality: number; feedback: number; remarks: string;
}
interface Draft { orders: string; onTime: string; quality: string; punctuality: string; feedback: string; remarks: string }

interface AttSummary {
  pctText: string;
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  leave: number;
}

const PERF_CACHE_TTL_MS = 30_000;
let cachedPerfReviews: Review[] | null = null;
let cachedPerfKey = '';
let cachedPerfAt = 0;
let inflightPerfPromise: Promise<Review[]> | null = null;
let inflightPerfKey = '';

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const score = (r: Review): number => (r.quality + r.punctuality + r.feedback + r.onTime / 20) / 4;
const displayScore = (r: Review): number => Number(score(r).toFixed(1));
const initials = (name: string): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const grade = (n: number): [string, string] => {
  const rounded = Number(n.toFixed(1));
  return rounded >= 4 ? ['Excellent', 't-present'] : rounded >= 3 ? ['Good', 't-leave'] : ['Needs improvement', 't-absent'];
};

export default function PerformancePage({
  attDb,
  onNotify,
}: {
  attDb: AttendanceDb;
  onNotify?: (msg: string) => void;
}): ReactNode {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { staff, loading, error, reload } = useStaff();
  const { stores } = useOrg();
  const { formatMoney, t } = useStaffPrefs();
  const today = todayStr();
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [q, setQ] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [reviews, setReviews] = useState<Review[]>(() => cachedPerfReviews ?? []);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(() => !cachedPerfReviews);
  const [loadError, setLoadError] = useState('');
  const [formFor, setFormFor] = useState('');
  const [d, setD] = useState<Draft | null>(null);
  const [selId, setSelId] = useState('');
  const [fieldErrs, setFieldErrs] = useState<{ orders?: string; onTime?: string }>({});
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!d) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { setD(null); setFormFor(''); setErr(''); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [d]);

  useEffect(() => {
    let cancelled = false;
    async function loadReviews(): Promise<void> {
      if (authLoading || !isAuthenticated || loading) return;
      const ids = staff.map(member => member.id);
      const idsKey = ids.join(',');
      if (cachedPerfReviews && cachedPerfKey === idsKey && Date.now() - cachedPerfAt < PERF_CACHE_TTL_MS) {
        if (!cancelled) {
          setReviews(cachedPerfReviews);
          setLoadingReviews(false);
          setLoadError('');
        }
        return;
      }
      if (!cachedPerfReviews) setLoadingReviews(true);
      try {
        if (!inflightPerfPromise || inflightPerfKey !== idsKey) {
          inflightPerfKey = idsKey;
          inflightPerfPromise = listAllPerformanceReviews(ids)
            .then(list => {
              const mapped: Review[] = list.map(item => ({
                id: item.id,
                staffId: item.employeeId,
                period: item.period,
                orders: item.ordersCompleted ?? 0,
                onTime: item.onTimePercent ?? 0,
                quality: item.qualityRating ?? 0,
                punctuality: item.punctualityRating ?? 0,
                feedback: item.feedbackRating ?? 0,
                remarks: item.remarks ?? '',
              }));
              cachedPerfReviews = mapped;
              cachedPerfKey = idsKey;
              cachedPerfAt = Date.now();
              return mapped;
            })
            .finally(() => {
              if (inflightPerfKey === idsKey) {
                inflightPerfPromise = null;
              }
            });
        }
        const mapped = await inflightPerfPromise;
        if (!cancelled) {
          setReviews(mapped);
          setLoadError('');
        }
      } catch (caught) {
        if (!cancelled) setLoadError(staffErrorMessage(caught));
      } finally {
        if (!cancelled) setLoadingReviews(false);
      }
    }
    void loadReviews();
    return () => { cancelled = true; };
  }, [authLoading, isAuthenticated, loading, staff]);

  const active = staff.filter(s => s.status !== 'Inactive');
  const reviewOf = (id: string): Review | undefined => reviews.find(r => r.staffId === id && r.period === period);
  const done = reviews.filter(r => r.period === period && staff.some(s => s.id === r.staffId));
  const avg = done.length ? done.reduce((sum, r) => sum + score(r), 0) / done.length : 0;
  const top = done.reduce<Review | null>((best, r) => (!best || score(r) > score(best) ? r : best), null);
  const pending = active.filter(s => !reviewOf(s.id)).length;
  const person = staff.find(s => s.id === formFor);
  const topPerson = top ? staff.find(s => s.id === top.staffId) : undefined;

  const depts = [...new Set(staff.map(s => s.dept).filter(Boolean))];
  const filteredStaff = staff.filter(s => {
    if (branchFilter && s.branchId !== branchFilter) return false;
    if (deptFilter && s.dept !== deptFilter) return false;
    if (q) {
      const bName = staffBranchLabel(s.branchId, attDb, stores);
      const r = reviewOf(s.id);
      if (!matchesSearch(q, [s.name, s.code, s.dept, s.role, bName, attendanceSummary(s).pctText, r?.orders, r ? `${r.onTime}%` : '', r ? `${displayScore(r).toFixed(1)} · ${grade(displayScore(r))[0]}` : 'Pending'])) return false;
    }
    return true;
  });

  function findAttEmp(s: StaffMember) {
    return attDb.employees.find(x => x.id === s.id || (s.code && x.code === s.code));
  }

  function resolveBranch(s: StaffMember): string {
    const storeLabel = staffBranchLabel(s.branchId, attDb, stores);
    if (storeLabel && storeLabel !== '-') return storeLabel;
    return s.branchId ? branchName(attDb, s.branchId) : '-';
  }

  function resolveShift(s: StaffMember): string {
    const attEmp = findAttEmp(s);
    const sh = attEmp
      ? shiftOf(attDb, attEmp)
      : (s.shiftId ? attDb.shifts.find(x => x.id === s.shiftId) : undefined);
    return sh ? `${sh.name} (${sh.start}-${sh.end})` : '-';
  }

  function attendanceSummary(s: StaffMember): AttSummary {
    const e = findAttEmp(s);
    if (!e) {
      return { pctText: '-', present: 0, late: 0, halfDay: 0, absent: 0, leave: 0 };
    }
    const isNow = period === today.slice(0, 7);
    const [y, m] = period.split('-').map(Number);
    const last = isNow ? Number(today.slice(8, 10)) : new Date(y, m, 0).getDate();
    let present = 0;
    let late = 0;
    let halfDay = 0;
    let absent = 0;
    let leave = 0;
    for (let day = 1; day <= last; day++) {
      const st = dayStatus(attDb, e, `${period}-${String(day).padStart(2, '0')}`);
      if (st.label === 'Late') {
        present++;
        late++;
      } else if (PRESENT.includes(st.label)) {
        present++;
      } else if (st.label === 'Half-day') {
        halfDay++;
      } else if (st.label === 'Leave') {
        leave++;
      } else if (st.label === 'Absent' && st.rec) {
        absent++;
      }
    }
    const denom = present + halfDay + absent;
    const pctText = denom ? `${Math.round(((present + halfDay * 0.5) / denom) * 100)}%` : '-';
    return { pctText, present, late, halfDay, absent, leave };
  }

  function startReview(s: StaffMember): void {
    const r = reviewOf(s.id);
    setErr('');
    setFieldErrs({});
    setFormFor(s.id);
    setD(r
      ? { orders: String(r.orders), onTime: String(r.onTime), quality: String(r.quality), punctuality: String(r.punctuality), feedback: String(r.feedback), remarks: r.remarks }
      : { orders: '', onTime: '', quality: '3', punctuality: '3', feedback: '3', remarks: '' });
  }

  async function saveReview(): Promise<void> {
    if (!d || !person) return;
    const orders = Number(d.orders);
    const onTime = Number(d.onTime);
    const nextErrs: { orders?: string; onTime?: string } = {};
    if (d.orders.trim() === '' || !Number.isInteger(orders) || orders < 0) {
      nextErrs.orders = 'Enter a whole number of orders (0 or more).';
    }
    if (d.onTime.trim() === '' || !Number.isFinite(onTime) || onTime < 0 || onTime > 100) {
      nextErrs.onTime = 'On-time % must be between 0 and 100.';
    }
    setFieldErrs(nextErrs);
    if (Object.keys(nextErrs).length > 0) {
      setErr('Please fix the highlighted review fields.');
      return;
    }
    const existing = reviewOf(person.id);
    const r: Review = {
      id: existing?.id,
      staffId: person.id, period, orders, onTime,
      quality: Number(d.quality), punctuality: Number(d.punctuality), feedback: Number(d.feedback),
      remarks: d.remarks.trim(),
    };
    try {
      if (r.id) {
        await updatePerformanceReview(person.id, r.id, toPerformanceRequest(r));
      } else {
        await createPerformanceReview(person.id, toPerformanceRequest(r));
      }
      const list = await listAllPerformanceReviews(staff.map(member => member.id));
      setReviews(list.map(item => ({
        id: item.id,
        staffId: item.employeeId,
        period: item.period,
        orders: item.ordersCompleted ?? 0,
        onTime: item.onTimePercent ?? 0,
        quality: item.qualityRating ?? 0,
        punctuality: item.punctualityRating ?? 0,
        feedback: item.feedbackRating ?? 0,
        remarks: item.remarks ?? '',
      })));
      onNotify?.(`${person.name} review saved.`);
      setErr(''); setD(null); setFormFor('');
    } catch (caught) {
      const message = staffErrorMessage(caught);
      setErr(message);
      onNotify?.(message);
    }
  }

  const rating = (key: 'quality' | 'punctuality' | 'feedback', label: string): ReactNode =>
    d && (
      <Fld label={label}>
        <StaffSelect
          value={d[key]}
          onChange={v => setD({ ...d, [key]: v })}
          options={['1', '2', '3', '4', '5']}
          aria-label={label}
        />
      </Fld>
    );

  const exportHead = [
    'Code', 'Employee', 'Branch', 'Department', 'Shift', 'Salary', 'Est. Monthly',
    'Attendance', 'Orders', 'On-time %', 'Quality', 'Punctuality', 'Feedback', 'Rating', 'Grade', 'Remarks',
  ];
  const exportRows: (string | number)[][] = filteredStaff.map(s => {
    const r = reviewOf(s.id);
    const val = r ? displayScore(r) : null;
    const [gLabel] = val !== null ? grade(val) : ['Pending'];
    const att = attendanceSummary(s);
    return [
      s.code,
      s.name,
      resolveBranch(s),
      s.dept || '-',
      resolveShift(s),
      `${formatMoney(s.baseSalary, { pdfSafe: true })} / ${SALARY_UNIT[s.salaryType]}`,
      formatMoney(monthlyEstimate(s), { pdfSafe: true }),
      att.pctText,
      r ? r.orders : '-',
      r ? `${r.onTime}%` : '-',
      r ? r.quality : '-',
      r ? r.punctuality : '-',
      r ? r.feedback : '-',
      val !== null ? val.toFixed(1) : 'Pending',
      gLabel,
      r ? r.remarks || '-' : '-',
    ];
  });

  const perfHead = [
    t('staff_col_employee', 'Employee'),
    t('staff_col_branch', 'Branch & Dept'),
    t('staff_nav_shifts', 'Shift'),
    t('staff_attendance', 'Attendance'),
    t('staff_col_salary', 'Salary'),
    'Orders / On-time',
    'Rating',
    t('staff_col_action', 'Action'),
  ];
  const perfCols = useTableColumns('staff-performance', perfHead, {
    required: [t('staff_col_employee', 'Employee')],
    adaptivePopover: true,
  });

  const expandedId = selId;

  const isInitialLoading = (loading && staff.length === 0) || (loadingReviews && reviews.length === 0);

  return (
    <>
      {(error || loadError) && !loading && (
        <div className="staff-err" role="alert">
          <span>{error || loadError}</span>
          <button type="button" className="mini" onClick={() => { void reload(); }}>
            {t('staff_refresh', 'Refresh')}
          </button>
        </div>
      )}
      <div className="att-stats">
        <Stat label={t('staff_perf_reviews_month', 'Reviews this month')} value={isInitialLoading ? '...' : `${done.length} ${t('staff_of', 'of')} ${active.length}`} icon={<Icon name="regularize" size={18} />} />
        <Stat label={t('staff_perf_avg_rating', 'Average rating')} value={isInitialLoading ? '...' : done.length ? avg.toFixed(1) + ' / 5' : '-'} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_perf_top', 'Top performer')} value={isInitialLoading ? '...' : topPerson && top ? `${topPerson.name} (${score(top).toFixed(1)})` : '-'} icon={<Icon name="daily" size={18} />} />
        <Stat label={t('staff_perf_pending', 'Pending reviews')} value={isInitialLoading ? '...' : pending} tone={pending ? 'bad' : 'ok'} icon={<Icon name="overtime" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>{t('staff_search', 'Search')}</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('staff_ph_search_id', 'Name, ID, branch or department...')} aria-label="Search employee" />
              </div>
            </div>
            <Fld label={t('staff_month', 'Month')}>
              <StaffDatePicker
                mode="month"
                size="sm"
                value={period}
                aria-label="Filter by month"
                onChange={mVal => { if (mVal) { setPeriod(mVal); setFormFor(''); setD(null); } }}
              />
            </Fld>
            <Fld label={t('staff_branch', 'Branch')}>
              <StaffSelect
                value={branchFilter}
                onChange={setBranchFilter}
                options={[{ value: '', label: t('staff_all', 'All') }, ...stores.map(st => ({ value: st.id, label: st.name }))]}
                aria-label="Filter by branch"
              />
            </Fld>
            <Fld label={t('staff_department', 'Department')}>
              <StaffSelect
                value={deptFilter}
                onChange={setDeptFilter}
                options={[{ value: '', label: t('staff_all', 'All') }, ...depts.map(dp => ({ value: dp, label: dp }))]}
                aria-label="Filter by department"
              />
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">{t('staff_showing', 'Showing')}<strong>{filteredStaff.length}</strong>{t('staff_of', 'of')}<strong>{staff.length}</strong></span>
            {(q || branchFilter || deptFilter) && (
              <button type="button" className="mini cancel" onClick={() => { setQ(''); setBranchFilter(''); setDeptFilter(''); }}>
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
          </div>
        </div>
        <div className="staff-filter-foot">
          <span>{t('staff_perf_note', 'Rating = average of quality, punctuality, feedback and on-time % (out of 5). Click any employee to inspect full performance, attendance, shift and salary details.')}</span>
        </div>
      </div>

      <Card
        title={`${t('staff_perf_title', 'Performance & Related Details')} (${period})`}
        icon={<Icon name="overtime" size={16} />}
        right={
          <div className="att-inline">
            {perfCols.control}
            <StaffExportBar
              filenameBase={`staff-performance-${period}`}
              title={`Washdoor Staff Performance & Details (${period})`}
              head={exportHead}
              rows={exportRows}
            />
          </div>
        }
      >
        <Tbl
          resizable
          resizeKey="washdoor_staff_performance_col_widths"
          head={perfHead}
          visibleIndices={perfCols.visibleIndices}
          defaultPageSize={10}
          empty={isInitialLoading ? 'Loading employees...' : t('staff_no_employees', 'No employees match the filter.')}
          rowClasses={filteredStaff.map(s => (expandedId === s.id ? 'staff-org-row-open' : ''))}
          renderExpandedRow={idx => {
            const s = filteredStaff[idx];
            if (!s || expandedId !== s.id) return null;
            const r = reviewOf(s.id);
            const val = r ? displayScore(r) : null;
            const [gLabel, gCls] = val !== null ? grade(val) : ['Pending Review', 't-pending'];
            const att = attendanceSummary(s);
            const hasBankOrUpi = Boolean((s.bankName && s.accountNo && s.ifsc) || s.upiId);
            const docCount = s.documents?.length ?? 0;
            return (
              <div className="staff-org-detail-card">
                <div className="staff-org-detail-head">
                  <div className="staff-org-detail-title">
                    <span className="staff-avatar">{initials(s.name)}</span>
                    <div>
                      <b>{s.name}</b>
                      <span className="staff-org-detail-code">{s.code} · {s.role || s.dept || '-'}</span>
                    </div>
                  </div>
                  <div className="att-inline">
                    <Badge t={s.status} />
                    <span className={`att-badge ${gCls}`}>{val !== null ? `${val.toFixed(1)} · ${gLabel}` : gLabel}</span>
                    <button type="button" className="mini" onClick={() => startReview(s)}>
                      <Icon name="edit" size={12} /> {r ? t('staff_edit', 'Edit Review') : t('staff_perf_review_btn', 'Review')}
                    </button>
                    <button type="button" className="mini" onClick={() => setSelId('')} aria-label={`Hide details for ${s.name}`}>
                      <Icon name="close" size={12} /> {t('staff_hide', 'Hide')}
                    </button>
                  </div>
                </div>
                <div className="staff-org-detail-grid">
                  <div className="staff-org-detail-item">
                    <span>Branch & Department</span>
                    <strong>{resolveBranch(s)} · {s.dept || '-'}</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Assigned Shift</span>
                    <strong>{resolveShift(s)}</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Monthly Attendance ({period})</span>
                    <strong>{att.pctText} ({att.present}P · {att.late}L · {att.halfDay}H · {att.absent}A · {att.leave}Lv)</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Salary & Pay Mode</span>
                    <strong>{formatMoney(s.baseSalary)} / {SALARY_UNIT[s.salaryType]} ({s.payMode || 'Bank Transfer'})</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Est. Monthly & Allowance</span>
                    <strong>{formatMoney(monthlyEstimate(s))} (+{formatMoney(s.allowance ?? 0)})</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Statutory & Compliance</span>
                    <strong>PF: {s.pfApplicable === 'Yes' ? 'Yes' : 'No'} · ESI: {s.esiApplicable === 'Yes' ? 'Yes' : 'No'} · {hasBankOrUpi ? 'Bank/UPI Ready' : 'Bank Pending'} · {docCount} doc(s)</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Quality / Punctuality / Feedback</span>
                    <strong>{r ? `${r.quality}/5 · ${r.punctuality}/5 · ${r.feedback}/5` : 'Not reviewed yet'}</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Orders Handled & On-Time %</span>
                    <strong>{r ? `${r.orders} orders · ${r.onTime}% on-time` : '-'}</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Contact & Joining</span>
                    <strong>{s.phone || '-'} · Joined {s.joinDate || '-'}</strong>
                  </div>
                  <div className="staff-org-detail-item staff-perf-remarks-wide">
                    <span>Performance Remarks</span>
                    <strong>{r ? (r.remarks || 'No remarks added') : 'Review pending for this month — click Review to score performance.'}</strong>
                  </div>
                </div>
              </div>
            );
          }}
          rows={filteredStaff.map(s => {
            const r = reviewOf(s.id);
            const val = r ? displayScore(r) : null;
            const [gLabel, gCls] = val !== null ? grade(val) : ['', ''];
            const att = attendanceSummary(s);
            return [
              <div className="staff-emp" key={s.id}>
                <span className="staff-avatar">{initials(s.name)}</span>
                <div className="staff-emp-meta">
                  <b>{s.name}</b>
                  <small>{s.code} · {s.status}</small>
                </div>
              </div>,
              <div className="staff-emp-meta" key={`${s.id}-org`}>
                <b>{resolveBranch(s)}</b>
                <small>{s.dept || '-'}{s.role ? ` · ${s.role}` : ''}</small>
              </div>,
              resolveShift(s),
              <div className="staff-emp-meta" key={`${s.id}-att`}>
                <b>{att.pctText}</b>
                <small>{att.present}P / {att.late}L / {att.absent}A</small>
              </div>,
              <div className="staff-emp-meta" key={`${s.id}-sal`}>
                <b>{formatMoney(s.baseSalary)}</b>
                <small>{SALARY_UNIT[s.salaryType]}</small>
              </div>,
              r ? `${r.orders} · ${r.onTime}%` : '-',
              val !== null ? <span className={`att-badge ${gCls}`}>{val.toFixed(1)} · {gLabel}</span> : <span className="att-badge">Pending</span>,
              <div className="att-inline">
                <button type="button" className="mini" onClick={() => startReview(s)}>
                  <Icon name="edit" size={13} /> {r ? t('staff_edit', 'Edit') : t('staff_perf_review_btn', 'Review')}
                </button>
                <button
                  type="button"
                  className={`mini${expandedId === s.id ? ' on' : ''}`}
                  onClick={() => setSelId(expandedId === s.id ? '' : s.id)}
                >
                  <Icon name="eye" size={13} /> {t('staff_details', 'Details')}
                </button>
              </div>,
            ];
          })}
        />
      </Card>

      {d && person && (
        <div
          className="att-modal-overlay"
          onClick={() => { setD(null); setFormFor(''); setErr(''); }}
          role="dialog"
          aria-modal="true"
          aria-label={`Review for ${person.name}`}
        >
          <div className="att-modal" onClick={e => e.stopPropagation()} style={{ width: 'min(620px, 100%)' }}>
            <div className="att-modal-head">
              <h3>Review: {person.name} ({period})</h3>
              <button type="button" className="att-modal-close" onClick={() => { setD(null); setFormFor(''); setErr(''); }} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="att-form">
                <div className="staff-field-wrap">
                  <Fld label="Orders handled">
                    <input className={fieldErrs.orders ? 'is-invalid' : ''} type="number" min={0} step={1} value={d.orders} onChange={e => { setD({ ...d, orders: e.target.value }); setFieldErrs(p => ({ ...p, orders: undefined })); }} />
                  </Fld>
                  {fieldErrs.orders && <span className="staff-fld-err" role="alert">{fieldErrs.orders}</span>}
                </div>
                <div className="staff-field-wrap">
                  <Fld label="On-time %">
                    <input className={fieldErrs.onTime ? 'is-invalid' : ''} type="number" min={0} max={100} value={d.onTime} onChange={e => { setD({ ...d, onTime: e.target.value }); setFieldErrs(p => ({ ...p, onTime: undefined })); }} />
                  </Fld>
                  {fieldErrs.onTime && <span className="staff-fld-err" role="alert">{fieldErrs.onTime}</span>}
                </div>
                {rating('quality', 'Quality (1-5)')}
                {rating('punctuality', 'Punctuality (1-5)')}
                {rating('feedback', 'Customer feedback (1-5)')}
                <Fld label="Remarks">
                  <input value={d.remarks} onChange={e => setD({ ...d, remarks: e.target.value })} placeholder="Notes or feedback..." />
                </Fld>
              </div>
              {err && <div className="staff-err" role="alert">{err}</div>}
            </div>
            <div className="att-modal-foot">
              <button type="button" className="cancel" onClick={() => { setD(null); setFormFor(''); setErr(''); }}>{t('staff_cancel', 'Cancel')}</button>
              <button type="button" className="primary" onClick={() => { void saveReview(); }}>{t('staff_perf_save_btn', 'Save review')}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
