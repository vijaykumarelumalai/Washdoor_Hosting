import { useState } from 'react';
import type { ReactNode } from 'react';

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
  const nums = count <= 7 ? Array.from({ length: count }, (_, i) => i + 1) : [];
  return (
    <tr>
      <td colSpan={cols} style={{ position: 'sticky', bottom: 0, background: 'var(--card, #fff)' }}>
        <div className="att-pag">
          <div className="att-pag-info">
            <span>Showing <strong>{from}-{to}</strong> of <strong>{total}</strong></span>
            <select value={pg.size} onChange={e => { pg.setSize(Number(e.target.value)); pg.setPage(1); }} aria-label="Rows per page">
              {[5, 6, 8, 10, 20].map(n => <option key={n} value={n}>{n} / page</option>)}
            </select>
          </div>
          <div className="att-inline">
            <button type="button" className="mini" disabled={page <= 1} onClick={() => pg.setPage(page - 1)}>Prev</button>
            {nums.length > 0
              ? nums.map(n => (
                  <button key={n} type="button" className={n === page ? 'primary' : 'mini'} onClick={() => pg.setPage(n)}>{n}</button>
                ))
              : <span>Page {page} of {count}</span>}
            <button type="button" className="mini" disabled={page >= count} onClick={() => pg.setPage(page + 1)}>Next</button>
          </div>
        </div>
      </td>
    </tr>
  );
}