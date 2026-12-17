export interface PagedRequest {
  pageNumber?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortDescending?: boolean;
}

export interface PagedResponse<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ApiProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  correlationId?: string;
  errors?: Record<string, string[]>;
}

export function toPageQuery(request: PagedRequest): string {
  const params = new URLSearchParams();
  if (request.pageNumber !== undefined) params.set('pageNumber', String(request.pageNumber));
  if (request.pageSize !== undefined) params.set('pageSize', String(request.pageSize));
  if (request.search !== undefined && request.search !== '') params.set('search', request.search);
  if (request.sortBy !== undefined && request.sortBy !== '') params.set('sortBy', request.sortBy);
  if (request.sortDescending !== undefined) params.set('sortDescending', String(request.sortDescending));
  const query = params.toString();
  return query ? `?${query}` : '';
}
