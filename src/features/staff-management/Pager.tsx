import { useState } from 'react';
import type { ReactNode } from 'react';
import StaffSelect from './StaffSelect';

export interface Paged {
  page: number;
  size: number;
  setPage: (n: number) => void;
  setSize: (n: number) => void;
  slice: <T>(list: T[]) => T[];
  pages: (total: number) => number;
}

export function usePaged(defaultSize = 8): Paged {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(defaultSize);
  const pages = (total: number): number => Math.max(1, Math.ceil(total / size));
  const slice = <T,>(list: T[]): T[] => {
    const p = Math.min(page, pages(list.length));
    return list.slice((p - 1) * size, p * size);
  };
  return { page, size, setPage, setSize, slice, pages };
}

// Use inside <tfoot>: <tfoot><Pager pg={pg} total={list.length} cols={5} /></tfoot>
export default function Pager({ pg, total, cols }: { pg: Paged; total: number; cols: number }): ReactNode {
  const count = pg.pages(total);
  const page = Math.min(pg.page, count);
  const from = total ? (page - 1) * pg.size + 1 : 0;
  const to = Math.min(total, page * pg.size);
  return (
    <tr>
      <td colSpan={cols} style={{ position: 'sticky', bottom: 0, background: 'var(--card, #fff)' }}>
        <div className="att-pag" role="navigation" aria-label="Table pagination">
          <div className="att-pag-size">
            <span>Rows per page:</span>
            <StaffSelect
              size="xs"
              value={String(pg.size)}
              onChange={v => { pg.setSize(Number(v)); pg.setPage(1); }}
              options={['5', '8', '10', '20', '50']}
              aria-label="Rows per page"
            />
          </div>
          <span className="att-pag-range">{from}–{to} of {total}</span>
          <div className="att-pag-ctrl">
            <button type="button" className="att-pag-icon-btn" disabled={page <= 1} onClick={() => pg.setPage(1)} aria-label="First page" title="First page">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg>
            </button>
            <button type="button" className="att-pag-icon-btn" disabled={page <= 1} onClick={() => pg.setPage(page - 1)} aria-label="Previous page" title="Previous page">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg>
            </button>
            <button type="button" className="att-pag-icon-btn" disabled={page >= count} onClick={() => pg.setPage(page + 1)} aria-label="Next page" title="Next page">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg>
            </button>
            <button type="button" className="att-pag-icon-btn" disabled={page >= count} onClick={() => pg.setPage(count)} aria-label="Last page" title="Last page">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg>
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}
