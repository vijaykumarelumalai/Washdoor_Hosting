import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStaffPrefs } from './staffPrefs';

interface PopPos {
  top: number;
  left: number;
  width: number;
  openUp: boolean;
}

type ViewMode = 'days' | 'months' | 'years';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');

const toIsoDate = (dt: Date): string =>
  `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;

const parseIsoDate = (iso: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
  return dt;
};

const shiftDaysIso = (base: Date, delta: number): string => {
  const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
  return toIsoDate(dt);
};

const parseMonthKey = (monthStr: string): Date | null => {
  const m = /^(\d{4})-(\d{2})$/.exec(monthStr.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  if (mo < 0 || mo > 11) return null;
  return new Date(y, mo, 1);
};

const toMonthKey = (dt: Date): string =>
  `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;

const shiftMonthsKey = (base: Date, delta: number): string =>
  toMonthKey(new Date(base.getFullYear(), base.getMonth() + delta, 1));

interface StaffDatePickerProps {
  mode?: 'date' | 'month';
  value: string;
  onChange: (value: string) => void;
  size?: 'default' | 'sm';
  minDate?: string;
  maxDate?: string;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export default function StaffDatePicker({
  mode = 'date',
  value,
  onChange,
  size = 'default',
  minDate,
  maxDate,
  className = '',
  disabled = false,
  'aria-label': ariaLabel,
}: StaffDatePickerProps): ReactNode {
  const isMonthMode = mode === 'month';
  const resolvedAriaLabel = ariaLabel ?? (isMonthMode ? 'Select month' : 'Select date');
  const { dateLocale } = useStaffPrefs();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopPos | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(isMonthMode ? 'months' : 'days');
  const [viewYear, setViewYear] = useState<number>(() =>
    ((isMonthMode ? parseMonthKey(value) : parseIsoDate(value)) ?? new Date()).getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    ((isMonthMode ? parseMonthKey(value) : parseIsoDate(value)) ?? new Date()).getMonth()
  );

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const dialogId = useId();

  const today = new Date();
  const todayIso = toIsoDate(today);
  const yesterdayIso = shiftDaysIso(today, -1);
  const thisMonthKey = toMonthKey(today);
  const lastMonthKey = shiftMonthsKey(today, -1);
  const selectedDate = isMonthMode ? parseMonthKey(value) : parseIsoDate(value);

  const displayLabel = selectedDate
    ? selectedDate.toLocaleDateString(
        dateLocale || 'en-GB',
        isMonthMode
          ? { month: 'short', year: 'numeric' }
          : { day: '2-digit', month: 'short', year: 'numeric' }
      )
    : isMonthMode
      ? 'Select month'
      : 'Select date';

  const computePos = (): PopPos | null => {
    const el = btnRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;
    const width = Math.min(286, vw - pad * 2);
    const estHeight = isMonthMode ? 276 : 326;
    const isRtl = typeof document !== 'undefined' &&
      (document.dir === 'rtl' || document.body?.classList?.contains('rtl-layout'));
    const preferredLeft = isRtl ? rect.right - width : rect.left;
    const left = Math.min(Math.max(pad, preferredLeft), vw - width - pad);
    const spaceBelow = vh - rect.bottom - pad;
    const spaceAbove = rect.top - pad;
    const openUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const top = openUp
      ? Math.max(pad, rect.top - estHeight - 6)
      : Math.min(rect.bottom + 6, Math.max(pad, vh - estHeight - pad));
    return { top, left, width, openUp };
  };

  const openPicker = (): void => {
    if (disabled) return;
    const anchor = (isMonthMode ? parseMonthKey(value) : parseIsoDate(value)) ?? new Date();
    setViewYear(anchor.getFullYear());
    setViewMonth(anchor.getMonth());
    setViewMode(isMonthMode ? 'months' : 'days');
    setPos(computePos());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const onDown = (e: MouseEvent | TouchEvent): void => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = (e: Event): void => {
      if (popRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onResize = (): void => setOpen(false);
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        btnRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      if (!open) {
        e.preventDefault();
        openPicker();
      }
    }
  };

  const minBound = isMonthMode && minDate ? minDate.slice(0, 7) : minDate;
  const maxBound = isMonthMode && maxDate ? maxDate.slice(0, 7) : maxDate;
  const isOutOfRange = (val: string): boolean => {
    const cmp = isMonthMode ? val.slice(0, 7) : val;
    return Boolean((minBound && cmp < minBound) || (maxBound && cmp > maxBound));
  };

  const commitDate = (iso: string): void => {
    if (isOutOfRange(iso)) return;
    onChange(iso);
    setOpen(false);
    btnRef.current?.focus();
  };

  const stepPrev = (): void => {
    if (viewMode === 'days') {
      if (viewMonth === 0) {
        setViewMonth(11);
        setViewYear(y => y - 1);
      } else {
        setViewMonth(m => m - 1);
      }
    } else if (viewMode === 'months') {
      setViewYear(y => y - 1);
    } else {
      setViewYear(y => y - 12);
    }
  };

  const stepNext = (): void => {
    if (viewMode === 'days') {
      if (viewMonth === 11) {
        setViewMonth(0);
        setViewYear(y => y + 1);
      } else {
        setViewMonth(m => m + 1);
      }
    } else if (viewMode === 'months') {
      setViewYear(y => y + 1);
    } else {
      setViewYear(y => y + 12);
    }
  };

  const yearBlockStart = Math.floor(viewYear / 12) * 12;
  const yearItems = Array.from({ length: 12 }, (_, idx) => yearBlockStart + idx);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
  const dayCells: { iso: string; day: number; outside: boolean }[] = [];

  for (let i = firstWeekday - 1; i >= 0; i--) {
    const dt = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
    dayCells.push({ iso: toIsoDate(dt), day: dt.getDate(), outside: true });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(viewYear, viewMonth, d);
    dayCells.push({ iso: toIsoDate(dt), day: d, outside: false });
  }
  while (dayCells.length < 42) {
    const nextDay = dayCells.length - (firstWeekday + daysInMonth) + 1;
    const dt = new Date(viewYear, viewMonth + 1, nextDay);
    dayCells.push({ iso: toIsoDate(dt), day: dt.getDate(), outside: true });
  }

  const headerTitle =
    viewMode === 'days'
      ? `${MONTHS_FULL[viewMonth]} ${viewYear}`
      : viewMode === 'months'
        ? `${viewYear}`
        : `${yearBlockStart} – ${yearBlockStart + 11}`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`staff-select-btn staff-date-btn${size === 'sm' ? ' is-sm' : ''}${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={`${resolvedAriaLabel}: ${displayLabel}`}
        onClick={() => (open ? setOpen(false) : openPicker())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="staff-date-trigger-main">
          <svg
            className="staff-date-cal-ico"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span className="staff-select-val">{displayLabel}</span>
        </span>
        <svg
          className="staff-select-chev"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && pos && createPortal(
        <div className="att staff-root staff-select-portal">
          <div
            ref={popRef}
            id={dialogId}
            role="dialog"
            aria-modal="false"
            aria-label={resolvedAriaLabel}
            className={`staff-date-popover${pos.openUp ? ' is-up' : ''}`}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <div className="staff-date-head">
              <button
                type="button"
                className="staff-date-nav-btn"
                onClick={stepPrev}
                aria-label={viewMode === 'days' ? 'Previous month' : viewMode === 'months' ? 'Previous year' : 'Previous years'}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
              <button
                type="button"
                className="staff-date-mode-btn"
                onClick={() =>
                  setViewMode(m =>
                    isMonthMode
                      ? m === 'months' ? 'years' : 'months'
                      : m === 'days' ? 'months' : m === 'months' ? 'years' : 'days'
                  )
                }
                title={isMonthMode ? 'Switch year view' : 'Switch month/year view'}
              >
                <span>{headerTitle}</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              <button
                type="button"
                className="staff-date-nav-btn"
                onClick={stepNext}
                aria-label={viewMode === 'days' ? 'Next month' : viewMode === 'months' ? 'Next year' : 'Next years'}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>

            {viewMode === 'days' && (
              <>
                <div className="staff-date-wk">
                  {WEEKDAYS.map(w => (
                    <span key={w}>{w}</span>
                  ))}
                </div>
                <div className="staff-date-grid">
                  {dayCells.map(cell => {
                    const isSelected = cell.iso === value;
                    const isToday = cell.iso === todayIso;
                    const isDisabled = isOutOfRange(cell.iso);
                    const cls = [
                      'staff-date-day',
                      cell.outside ? 'is-outside' : '',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        className={cls}
                        disabled={isDisabled}
                        onClick={() => commitDate(cell.iso)}
                        aria-label={cell.iso}
                        aria-pressed={isSelected}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {viewMode === 'months' && (
              <div className="staff-date-subgrid">
                {MONTHS_SHORT.map((lbl, idx) => {
                  const monthIso = `${viewYear}-${pad2(idx + 1)}`;
                  const isCurrent = selectedDate?.getFullYear() === viewYear && selectedDate?.getMonth() === idx;
                  const isThisMonth = today.getFullYear() === viewYear && today.getMonth() === idx;
                  const isDisabled = isMonthMode ? isOutOfRange(monthIso) : false;
                  const cls = [
                    'staff-date-subopt',
                    isThisMonth ? 'is-today' : '',
                    isCurrent ? 'is-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      key={lbl}
                      type="button"
                      className={cls}
                      disabled={isDisabled}
                      aria-pressed={isMonthMode ? isCurrent : undefined}
                      onClick={() => {
                        if (isMonthMode) {
                          commitDate(monthIso);
                        } else {
                          setViewMonth(idx);
                          setViewMode('days');
                        }
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}

            {viewMode === 'years' && (
              <div className="staff-date-subgrid">
                {yearItems.map(yr => {
                  const isCurrent = selectedDate?.getFullYear() === yr;
                  return (
                    <button
                      key={yr}
                      type="button"
                      className={`staff-date-subopt${isCurrent ? ' is-selected' : ''}`}
                      onClick={() => {
                        setViewYear(yr);
                        setViewMode('months');
                      }}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="staff-date-foot">
              {isMonthMode ? (
                <>
                  <button
                    type="button"
                    className={`staff-date-preset${value === lastMonthKey ? ' is-active' : ''}`}
                    disabled={isOutOfRange(lastMonthKey)}
                    onClick={() => commitDate(lastMonthKey)}
                  >
                    Last month
                  </button>
                  <button
                    type="button"
                    className={`staff-date-preset is-primary${value === thisMonthKey ? ' is-active' : ''}`}
                    disabled={isOutOfRange(thisMonthKey)}
                    onClick={() => commitDate(thisMonthKey)}
                  >
                    This month
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={`staff-date-preset${value === yesterdayIso ? ' is-active' : ''}`}
                    disabled={isOutOfRange(yesterdayIso)}
                    onClick={() => commitDate(yesterdayIso)}
                  >
                    Yesterday
                  </button>
                  <button
                    type="button"
                    className={`staff-date-preset is-primary${value === todayIso ? ' is-active' : ''}`}
                    disabled={isOutOfRange(todayIso)}
                    onClick={() => commitDate(todayIso)}
                  >
                    Today
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
