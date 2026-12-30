import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Tbl } from '@/features/staff-management/attendance/attendanceUi';
import type { TblProps } from '@/features/staff-management/attendance/attendance.types';

const CSS = `
.att.staff-root .staff-split > .att-card > .staff-split-body:has(.staff-tbl) {
  display: grid; grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(150px, 1fr); gap: 8px; align-items: center; overflow: auto; }
.staff-split-body:has(.staff-tbl) > div { margin: 0 !important; }
.staff-split-body > .staff-tbl { grid-column: 1 / -1; grid-row: 2; align-self: stretch; }
.att.staff-root .staff-split-body > .staff-filter-top { display: flex; flex-direction: row; justify-content: space-between; align-items: center; gap: 8px; }
.staff-split-body > .staff-filter-top input { height: 34px; }
.staff-split-body .staff-org-search-actions { flex: 0 0 auto !important; width: auto !important; margin-left: auto; }
.staff-split-body .staff-search-wrap { flex: 0 0 220px !important; width: 220px !important; min-width: 0 !important; }
.staff-split-body .staff-search-wrap input { width: 100% !important; height: 30px !important; min-height: 30px !important; font-size: 12.5px !important; }
.staff-tbl { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.att.staff-root .staff-tbl .att-tbl-wrap { flex: 1; min-height: 0; gap: 0; }
.att.staff-root .staff-tbl .att-tbl-wrap .att-scroll { flex: 0 1 auto; min-height: 0; overflow: auto; }
.staff-split .staff-tbl .att-scroll { max-height: none !important; }
.att.staff-root .staff-tbl .att-pag { flex: none; margin: 0; padding: 6px 0 0; }
.att.staff-root .staff-tbl td { padding-top: 6px; padding-bottom: 6px; }
.staff-tbl th .col-resizer { position: absolute; top: 0; right: 0; width: 7px; height: 100%; cursor: col-resize; touch-action: none; }
.staff-tbl th .col-resizer::after { content: ''; position: absolute; top: 25%; right: 2px; width: 2px; height: 50%; border-radius: 2px; background: #cbd5e1; }
.staff-tbl th .col-resizer:hover::after { background: #2563eb; }
.staff-tbl th:last-child .col-resizer { display: none; }
.att.staff-root .staff-tbl .att-tbl-wrap thead th { text-transform: none; letter-spacing: 0; font-size: 13px; border-right: 0; }
.att.staff-root .staff-tbl .att-tbl-wrap tbody td { border-right: 0; }
.att.staff-root .att-stats .att-stat { padding-top: 8px; padding-bottom: 8px; }
`;

export default function StaffTbl(props: TblProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fit = (): void => {
      const root = ref.current;
      if (!root) return;
      const card = root.closest<HTMLElement>('.staff-split > .att-card');
      const target = card ?? root.querySelector<HTMLElement>('.att-scroll');
      if (!target) return;
      let scrolled = 0;
      for (let p = target.parentElement; p; p = p.parentElement) scrolled += p.scrollTop;
      const top = target.getBoundingClientRect().top + scrolled;
      const space = window.innerHeight - top - (card ? 12 : 60);
      if (!card) { target.style.maxHeight = `${Math.max(220, space)}px`; return; }
      const cards = Array.from(card.parentElement?.children ?? []) as HTMLElement[];
      cards.forEach(c => { c.style.height = window.innerWidth > 1120 ? `${Math.max(340, space)}px` : ''; });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });

  useEffect(() => {
    const table = ref.current?.querySelector('table');
    if (!table) return;
    const ths = Array.from(table.querySelectorAll<HTMLTableCellElement>('thead th'));
    ths.forEach(th => {
      if (th.querySelector('.col-resizer')) return;
      const h = document.createElement('span');
      h.className = 'col-resizer';
      h.onclick = e => e.stopPropagation();
      h.onpointerdown = e => {
        e.preventDefault();
        const widths = ths.map(x => x.offsetWidth);
        const total = table.offsetWidth;
        ths.forEach((x, i) => { x.style.width = `${widths[i]}px`; });
        table.style.tableLayout = 'fixed';
        table.style.width = `${total}px`;
        const startX = e.clientX;
        const startW = th.offsetWidth;
        const move = (ev: PointerEvent): void => {
          const w = Math.max(80, startW + ev.clientX - startX);
          th.style.width = `${w}px`;
          table.style.width = `${total + w - startW}px`;
        };
        const up = (): void => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      };
      th.appendChild(h);
    });
  });

  return (
    <div className="staff-tbl" ref={ref}>
      <style>{CSS}</style>
      <Tbl {...props} />
    </div>
  );
}