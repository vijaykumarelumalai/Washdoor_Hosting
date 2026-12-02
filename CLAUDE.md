# Claude Code Instructions - Washdoor Live Project

This repository uses [`AGENTS.md`](./AGENTS.md) as the **single canonical instruction manual** for all AI coding agents.

## Mandatory Protocol

Before modifying or creating code, you must:

1. Read [`AGENTS.md`](./AGENTS.md), [`CODING_STANDARDS.md`](./CODING_STANDARDS.md), and [`FOLDER_STRUCTURE.md`](./FOLDER_STRUCTURE.md).
2. Read relevant documents under [`docs/`](./docs/) for the task domain.
3. Reuse existing components, hooks, services, and utilities before creating new ones.
4. Preserve existing UI, UX, layout, behavior, business logic, API contracts, authentication and database integrations.
5. Enforce zero `any`; explicit return types for exported functions and hooks.
6. Route logs through `src/services/logging/loggingService.ts` and errors through `src/utils/errorNormalizer.ts` when applicable.
7. Do not add new dependencies unless explicitly requested.

## Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Report exact command results and any pre-existing failures separately from new issues.
