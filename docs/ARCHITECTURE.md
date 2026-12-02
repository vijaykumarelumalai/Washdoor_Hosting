# ARCHITECTURE.md - Washdoor Live Project

## 1. Overview

Washdoor is a React 18 + TypeScript + Vite single-page application for laundry and dry-clean
operations: orders/POS, customers, dashboard, reports, audit log, settings, payments and garment
inspection. It integrates with an existing Spring Boot REST API and a Supabase database. The
application uses Material UI 9 plus a large custom CSS layer in `src/styles/`.

## 2. Composition Root

- `index.html` loads `src/main.tsx`.
- `src/main.tsx` mounts React under `ErrorBoundary > AuthProvider > LanguageProvider > App`.
- `src/App.tsx` owns the application shell (topbar, sidebar, main content), active-tab routing,
  global search, theme, currency/language selection, order list state and the create/edit modals.

## 3. Data Flow (current, authoritative)

```
User interaction
  -> src/App.tsx / feature component
  -> custom hook (src/hooks/*) or local state
  -> service (src/services/*)
  -> src/services/apiClient.ts (Spring Boot /api/v1) OR src/lib/supabaseClient.ts (Supabase)
  -> existing backend (Spring Boot) OR Supabase tables
```

The same path returns data to the component. Authentication state is provided by
`src/context/AuthContext.tsx` and language by `src/context/LanguageContext.tsx`.

## 4. Target Layer Responsibilities

| Layer | Responsibility | Current location |
| :---- | :------------- | :--------------- |
| Entry / composition | Bootstrap, providers, error boundary | `src/main.tsx`, `src/index.tsx` |
| Shell / routing | Tab navigation, layout | `src/App.tsx` |
| Feature components | Domain UI | `src/components/*`, `src/components/pos/*` |
| Shared components | Domain-agnostic UI | `src/components/common/*` |
| Hooks | Reusable state/orchestration | `src/hooks/*` |
| Services | Backend communication and domain logic | `src/services/*` |
| Config | API, business rules, columns, constants | `src/config/*`, `src/constants/*` |
| Types | Contracts | `src/types/*` |
| Utilities | Pure helpers | `src/utils/*` |
| Styling | Global CSS and theme | `src/styles/*`, `src/theme/theme.ts` |
| Logging | Centralized logging | `src/services/logging/loggingService.ts` |
| Tests | Node test runner suites | `src/__tests__/*.node.test.ts` |

## 5. Backend Boundaries

- Spring Boot REST API: base URL `/api/v1` (dev proxy in `vite.config.ts` targets
  `http://localhost:8080`). Auth endpoints: `/auth/login`, `/auth/refresh-token`, `/auth/logout`,
  `/auth/me`.
- Supabase: accessed via `src/lib/supabaseClient.ts` and `src/lib/supabase.ts`. Principal tables are
  listed in `docs/API_INTEGRATION.md`.

## 6. Architectural Rules

1. Presentation components should not contain raw network/database calls. One legacy exception
   (`OrdersTable.tsx`) is documented in `FOLDER_STRUCTURE.md`.
2. New feature code belongs under `src/features/<feature>/` with an `index.ts` barrel.
3. Cross-feature imports must use the public barrel to avoid circular dependencies.
4. Shared components must be domain-agnostic.
5. The `@/` alias resolves to `src/` in both TypeScript and Vite.

## 7. Migration Approach

Migration is incremental. Large working monoliths and path-coupled tests are preserved first;
extraction happens module by module with regression verification. See
`docs/REFACTORING_IMPLEMENTATION_REPORT.md`.
