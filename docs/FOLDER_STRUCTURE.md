# FOLDER_STRUCTURE.md (Engineering Reference) - Washdoor Live Project

The canonical folder specification is the root [`FOLDER_STRUCTURE.md`](../FOLDER_STRUCTURE.md).
This document records the detailed placement rules and migration constraints.

## Current top-level `src/`

```
src/
├── __tests__/      Node --test suites (path-coupled to src files)
├── assets/         Bundled images
├── components/     Module + shared components (common/, pos/)
├── config/         API, business rules, column configuration, POS constants
├── context/        AuthContext, LanguageContext
├── data/           Local master JSON
├── hooks/          useDebounce, useOrdersPagination
├── i18n/           Translation catalog
├── lib/            Supabase clients
├── services/       apiClient, auth, customer, audit, export, settings, templates, logging/
├── styles/         Global and module CSS
├── theme/          MUI theme
├── types/          auth, customer, order, pos, settings, template
├── utils/          Pure helpers incl. errorNormalizer
├── App.tsx, main.tsx, vite-env.d.ts
```

## Target feature-first layout

```
src/features/<feature>/
├── components/
├── hooks/
├── services/
├── schemas/
├── types/
├── utils/
├── constants/
└── index.ts        # public barrel
```

## Placement rules

- New shared presentational components: `src/components/<group>/`.
- New domain feature: `src/features/<feature>/` with a public `index.ts`.
- Page containers: `src/pages/`.
- HTTP plumbing: `src/services/api/` or existing `src/services/apiClient.ts`.
- Logging: `src/services/logging/`.
- Pure helpers: `src/utils/`.

## Migration constraints

- Do not big-bang move working modules. The `node --test` suites read files by fixed path
  (for example `../App.tsx`, `../components/POSModule.tsx`). Moving or renaming a referenced file
  without updating and re-validating the suite introduces failures.
- Every relocation must update all imports, dynamic imports, CSS imports and tests, and must be
  verified against the documented test baseline.
- Case-sensitive renames must be handled via a temporary name on Windows so Git records the change.
