# GitHub Copilot Instructions - Washdoor Live Project

This project enforces the standards in [`AGENTS.md`](../AGENTS.md).

## Mandatory Protocol

Before generating or modifying code:

1. Read `AGENTS.md`, `CODING_STANDARDS.md`, `FOLDER_STRUCTURE.md` and relevant standards in `docs/`.
2. Reuse existing components, hooks, services and utilities in `src/` instead of creating duplicates.
3. Enforce zero `any` in TypeScript and explicit return types for exported functions/hooks.
4. Preserve existing UI, UX, layouts, business logic, auth, API and Supabase contracts.
5. Do not import Supabase directly inside presentation components; route through services.
6. Do not introduce new dependencies without explicit request.

## Verification Pipeline

- `npm run lint` (0 errors)
- `npm run typecheck`
- `npm test`
- `npm run build`

Report results and any documented exceptions accurately.
