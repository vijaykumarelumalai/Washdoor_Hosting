import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface StaffSelectOption {
  value: string;
  label: string;
  badge?: string;
  badgeTone?: 'ok' | 'info' | 'warn';
}

interface StaffSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: (StaffSelectOption | string)[];
  placeholder?: string;
  className?: string;
  size?: 'default' | 'sm' | 'xs';
  disabled?: boolean;
  onBlur?: () => void;
  'aria-label'?: string;
}

const normalizeOptions = (options: (StaffSelectOption | string)[]): StaffSelectOption[] =>
  options.map(opt => (typeof opt === 'string' ? { value: opt, label: opt } : opt));

interface MenuPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

export default function StaffSelect({
  value,
  onChange,
  options,
  placeholder,
  className = '',
  size = 'default',
  disabled = false,
  onBlur,
  'aria-label': ariaLabel,
}: StaffSelectProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const [activeIdx, setActiveIdx] = useState(-1);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  const listId = useId();

  const items: StaffSelectOption[] = placeholder !== undefined
    ? [{ value: '', label: placeholder }, ...normalizeOptions(options)]
    : normalizeOptions(options);

  const selected = items.find(i => i.value === value) ?? items[0];
  const isPlaceholder = value === '' && placeholder !== undefined;

  const computePosition = (itemCount: number): MenuPos | null => {
    const el = btnRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;
    const minW = size === 'xs' ? 84 : 140;
    let longestLabelW = 0;
    if (size !== 'xs' && typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.font = window.getComputedStyle(el).font || '500 13px system-ui, sans-serif';
        longestLabelW = items.reduce((m, i) => Math.max(m, ctx.measureText(i.label).width), 0) + 58;
      } else {
        longestLabelW = items.reduce((m, i) => Math.max(m, i.label.length * 8 + 58), 0);
      }
    }
    const maxMenuW = Math.min(360, vw - pad * 2);
    const width = Math.min(Math.max(rect.width, minW, Math.min(Math.ceil(longestLabelW), maxMenuW)), vw - pad * 2);
    const isRtl = typeof document !== 'undefined' &&
      (document.dir === 'rtl' || document.body?.classList?.contains('rtl-layout'));
    const preferredLeft = isRtl ? rect.right - width : rect.left;
    const left = Math.min(Math.max(pad, preferredLeft), vw - width - pad);
    const spaceBelow = vh - rect.bottom - pad;
    const spaceAbove = rect.top - pad;
    const rowH = size === 'xs' ? 32 : 36;
    const estimatedH = Math.min(itemCount * rowH + 10, 260);
    const openUp = spaceBelow < Math.min(estimatedH, 160) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(110, Math.min(260, openUp ? spaceAbove : spaceBelow));
    const top = openUp ? Math.max(pad, rect.top - Math.min(estimatedH, maxHeight) - 4) : rect.bottom + 4;
    return { top, left, width, maxHeight, openUp };
  };

  const closeMenu = (triggerBlur = false): void => {
    setOpen(false);
    setActiveIdx(-1);
    if (triggerBlur) onBlurRef.current?.();
  };

  const openMenu = (): void => {
    if (disabled) return;
    setPos(computePosition(items.length));
    const idx = Math.max(0, items.findIndex(i => i.value === value));
    setActiveIdx(idx);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent | TouchEvent): void => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(true);
    };
    const onScroll = (e: Event): void => {
      if (menuRef.current?.contains(e.target as Node)) return;
      closeMenu(false);
    };
    const onResize = (): void => closeMenu(false);
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeMenu(true);
        btnRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || activeIdx < 0) return;
    const optEl = menuRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[activeIdx];
    optEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIdx]);

  const handleSelect = (val: string): void => {
    onChange(val);
    closeMenu(false);
    btnRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) openMenu();
      else setActiveIdx(i => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openMenu();
      else setActiveIdx(i => Math.max(0, i - 1));
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      if (activeIdx >= 0 && items[activeIdx]) handleSelect(items[activeIdx].value);
    }
  };

  const btnClasses = [
    'staff-select-btn',
    size !== 'default' ? `is-${size}` : '',
    isPlaceholder ? 'is-placeholder' : '',
    open ? 'is-open' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={btnClasses}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu(true) : openMenu())}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!open) onBlur?.();
        }}
      >
        <span className="staff-select-val">
          <span className="staff-select-val-text">{selected?.label ?? ''}</span>
          {selected?.badge && (
            <span className={`staff-select-opt-badge is-${selected.badgeTone ?? 'info'}`}>
              {selected.badge}
            </span>
          )}
        </span>
        <svg className="staff-select-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && pos && createPortal(
        <div className="att staff-root staff-select-portal">
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className={`staff-select-menu${pos.openUp ? ' is-up' : ''}`}
            style={{
              top: pos.top,
              left: pos.left,
              minWidth: pos.width,
              maxWidth: 'min(360px, calc(100vw - 20px))',
              maxHeight: pos.maxHeight,
            }}
          >
            {items.map((item, idx) => {
              const isSel = item.value === value;
              const isAct = idx === activeIdx;
              const isEmptyOpt = item.value === '' && placeholder !== undefined;
              return (
                <button
                  key={`${item.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  className={`staff-select-opt${isSel ? ' is-selected' : ''}${isAct ? ' is-active' : ''}${isEmptyOpt ? ' is-empty-opt' : ''}`}
                  title={item.label}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleSelect(item.value)}
                >
                  <span className="staff-select-opt-lbl">{item.label}</span>
                  {item.badge && (
                    <span className={`staff-select-opt-badge is-${item.badgeTone ?? 'info'}`}>
                      {item.badge}
                    </span>
                  )}
                  {isSel && (
                    <svg className="staff-select-chk" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
