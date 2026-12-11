import React from 'react';

export const PaginationBar = ({
  total,
  page,
  pageSizeKey,
  totalPages,
  perPage,
  onPageChange,
  onPageSizeChange,
}) => {
  const itemsPerPage = perPage === 'all' ? total : parseInt(pageSizeKey, 10);
  const from = total === 0 ? 0 : ((page - 1) * itemsPerPage + 1);
  const to = Math.min(page * itemsPerPage, total);

  const handlePageSizeChange = (e) => {
    onPageSizeChange(e.target.value);
    onPageChange(1);
  };

  return (
    <div className="pagination-bar" role="navigation" aria-label="Table pagination">
      <div className="pagination-size-wrap">
        <span className="pagination-size-label">Rows per page:</span>
        <select
          className="pagination-size-select"
          value={pageSizeKey}
          onChange={handlePageSizeChange}
          aria-label="Rows per page"
        >
          <option value="5">5</option>
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
          <option value="all">All</option>
        </select>
      </div>

      <span className="pagination-range">
        {from}–{to} of {total}
      </span>

      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-icon-btn"
          onClick={() => onPageChange(1)}
          disabled={page <= 1}
          title="First page"
          aria-label="First page"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg>
        </button>
        <button
          type="button"
          className="pagination-icon-btn"
          onClick={() => onPageChange(p => Math.max(1, p - 1))}
          disabled={page <= 1}
          title="Previous page"
          aria-label="Previous page"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg>
        </button>
        <button
          type="button"
          className="pagination-icon-btn"
          onClick={() => onPageChange(p => Math.min(totalPages, p + 1))}
          disabled={page >= totalPages}
          title="Next page"
          aria-label="Next page"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg>
        </button>
        <button
          type="button"
          className="pagination-icon-btn"
          onClick={() => onPageChange(totalPages)}
          disabled={page >= totalPages}
          title="Last page"
          aria-label="Last page"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg>
        </button>
      </div>
    </div>
  );
};
