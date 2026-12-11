import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { dayStatus, todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import { useStaff } from './staffStore';
import { logAudit } from './auditStore';
import Pager, { usePaged } from './Pager';
import type { StaffMember } from './staff.types';

interface Review {
  staffId: string; period: string; orders: number; onTime: number;
  quality: number; punctuality: number; feedback: number; remarks: string;
}
interface Draft { orders: string; onTime: string; quality: string; punctuality: string; feedback: string; remarks: string }

const KEY = 'washdoor_perf_v1';
const PRESENT = ['Present', 'Late', 'Worked on Holiday'];
const box: CSSProperties = { border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card, #fff)' };

const score = (r: Review): number => (r.quality + r.punctuality + r.feedback + r.onTime / 20) / 4;
const initials = (name: string): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const grade = (n: number): [string, string] =>
  n >= 4 ? ['Excellent', 'var(--ok)'] : n >= 3 ? ['Good', 'inherit'] : ['Needs improvement', 'var(--bad)'];

// First time only: sample review for every employee, so no row is empty
function seed(staff: StaffMember[]): Review[] {
  const period = new Date().toISOString().slice(0, 7);
  const notes = ['Consistent and reliable', 'Good quality work', 'Needs faster turnaround', 'Customers praise service', 'Handles peak hours well', 'Improving steadily'];
  const list: Review[] = staff.map((s, i) => ({
    staffId: s.id,
    period,
    orders: 90 + ((i * 17) % 80),
    onTime: 72 + ((i * 7) % 27),
    quality: 3 + (i % 3),
    punctuality: 3 + ((i + 1) % 3),
    feedback: 3 + ((i + 2) % 3),
    remarks: notes[i % notes.length],
  }));
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
  return list;
}

function load(staff: StaffMember[]): Review[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Review[];
  } catch {
    /* ignore */
  }
  return seed(staff);
}

export default function PerformancePage(): ReactNode {
  const { db } = useAttendanceDb();
  const { staff } = useStaff();
  const pg = usePaged(6);
  const today = todayStr();
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [reviews, setReviews] = useState<Review[]>(() => load(staff));
  const [formFor, setFormFor] = useState('');
  const [d, setD] = useState<Draft | null>(null);
  const [selId, setSelId] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const active = staff.filter(s => s.status !== 'Inactive');
  const reviewOf = (id: string): Review | undefined => reviews.find(r => r.staffId === id && r.period === period);
  const done = reviews.filter(r => r.period === period && staff.some(s => s.id === r.staffId));
  const avg = done.length ? done.reduce((sum, r) => sum + score(r), 0) / done.length : 0;
  const top = done.reduce<Review | null>((best, r) => (!best || score(r) > score(best) ? r : best), null);
  const pending = active.filter(s => !reviewOf(s.id)).length;
  const person = staff.find(s => s.id === formFor);
  const selReview = selId ? reviewOf(selId) : undefined;

  // Attendance % for the chosen month, read from the Attendance module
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
    setMsg(''); setErr('');
    setFormFor(s.id);
    setD(r
      ? { orders: String(r.orders), onTime: String(r.onTime), quality: String(r.quality), punctuality: String(r.punctuality), feedback: String(r.feedback), remarks: r.remarks }
      : { orders: '', onTime: '', quality: '3', punctuality: '3', feedback: '3', remarks: '' });
  }

  function saveReview(): void {
    if (!d || !person) return;
    const orders = Number(d.orders);
    const onTime = Number(d.onTime);
    if (d.orders.trim() === '' || !Number.isFinite(orders) || orders < 0) { setErr('Enter orders handled (0 or more).'); return; }
    if (d.onTime.trim() === '' || !Number.isFinite(onTime) || onTime < 0 || onTime > 100) { setErr('On-time % must be between 0 and 100.'); return; }
    const r: Review = {
      staffId: person.id, period, orders, onTime,
      quality: Number(d.quality), punctuality: Number(d.punctuality), feedback: Number(d.feedback),
      remarks: d.remarks.trim(),
    };
    const next = [...reviews.filter(x => !(x.staffId === r.staffId && x.period === period)), r];
    setReviews(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
    logAudit('Review', person.name + ' (' + person.code + ')', 'Review for ' + period + ': rating ' + score(r).toFixed(1) + ', orders ' + orders + ', on-time ' + onTime + '%');
    setMsg(`${person.name} review saved.`);
    setErr(''); setD(null); setFormFor(''); setSelId(person.id);
  }

  const stat = (label: string, value: string | number, color?: string): ReactNode => (
    <div style={{ ...box, padding: '8px 12px' }}>
      <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  );
  const fld = (label: string, node: ReactNode): ReactNode => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11.5, color: 'var(--mut)' }}>{label}{node}</label>
  );
  const rating = (key: 'quality' | 'punctuality' | 'feedback', label: string): ReactNode =>
    d && fld(label,
      <select value={d[key]} onChange={e => setD({ ...d, [key]: e.target.value })}>
        {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
      </select>);

  const topPerson = top ? staff.find(s => s.id === top.staffId) : undefined;

  return (
    <div style={{ height: 'calc(100vh - 180px)', minHeight: 440, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {stat('Reviews this month', `${done.length} of ${active.length}`)}
        {stat('Average rating', done.length ? avg.toFixed(1) + ' / 5' : '-', 'var(--ok)')}
        {stat('Top performer', topPerson && top ? `${topPerson.name} (${score(top).toFixed(1)})` : '-')}
        {stat('Pending reviews', pending, pending ? 'var(--bad)' : undefined)}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
          Month
          <input type="month" value={period} onChange={e => { if (e.target.value) { setPeriod(e.target.value); setFormFor(''); setD(null); setSelId(''); } }} />
        </label>
        {msg && <span className="att-note" role="status">{msg}</span>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--mut)' }}>Rating = average of quality, punctuality, feedback and on-time % (out of 5)</span>
      </div>

      {d && person && (
        <div style={{ ...box, padding: 10, background: 'var(--brand-soft)' }}>
          <div style={{ marginBottom: 6 }}><b>{person.name}</b> <span style={{ color: 'var(--mut)', fontSize: 12 }}>review for {period}</span></div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            {fld('Orders handled', <input type="number" min={0} style={{ width: 90 }} value={d.orders} onChange={e => setD({ ...d, orders: e.target.value })} />)}
            {fld('On-time %', <input type="number" min={0} max={100} style={{ width: 80 }} value={d.onTime} onChange={e => setD({ ...d, onTime: e.target.value })} />)}
            {rating('quality', 'Quality (1-5)')}
            {rating('punctuality', 'Punctuality (1-5)')}
            {rating('feedback', 'Customer feedback (1-5)')}
            {fld('Remarks', <input style={{ width: 200 }} value={d.remarks} onChange={e => setD({ ...d, remarks: e.target.value })} />)}
            <button type="button" className="primary" onClick={saveReview}>Save review</button>
            <button type="button" onClick={() => { setD(null); setFormFor(''); setErr(''); }}>Cancel</button>
          </div>
          {err && <div style={{ color: 'var(--bad)', fontSize: 12.5, marginTop: 6 }}>{err}</div>}
        </div>
      )}

      <div style={{ ...box, flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <table style={{ width: '100%', tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={{ width: '26%' }}>Employee</th>
              <th style={{ width: '14%' }}>Department</th>
              <th style={{ width: '11%' }}>Attendance</th>
              <th style={{ width: '9%' }}>Orders</th>
              <th style={{ width: '10%' }}>On-time</th>
              <th style={{ width: '16%' }}>Rating</th>
              <th style={{ width: '14%' }}>Review</th>
            </tr>
          </thead>
          <tbody>
            {pg.slice(staff).map(s => {
              const r = reviewOf(s.id);
              const [gLabel, gColor] = r ? grade(score(r)) : ['', ''];
              return (
                <tr key={s.id} style={{ cursor: 'pointer', background: selId === s.id ? 'var(--brand-soft)' : undefined }} onClick={() => setSelId(selId === s.id ? '' : s.id)}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0, background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 700, fontSize: 11 }}>
                        {initials(s.name)}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</b>
                        <span style={{ color: 'var(--mut)', fontSize: 11.5 }}>{s.code}</span>
                      </div>
                    </div>
                  </td>
                  <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.dept || '-'}</td>
                  <td>{attendancePct(s)}</td>
                  <td>{r ? r.orders : '-'}</td>
                  <td>{r ? r.onTime + '%' : '-'}</td>
                  <td>{r ? <span style={{ color: gColor, fontWeight: 600 }}>{score(r).toFixed(1)} {gLabel}</span> : <span style={{ color: 'var(--mut)' }}>Pending</span>}</td>
                  <td onClick={e => e.stopPropagation()}>
                    <button type="button" className="mini" onClick={() => startReview(s)}>{r ? 'Edit review' : 'Add review'}</button>
                  </td>
                </tr>
              );
            })}
            {staff.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--mut)' }}>No employees yet.</td></tr>}
          </tbody>
          <tfoot><Pager pg={pg} total={staff.length} cols={7} /></tfoot>
        </table>
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--mut)', minHeight: 20 }}>
        {selId
          ? (selReview
              ? `${staff.find(s => s.id === selId)?.name}: quality ${selReview.quality}, punctuality ${selReview.punctuality}, feedback ${selReview.feedback}. Remarks: ${selReview.remarks || 'none'}`
              : 'No review for this month yet. Click Add review.')
          : 'Click an employee row to see the review remarks here.'}
      </div>
    </div>
  );
}