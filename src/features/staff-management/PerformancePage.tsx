import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import { Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import StaffExportBar from './StaffExportBar';
import { useStaff } from './staffStore';
import {
  createPerformanceReview,
  listAllPerformanceReviews,
  updatePerformanceReview,
} from '@/services/employeePerformanceService';
import { toPerformanceRequest } from './staffApiAdapter';
import { staffErrorMessage } from '@/hooks/staff/staffHookUtils';
import StaffSelect from './StaffSelect';
import { useStaffPrefs } from './staffPrefs';
import type { StaffMember } from './staff.types';

interface Review {
  id?: string;
  staffId: string; period: string; orders: number; onTime: number;
  quality: number; punctuality: number; feedback: number; remarks: string;
}
interface Draft { orders: string; onTime: string; quality: string; punctuality: string; feedback: string; remarks: string }

const PRESENT = ['Present', 'Late', 'Worked on Holiday'];

const score = (r: Review): number => (r.quality + r.punctuality + r.feedback + r.onTime / 20) / 4;
const displayScore = (r: Review): number => Number(score(r).toFixed(1));
const initials = (name: string): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const grade = (n: number): [string, string] => {
  const rounded = Number(n.toFixed(1));
  return rounded >= 4 ? ['Excellent', 't-present'] : rounded >= 3 ? ['Good', 't-leave'] : ['Needs improvement', 't-absent'];
};

export default function PerformancePage({ onNotify }: { onNotify?: (msg: string) => void }): ReactNode {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { db } = useAttendanceDb();
  const { staff, loading, error } = useStaff();
  const { t } = useStaffPrefs();
  const today = todayStr();
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [q, setQ] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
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
      try {
        const list = await listAllPerformanceReviews(staff.map(member => member.id));
        if (!cancelled) {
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
          setLoadError('');
        }
      } catch (caught) {
        if (!cancelled) setLoadError(staffErrorMessage(caught));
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
  const filteredStaff = staff.filter(s => !q || (s.name + s.code + s.dept).toLowerCase().includes(q.toLowerCase()));

  function attendancePct(s: StaffMember): string {
    const e = db.employees.find(x => x.id === s.id);
    if (!e) return '-';
    const isNow = period === today.slice(0, 7);
    const [y, m] = period.split('-').map(Number);
    const last = isNow ? Number(today.slice(8, 10)) : new Date(y, m, 0).getDate();
    let present = 0;
    let absent = 0;
    for (let day = 1; day <= last; day++) {
      const label = dayStatus(db, e, `${period}-${String(day).padStart(2, '0')}`).label;
      if (PRESENT.includes(label)) present++;
      else if (label === 'Absent') absent++;
    }
    return present + absent ? Math.round((present / (present + absent)) * 100) + '%' : '-';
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
    const r: Review = {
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
      setErr(''); setD(null); setFormFor(''); setSelId(person.id);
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

  const exportHead = ['Code', 'Employee', 'Department', 'Attendance', 'Orders', 'On-time %', 'Quality', 'Punctuality', 'Feedback', 'Rating', 'Grade', 'Remarks'];
  const exportRows: (string | number)[][] = filteredStaff.map(s => {
    const r = reviewOf(s.id);
    const val = r ? displayScore(r) : null;
    const [gLabel] = val !== null ? grade(val) : ['Pending'];
    return [
      s.code,
      s.name,
      s.dept || '-',
      attendancePct(s),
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

  return (
    <>
      {loading && !loadError && <div className="att-note" role="status">Loading performance reviews from the Staff API...</div>}
      {(error || loadError) && <div className="staff-err" role="alert">{error || loadError}</div>}
      <div className="att-stats">
        <Stat label={t('staff_perf_reviews_month', 'Reviews this month')} value={`${done.length} ${t('staff_of', 'of')} ${active.length}`} icon={<Icon name="regularize" size={18} />} />
        <Stat label={t('staff_perf_avg_rating', 'Average rating')} value={done.length ? avg.toFixed(1) + ' / 5' : '-'} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_perf_top', 'Top performer')} value={topPerson && top ? `${topPerson.name} (${score(top).toFixed(1)})` : '-'} icon={<Icon name="daily" size={18} />} />
        <Stat label={t('staff_perf_pending', 'Pending reviews')} value={pending} tone={pending ? 'bad' : 'ok'} icon={<Icon name="overtime" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>{t('staff_search', 'Search')}</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('staff_ph_search_id', 'Name, ID or department...')} aria-label="Search employee" />
              </div>
            </div>
            <Fld label={t('staff_month', 'Month')}>
              <input type="month" value={period} onChange={e => { if (e.target.value) { setPeriod(e.target.value); setFormFor(''); setD(null); setSelId(''); } }} />
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">{t('staff_showing', 'Showing')}<strong>{filteredStaff.length}</strong>{t('staff_of', 'of')}<strong>{staff.length}</strong></span>
            {q && (
              <button type="button" className="mini cancel" onClick={() => setQ('')}>
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
          </div>
        </div>
        <div className="staff-filter-foot">
          <span>{t('staff_perf_note', 'Rating = average of quality, punctuality, feedback and on-time % (out of 5).')}</span>
        </div>
      </div>

      <Card
        title={`${t('staff_perf_title', 'Performance Reviews')} (${period})`}
        icon={<Icon name="overtime" size={16} />}
        right={
          <StaffExportBar
            filenameBase={`staff-performance-${period}`}
            title={`Washdoor Staff Performance (${period})`}
            head={exportHead}
            rows={exportRows}
          />
        }
      >
        <Tbl
          head={[
            t('staff_col_employee', 'Employee'),
            t('staff_col_department', 'Department'),
            t('staff_attendance', 'Attendance'),
            'Orders',
            'On-time',
            'Rating',
            t('staff_col_action', 'Action'),
          ]}
          defaultPageSize={10}
          empty={t('staff_no_employees', 'No employees match the filter.')}
          rowClasses={filteredStaff.map(s => (selId === s.id ? 'staff-org-row-open' : ''))}
          renderExpandedRow={idx => {
            const s = filteredStaff[idx];
            if (!s || selId !== s.id) return null;
            const r = reviewOf(s.id);
            if (!r) return null;
            const val = displayScore(r);
            const [gLabel, gCls] = grade(val);
            return (
              <div className="staff-org-detail-card">
                <div className="staff-org-detail-head">
                  <div className="staff-org-detail-title">
                    <span className="staff-avatar">{initials(s.name)}</span>
                    <div>
                      <b>{s.name}</b>
                      <span className="staff-org-detail-code">{s.code}</span>
                    </div>
                  </div>
                  <div className="att-inline">
                    <span className={`att-badge ${gCls}`}>{val.toFixed(1)} · {gLabel}</span>
                    <button type="button" className="mini" onClick={() => setSelId('')} aria-label={`Hide remarks for ${s.name}`}>
                      <Icon name="close" size={12} /> {t('staff_hide', 'Hide')}
                    </button>
                  </div>
                </div>
                <div className="staff-org-detail-grid">
                  <div className="staff-org-detail-item">
                    <span>Quality</span>
                    <strong>{r.quality} / 5</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Punctuality</span>
                    <strong>{r.punctuality} / 5</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Customer Feedback</span>
                    <strong>{r.feedback} / 5</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>Orders Handled</span>
                    <strong>{r.orders}</strong>
                  </div>
                  <div className="staff-org-detail-item">
                    <span>On-Time Rate</span>
                    <strong>{r.onTime}%</strong>
                  </div>
                  <div className="staff-org-detail-item staff-perf-remarks-wide">
                    <span>Remarks</span>
                    <strong>{r.remarks || 'No remarks added'}</strong>
                  </div>
                </div>
              </div>
            );
          }}
          rows={filteredStaff.map(s => {
            const r = reviewOf(s.id);
            const val = r ? displayScore(r) : null;
            const [gLabel, gCls] = val !== null ? grade(val) : ['', ''];
            return [
              <div className="staff-emp" key={s.id}>
                <span className="staff-avatar">{initials(s.name)}</span>
                <div className="staff-emp-meta">
                  <b>{s.name}</b>
                  <small>{s.code}</small>
                </div>
              </div>,
              s.dept || '-',
              attendancePct(s),
              r ? r.orders : '-',
              r ? `${r.onTime}%` : '-',
              val !== null ? <span className={`att-badge ${gCls}`}>{val.toFixed(1)} · {gLabel}</span> : <span className="att-badge">Pending</span>,
              <div className="att-inline">
                <button type="button" className="mini" onClick={() => startReview(s)}>
                  <Icon name="edit" size={13} /> {r ? t('staff_edit', 'Edit') : t('staff_perf_review_btn', 'Review')}
                </button>
                {r && (
                  <button type="button" className={`mini${selId === s.id ? ' on' : ''}`} onClick={() => setSelId(selId === s.id ? '' : s.id)}>
                    <Icon name="eye" size={13} /> {t('staff_perf_remarks_btn', 'Remarks')}
                  </button>
                )}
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
