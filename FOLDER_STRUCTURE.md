# FOLDER_STRUCTURE.md - Washdoor Live Project

> This document sets the mandatory engineering standards, TypeScript strictness, React component
> patterns, architectural conventions, and quality benchmarks for the Washdoor Live Project.
>
> Every developer and AI agent contributing to this repository must strictly follow these rules.
>
> All future implementations must preserve existing application functionality, UI, UX, layouts,
> alignments, responsive behavior and integration contracts unless the user explicitly requests a
> change.
>
> Before making code modifications, every developer and AI agent must read AGENTS.md,
> CODING_STANDARDS.md and FOLDER_STRUCTURE.md.
>
> Implement only the requested scope. Do not perform unrelated changes or introduce unnecessary
> features.

---

## 1. Current (Verified) Structure

The Washdoor Live Project currently uses a `src/`-flat modular structure with strong domain
concentrations in `components/`, `services/`, `types/`, `hooks/`, `utils/` and `styles/`.

```
Washdoor Live Project - 30-11-2026 - VJ/
├── .agents/rules/                    # AI instruction rules (coding_standards.md)
├── .github/                          # Copilot instructions
├── .vscode/                          # Workspace settings and extensions
├── docs/                             # Engineering docs + reference PDFs
├── public/                           # Static public assets
├── src/
│   ├── __tests__/                    # Node --test suites (*.node.test.ts)
│   ├── assets/                       # Bundled images
│   ├── components/                   # Feature and module components (MUI + POS)
│   │   ├── common/                   # Shared presentational components
│   │   └── pos/                      # POS subcomponents
│   ├── config/                       # Runtime and business configuration
│   ├── context/                      # React Context (Auth, Language)
│   ├── data/                         # Local master data JSON
│   ├── hooks/                        # Shared custom hooks
│   ├── i18n/                         # Translation catalog
│   ├── lib/                          # Supabase clients
│   ├── services/                     # API, domain, storage and logging services
│   │   └── logging/                  # Centralized logging service (additive)
│   ├── styles/                       # CSS files
│   ├── theme/                        # MUI theme
│   ├── types/                        # TypeScript types and interfaces
│   ├── utils/                        # Pure utilities and normalizers
│   ├── App.tsx                       # Root application shell
│   ├── main.tsx                      # Vite entrypoint
│   └── vite-env.d.ts                 # Vite environment typings
├── supabase/                         # Supabase schema / integration artifacts
├── .editorconfig
├── .gitattributes
├── .prettierrc / .prettierignore
├── .cursorrules
├── AGENTS.md
├── CLAUDE.md
├── CODING_STANDARDS.md
├── eslint.config.js
├── FOLDER_STRUCTURE.md
├── GEMINI.md
├── package.json
├── tsconfig.json / tsconfig.node.json / tsconfig.strict.json
└── vite.config.ts
```

## 2. Target Enterprise Structure (Migration Reference)

New features and incremental refactors should trend toward the feature-first layout below. **Do not
perform a big-bang move** of existing working modules solely to satisfy the structure. File
relocation must preserve behavior, import compatibility and the existing Node test suite.

```
src/
├── app/                  # (target) providers, router, app config
├── assets/
├── components/           # (current + target) shared atomic/presentational components
│   ├── ui/
│   ├── forms/
│   ├── layout/
│   ├── feedback/
│   └── data-display/
├── constants/
├── features/             # (target) domain-sliced modules
│   └── <feature>/
│       ├── components/
│       ├── hooks/
│       ├── services/
│       ├── schemas/
│       ├── types/
│       ├── utils/
│       ├── constants/
│       └── index.ts
├── hooks/
├── locales/
├── models/
├── pages/                # (target) route/page containers
├── services/
│   ├── api/
│   ├── logging/
│   ├── storage/
│   └── supabase/
├── state/
├── styles/
├── utils/
└── validators/
```

## 3. Feature Slicing Rules

- Each new feature lives under `src/features/<feature-name>/`.
- The feature exposes a public `index.ts` barrel; external code imports from the barrel.
- Shared components in `src/components/` must remain domain-agnostic and must not import from features.
- Presentation components must not call Supabase or raw `fetch` directly; use hooks/services.

## 4. Migration Status and Constraints

| Area | Status | Constraint |
| :--- | :----- | :--------- |
| `src/components/*` monoliths | Transitional | Many files exceed 200-7000 lines and are referenced by path-coupled `node --test` suites. Split only with verified test preservation. |
| `src/services/customerService.ts` | Transitional | 5k-line service; preserve contracts. Extract only cohesive modules with import compatibility. |
| `src/features/`, `src/pages/` | Not yet materialized | Create only when implementing or safely migrating a real feature. |
| Supabase in UI components | Debt (1 known: `OrdersTable.tsx`) | Do not add new direct imports; migrate to a service boundary when touching that component safely. |
| Tests | `node --test` (source-coupled) | Refactors that move/rename files must update or preserve these tests and record the result. |

## 5. File Placement Guide

| Artifact | Location |
| :------- | :------- |
| Shared presentational component | `src/components/<group>/` |
| Feature UI / hook / service / type | `src/features/<feature>/...` |
| Route/page container | `src/pages/` |
| HTTP/API plumbing | `src/services/api/` or `src/services/apiClient.ts` (existing) |
| Logging | `src/services/logging/` |
| Supabase client wrappers | `src/lib/` or `src/services/supabase/` |
| Pure helpers | `src/utils/` |
| Shared types/models | `src/types/` or `src/models/` |
| Constants | `src/config/` or `src/constants/` |
| Node tests | `src/__tests__/*.node.test.ts` |
