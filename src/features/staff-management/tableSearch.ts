export function matchesSearch(query: string, values: unknown[]): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return values.some(v => String(v ?? '').toLowerCase().includes(needle));
}