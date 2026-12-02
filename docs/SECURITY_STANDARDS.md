# SECURITY_STANDARDS.md - Washdoor Live Project

## Authentication & Session

- Auth state is provided by `src/context/AuthContext.tsx`; credentials and tokens flow through
  `src/services/authService.ts` and `src/services/apiClient.ts`.
- Access token storage key: `washdoor_auth_access_token`; user profile key: `washdoor_auth_user`.
- Token refresh via `/auth/refresh-token`; unauthorized responses are surfaced through the
  registered unauthorized handler. Do not change session behavior during refactoring.

## Secrets

- Only public/anon keys may be used in the frontend (`VITE_SUPABASE_ANON_KEY` /
  `REACT_APP_SUPABASE_ANON_KEY`). Never commit service-role keys, JWT secrets, passwords or database
  credentials.
- Environment values are read at build time. See `docs/ENVIRONMENT_CONFIGURATION.md`.

## Logging & PII

- Route logs through `src/services/logging/loggingService.ts`.
- `src/utils/errorNormalizer.ts` redacts sensitive keys (password, token, authorization, api key,
  cookie, session) recursively.
- Never log raw tokens, passwords or sensitive customer data.

## UI Boundaries

- Presentation components must not query the database directly. Route through services.
- The ESLint configuration blocks Supabase imports inside `src/features/**` and `src/pages/**`.
- The single legacy exception (`src/components/OrdersTable.tsx`) is documented; do not add new ones.

## Input Validation

- Reuse `src/utils/validation.ts` and existing validation patterns.
- Preserve existing validation messages and behavior.

## Prohibited

Hardcoded credentials, secrets in source, disabling security checks, exposing backend error details
to users, and altering authentication/authorization flows.
