# Clean Code & Engineering Standards Rule

Whenever reading, writing, refactoring or generating code in this project, the AI agent MUST strictly comply with the canonical protocol in [`AGENTS.md`](../../AGENTS.md).

## Core Directives

1. **Canonical Source:** `AGENTS.md` is the single source of truth for all coding agents.
2. **Read Documentation First:** Check `CODING_STANDARDS.md`, `FOLDER_STRUCTURE.md` and the relevant files in `docs/` before editing code.
3. **Preserve Behavior:** Do not change UI, UX, layouts, business logic, API contracts, authentication or database behavior unless explicitly requested.
4. **Zero `any` Policy:** Use `unknown`, interfaces, generics and type guards instead.
5. **Layered Architecture:** Presentation components must not perform direct database or network access.
6. **Verification Required:** Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` and report results honestly.
