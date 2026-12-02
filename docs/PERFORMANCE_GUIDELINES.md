# PERFORMANCE_GUIDELINES.md - Washdoor Live Project

## Current Characteristics

- Single large bundle (main chunk ~3.5 MB) with vendor and Supabase chunks split via Vite
  `manualChunks`.
- Large components and services (`POSModule.tsx`, `OrdersV2List.tsx`, `customerService.ts`).

## Guidelines

- Preserve existing behavior; do not add caching, debouncing or retry logic as part of a refactor.
- Use `React.memo`, `useMemo` and `useCallback` only when they address a measured re-render issue and
  do not change behavior.
- Keep table rendering and pagination behavior identical (`useOrdersPagination`, MUI DataGrid).
- Prefer `dynamic import()` for genuinely independent heavy features only when verified not to change
  load behavior.
- Do not introduce new dependencies for optimization.

## Safe Improvements (future, staged)

- Extract cohesive subcomponents from monoliths with regression verification.
- Introduce route/module-level code splitting once navigation semantics are confirmed unchanged.
- Keep bundle warnings visible; raising the chunk-size limit is a documented tradeoff, not a fix.

## Measurement

- Use `npm run build` output for bundle sizes.
- Verify no change in runtime behavior after any performance-oriented refactor.
