# TESTING_STANDARDS.md - Washdoor Live Project

## Test Framework (verified)

- Runner: Node.js built-in test runner via `npm test`
  (`node --test src/__tests__/*.node.test.ts`).
- Suites live in `src/__tests__/` and are source-coupled: many read files by fixed path (for example
  `../App.tsx`, `../components/POSModule.tsx`) and assert on content, or import services directly.

## Commands

```bash
npm test          # node --test src/__tests__/*.node.test.ts
npm run typecheck # tsc --noEmit (legacy, noCheck)
npm run lint      # eslint .
npm run build     # tsc --noEmit && vite build
```

## Recorded Baseline (pre-refactor)

- Total tests: 174
- Passing: 166
- Failing: 8 (pre-existing, source-coupling assertions such as sidebar/column expectations)

Never weaken, delete or rewrite tests to force a pass. Report pre-existing failures separately from
newly introduced failures.

## Rules for Refactoring

1. Do not move or rename a file referenced by a test without updating that test and re-validating.
2. Preserve existing tests and their assertions.
3. When adding tests for new utilities (for example `errorNormalizer`, `loggingService`), place them
   in `src/__tests__/*.node.test.ts` and keep them dependency-free where possible.
4. Document any new failures precisely with file and assertion.

## Future Direction

As modules migrate under `src/features/`, migrate corresponding tests to import through feature
public APIs instead of reading source text, one module at a time, without reducing coverage.
