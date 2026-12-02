# STATE_MANAGEMENT.md - Washdoor Live Project

## Current State Architecture (authoritative)

| State | Owner | Notes |
| :---- | :---- | :---- |
| Auth session / user | `src/context/AuthContext.tsx` | Provides `useAuth()` |
| Language | `src/context/LanguageContext.tsx` | Provides `useLanguage()` |
| Active tab, search, theme, currency, modals | `src/App.tsx` local state | Persisted keys: `washdoor_active_tab`, `washdoor_theme`, `washdoor_nav_collapsed` |
| Orders list + cache | `src/App.tsx` local state | Cached in `localStorage` key `washdoor_orders_cache`; loaded via services |
| Customers | `src/components/CustomerManagement.tsx` and related | Loaded via `customerService.ts` |
| Settings / branding | `src/services/storeSettingsService.ts` | Events `washdoor_settings_updated`; `localStorage` sync |
| Pagination/search hooks | `src/hooks/useDebounce.ts`, `useOrdersPagination.ts` | Reusable logic |

## Data Flow

```
App/component -> hook/local state -> service -> apiClient | supabaseClient -> backend
```

## Rules

- Preserve existing state ownership, initialization and persistence keys.
- Do not introduce new global stores or caching layers.
- Do not change API call timing, caching, debouncing or refresh behavior.
- Prefer immutable updates; never mutate state directly.
- Keep loading, empty, error and success states behaving as before.

## Target Direction

New complex features may extract orchestration into feature hooks under
`src/features/<feature>/hooks/` while preserving the same external behavior. Global UI state can
gradually consolidate, but only with verified regression testing.
