# CODING_STANDARDS.md (Engineering Reference) - Washdoor Live Project

This document is the detailed engineering companion to the canonical root
[`CODING_STANDARDS.md`](../CODING_STANDARDS.md).

## TypeScript

- `strict: true` is set in `tsconfig.json`; zero explicit `any` in new code.
- Use `unknown` and type guards, named interfaces, `import type`, and explicit return types.
- `noCheck: true` remains on the legacy tree; `npm run typecheck:strict` is the migration tracker.
  See `docs/REFACTORING_IMPLEMENTATION_REPORT.md` for the measured baseline.

## Components

- PascalCase component files and props interfaces (`<Name>Props`).
- Standard internal order: imports, props interface, declaration, hooks, state, derived values,
  handlers, effects, early returns, JSX, exports.
- Target 150 lines per component; split at 200 lines only when DOM/MUI/CSS/state behavior is
  provably preserved.
- Preserve MUI hierarchy, CSS class names, keys, focus behavior and responsive breakpoints.

## Hooks

- Rules of Hooks always; correct dependency arrays; no suppression comments.
- Extract API orchestration from presentation via custom hooks.
- Do not add new caching, debouncing, retry or refresh behavior.

## Naming

See the root `CODING_STANDARDS.md` table. Do not rename public API fields, database columns,
routes or storage keys.

## Error handling and logging

- Normalize with `src/utils/errorNormalizer.ts`; log via
  `src/services/logging/loggingService.ts`.
- Preserve existing user-facing error messages and toast behavior.

## Prohibited

`any`, unsafe casts, suppression directives, disabled rules to force passes, hardcoded secrets,
direct state mutation, conditional hooks, duplicate logic, circular dependencies, direct DB calls
in UI, new dependencies without approval, unrelated changes.
