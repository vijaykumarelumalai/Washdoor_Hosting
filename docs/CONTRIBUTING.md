# CONTRIBUTING.md - Washdoor Live Project

## Before You Start

1. Read `AGENTS.md`, `CODING_STANDARDS.md`, `FOLDER_STRUCTURE.md`.
2. Read the relevant `docs/` file for your task.
3. Confirm the change is in scope and preserves existing behavior.

## Workflow

1. Create a focused branch (see `docs/GIT_WORKFLOW.md`).
2. Search for existing components/hooks/services to reuse.
3. Implement incrementally, module by module.
4. Run verification:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

5. Update documentation if contracts or conventions change.
6. Open a pull request describing scope, changes, verification results and any documented exception.

## Code Review Checklist

- [ ] No `any`, suppression directives or disabled rules.
- [ ] Explicit return types on exported functions/hooks.
- [ ] UI, UX, layout, responsive behavior, API and auth contracts unchanged.
- [ ] Existing tests preserved; results reported honestly.
- [ ] No new dependencies unless approved.
- [ ] Docs synchronized.

## Reporting

State exact command outcomes. Separate pre-existing failures from new ones. Never claim a check
passed unless it was executed.
