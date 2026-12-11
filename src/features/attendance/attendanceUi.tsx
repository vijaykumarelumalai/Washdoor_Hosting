import { useState } from 'react';
import type { ReactNode } from 'react';
import type { AttendanceDb, ExportFormat, IconName, TblProps } from './attendance.types';
import { exportTabularData, printSheet } from './attendanceEngine';

const ICON_PATHS: Record<IconName, ReactNode> = {
  calendarCheck: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" />
    </>
  ),
  chevronsLeft: <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />,
  chevronsRight: <path d="m13 17 5-5-5-5M6 17l5-5-5-5" />,
  dashboard: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  notifications: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ),
  register: (
    <>
      <rect x="4" y="4" width="16" height="18" rx="2" />
      <path d="M9 2h6v4H9zM8 11h8M8 15h8M8 19h5" />
    </>
  ),
  daily: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  tracking: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  regularize: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M9 15l2 2 4-4" />
    </>
  ),
  overtime: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  shifts: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </>
  ),
  leave: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M10 15h4M12 13v4" />
    </>
  ),
  holidays: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M12 13l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.3z" />
    </>
  ),
  branches: (
    <>
      <rect x="4" y="3" width="10" height="18" rx="1" />
      <path d="M14 9h5a1 1 0 0 1 1 1v11M8 7h2M8 11h2M8 15h2M17 13h.01M17 17h.01" />
    </>
  ),
  reports: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  payroll: (
    <>
      <path d="m12 2 9 4.5-9 4.5-9-4.5z" />
      <path d="m3 12 9 4.5 9-4.5M3 17.5 12 22l9-4.5" />
    </>
  ),
  activity: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  plane: <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />,
  listAlert: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9h10M7 13h10M7 17h6" />
    </>
  ),
  chevLeft: <path d="m15 18-6-6 6-6" />,
  chevRight: <path d="m9 18 6-6-6-6" />,
  printer: (
    <>
      <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </>
  ),
  send: (
    <>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </>
  ),
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  unlock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </>
  ),
  edit: (
    <>
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </>
  ),
  pencil: (
    <>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </>
  ),
  eye: (
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.35-4.35" />
    </>
  ),
  reset: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

export function Badge({ t }: { t: string }): ReactNode {
  return <span className={`att-badge t-${t.toLowerCase().replace(/[^a-z]/g, '')}`}>{t}</span>;
}

export function Card({ title, icon, children, right }: { title?: string; icon?: ReactNode; children: ReactNode; right?: ReactNode }): ReactNode {
  return (
    <section className="att-card">
      {(title || right) && (
        <header>
          <div className="att-card-title">
            {icon && <span className="att-card-ico">{icon}</span>}
            {title && <h3>{title}</h3>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone = '', icon, sub }: { label: string; value: ReactNode; tone?: string; icon?: ReactNode; sub?: string }): ReactNode {
  return (
    <div className={`att-stat ${tone}`}>
      {icon && <div className="att-stat-ico">{icon}</div>}
      <div className="att-stat-body">
        <span>{label}</span>
        <b>{value}</b>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

export function ProgressRing({ percent, label }: { percent: number; label: string }): ReactNode {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="att-stat att-stat-ring">
      <div className="att-ring-wrap">
        <svg className="att-ring" width="50" height="50" viewBox="0 0 50 50" aria-label={`${label}: ${clamped}%`}>
          <circle className="att-ring-bg" cx="25" cy="25" r={r} strokeWidth="5" fill="none" />
          <circle
            className="att-ring-fg"
            cx="25"
            cy="25"
            r={r}
            strokeWidth="5"
            fill="none"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <strong className="att-ring-pct">{clamped}%</strong>
      </div>
      <div className="att-stat-body">
        <span>{label}</span>
        <b className="att-ring-sub">Rate</b>
      </div>
    </div>
  );
}

export function Fld({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <label className="att-fld">
      <span>{label}</span>
      {children}
    </label>
  );
}

const PAGE_SIZES = [5, 10, 20, 50];

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, 4, 'ellipsis', total];
  if (current >= total - 2) return [1, 'ellipsis', total - 3, total - 2, total - 1, total];
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

export function Tbl({
  head,
  rows,
  rowClasses,
  empty = 'Nothing to show yet.',
  defaultPageSize = 10,
  visibleIndices,
  className,
  renderHead,
  colClassName,
  tableStyle,
}: TblProps): ReactNode {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  if (!rows.length) return <p className="att-empty">{empty}</p>;
  const activeIndices = visibleIndices && visibleIndices.length > 0 ? visibleIndices : head.map((_, idx) => idx);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, rows.length);
  const pagedRows = rows.slice(startIdx, endIdx);
  const pageNumbers = getPageNumbers(safePage, totalPages);

  return (
    <div className={`att-tbl-wrap${className ? ` ${className}` : ''}`}>
      <div className="att-scroll">
        <table style={tableStyle}>
          <thead>
            <tr>
              {activeIndices.map(colIdx => (
                <th key={`${head[colIdx]}-${colIdx}`} className={colClassName?.(colIdx, head[colIdx])}>
                  {renderHead ? renderHead(head[colIdx], colIdx) : head[colIdx]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((r, i) => {
              const rowCls = rowClasses?.[startIdx + i] || undefined;
              return (
                <tr key={startIdx + i} className={rowCls}>
                  {activeIndices.map(colIdx => (
                    <td key={colIdx} className={colClassName?.(colIdx, head[colIdx])}>
                      {r[colIdx]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="att-pag" role="navigation" aria-label="Table pagination">
        <div className="att-pag-info">
          <span>Showing <strong>{startIdx + 1}–{endIdx}</strong> of <strong>{rows.length}</strong></span>
          <label className="att-pag-size">
            <span>Rows</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map(sz => <option key={sz} value={sz}>{sz}</option>)}
            </select>
          </label>
        </div>
        <div className="att-pag-ctrl">
          <button type="button" className="att-pag-btn" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page">
            <Icon name="chevLeft" size={14} /><span>Prev</span>
          </button>
          <div className="att-pag-pages">
            {pageNumbers.map((item, idx) => item === 'ellipsis' ? (
              <span key={`e-${idx}`} className="att-pag-gap" aria-hidden="true">…</span>
            ) : (
              <button
                key={item}
                type="button"
                className={`att-pag-num${item === safePage ? ' on' : ''}`}
                onClick={() => setPage(item)}
                aria-label={`Page ${item}`}
                aria-current={item === safePage ? 'page' : undefined}
              >
                {item}
              </button>
            ))}
          </div>
          <button type="button" className="att-pag-btn" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} aria-label="Next page">
            <span>Next</span><Icon name="chevRight" size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmpSelect({ db, value, onChange, all }: { db: AttendanceDb; value: string; onChange: (v: string) => void; all?: boolean }): ReactNode {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}>
      {all && <option value="">All employees</option>}
      {db.employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
    </select>
  );
}

export function Approve({ onOk, onNo }: { onOk: () => void; onNo: () => void }): ReactNode {
  return (
    <span className="att-btns">
      <button type="button" className="ok" onClick={onOk}>Approve</button>
      <button type="button" className="no" onClick={onNo}>Reject</button>
    </span>
  );
}

export function LockedBanner({ month, onUnlock }: { month: string; onUnlock: (reason: string) => void }): ReactNode {
  const [reason, setReason] = useState('');
  return (
    <div className="att-banner warn">
      <div className="att-banner-msg">
        <Icon name="lock" size={16} />
        <span>Attendance for <strong>{month}</strong> is locked. Unlock to edit or mark records.</span>
      </div>
      <div className="att-inline">
        <input
          value={reason}
          onChange={e => setReason(e.target.value)}
          placeholder="Unlock reason (optional)"
          aria-label="Reason to unlock attendance"
        />
        <button
          type="button"
          className="primary"
          onClick={() => {
            onUnlock(reason.trim() || 'Quick unlock from attendance view');
            setReason('');
          }}
        >
          <Icon name="unlock" size={14} /> Unlock Attendance
        </button>
      </div>
    </div>
  );
}

export function ExportBar({
  filenameBase,
  title,
  head,
  rows,
  onAfterExport,
}: {
  filenameBase: string;
  title: string;
  head: string[];
  rows: (string | number)[][];
  onAfterExport?: (fmt: ExportFormat) => void;
}): ReactNode {
  const run = (format: ExportFormat): void => {
    exportTabularData(format, filenameBase, title, head, rows);
    onAfterExport?.(format);
  };
  return (
    <div className="att-inline no-print">
      <button type="button" className="mini" onClick={() => run('csv')} disabled={!rows.length}>
        <Icon name="download" size={13} /> CSV
      </button>
      <button type="button" className="mini" onClick={() => run('xlsx')} disabled={!rows.length}>
        <Icon name="download" size={13} /> Excel
      </button>
      <button type="button" className="mini" onClick={() => run('pdf')} disabled={!rows.length}>
        <Icon name="download" size={13} /> PDF
      </button>
      <button type="button" className="mini" onClick={() => printSheet()}>
        <Icon name="printer" size={13} /> Print
      </button>
    </div>
  );
}
