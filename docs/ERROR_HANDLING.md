# ERROR_HANDLING.md - Washdoor Live Project

## Error Normalization

- Use `src/utils/errorNormalizer.ts`:
  - `normalizeError(unknown): NormalizedError`
  - `redactSensitive(unknown)` and `isPlainObject(unknown)`
- `NormalizedError` carries `name`, `message`, optional `code`, `status`, `stack`.

## Logging

- Use `src/services/logging/loggingService.ts`:
  - `loggingService.forContext('Module').error(...)`, `.warn`, `.info`, `.debug`.
  - Levels are environment-gated (in production only `warn` and `error` are emitted).
  - Sensitive keys are redacted; `Error` arguments are normalized.
- Do not add raw `console.log` to application code.

## HTTP Errors

- `src/services/apiClient.ts` throws a typed `ApiError` with `status`, `data`, `userMessage`.
- Preserve existing user-facing messages and toast behavior; never expose backend internals.

## UI Error States

- Existing `ErrorState`, `EmptyState`, loading and toast patterns are preserved.
- Do not introduce new error dialogs or retry buttons during refactoring unless explicitly approved.

## Async Safety

- Await or catch async operations; avoid unhandled promise rejections.
- The root `ErrorBoundary` in `src/main.tsx` logs through the logging service and offers reload and
  cache-reset recovery, unchanged otherwise.

## Rules

- No `any` in catch handling; treat caught values as `unknown` and normalize.
- Preserve all existing error messages and recovery actions.
