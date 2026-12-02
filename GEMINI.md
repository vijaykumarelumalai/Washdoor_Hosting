# Gemini / Antigravity Instructions - Washdoor Live Project

This repository uses [`AGENTS.md`](./AGENTS.md) as the **single canonical instruction manual**.

## Mandatory Protocol

Before making changes:

1. Read [`AGENTS.md`](./AGENTS.md), [`CODING_STANDARDS.md`](./CODING_STANDARDS.md), and [`FOLDER_STRUCTURE.md`](./FOLDER_STRUCTURE.md).
2. Consult relevant `docs/` files for architecture, API, security, testing, and component guidelines.
3. Preserve existing UI, UX, layouts, behavior, integrations and contracts unless explicitly requested to change them.
4. Enforce zero `any`, explicit return types, and `@/` alias for new imports where practical.
5. Do not introduce new dependencies without explicit approval.
6. Verify with `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` when applicable.

See also: `.agents/rules/coding_standards.md`.
