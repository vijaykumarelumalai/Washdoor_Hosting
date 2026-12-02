# ENVIRONMENT_CONFIGURATION.md - Washdoor Live Project

## Environment Files

| File | Purpose | Committed |
| :--- | :------ | :-------- |
| `.env.example` | Template with variable names and placeholders | Yes |
| `.env.development` | Development values | Team-managed |
| `.env.production` | Production values | Team-managed |
| `.env` / `.env.local` | Local overrides (may hold secrets) | Not committed |

Never commit real secrets. Only public/anon keys belong in frontend env files.

## Variables (names only)

| Variable | Consumer | Notes |
| :------- | :------- | :---- |
| `VITE_SUPABASE_URL` | `src/lib/supabaseClient.ts` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase client | Public anon key |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase client (fallback) | Optional |
| `REACT_APP_SUPABASE_URL` | Vite `define` fallback | Legacy compatibility |
| `REACT_APP_SUPABASE_ANON_KEY` | Vite `define` fallback | Legacy compatibility |
| `VITE_API_BASE_URL` | `src/config/apiConfig.ts` | Spring Boot API base, default `/api/v1` |

## Build-time Definitions

`vite.config.ts` maps `REACT_APP_SUPABASE_*` to `process.env.*` via `define` for compatibility with
existing code paths.

## Dev Proxy

`vite.config.ts` proxies `/api` to `http://localhost:8080` during dev and preview.

## Rules

- Do not copy reference-project environment files.
- Do not change variable names or resolution order during refactoring.
- Do not print environment values in logs.
