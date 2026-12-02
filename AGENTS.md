# AGENTS.md - Canonical AI & Developer Instruction Protocol

## Project: Washdoor Live Project (Laundry & Dry Clean CRM/POS)

> This is the single canonical instruction manual for every automated AI coding agent
> (opencode, Claude Code, Gemini, Cursor, GitHub Copilot, Antigravity) and human engineer
> working on the Washdoor Live Project.

---

## 1. Mandatory Directive

This document sets the mandatory engineering standards, TypeScript strictness, React component
patterns, architectural conventions, and quality benchmarks for the Washdoor Live Project.

Every developer and AI agent contributing to this repository must strictly follow these rules.

All future implementations must preserve existing application functionality, UI, UX, layouts,
alignments, responsive behavior and integration contracts unless the user explicitly requests a
change.

Before making code modifications, every developer and AI agent must read AGENTS.md,
CODING_STANDARDS.md and FOLDER_STRUCTURE.md.

Implement only the requested scope. Do not perform unrelated changes or introduce unnecessary
features.

---

## 2. Non-Negotiable Operating Principles

1. **Read before you write.** Read this file, `CODING_STANDARDS.md`, `FOLDER_STRUCTURE.md` and the
   relevant documents in `docs/` before changing code.
2. **Preserve behavior.** Do not change UI, UX, layouts, alignments, spacing, colors, typography,
   responsive behavior, routes, business logic, API contracts, authentication or database behavior
   unless explicitly requested.
3. **Zero `any` tolerance.** Never introduce `any`, `@ts-ignore`, `@ts-expect-error`, unsafe casts or
   unnecessary non-null assertions.
4. **Reuse before you build.** Search `src/components/`, `src/hooks/`, `src/services/`, `src/utils/`
   and `src/config/` before creating anything new.
5. **No new dependencies without explicit request.** The existing stack is sufficient.
6. **Keep the backend untouched.** Spring Boot integrations and Supabase connectivity are production
   contracts. Do not migrate, replace or alter them as part of a refactor.
7. **Verify honestly.** Run the full verification pipeline and report exact results. Never claim a
   check passed unless it was executed.
8. **Document exceptions.** When an architectural ideal conflicts with working functionality,
   preserve functionality and record the exception in `docs/REFACTORING_IMPLEMENTATION_REPORT.md`.

---

## 3. Technology Stack (verified from package.json)

| Layer            | Technology                                   |
| :--------------- | :------------------------------------------- |
| UI runtime       | React 18.3 + react-dom 18.3                   |
| Language         | TypeScript 6.0.3                              |
| Build tool       | Vite 5.4 + @vitejs/plugin-react               |
| Component library| Material UI 9 (`@mui/material`, `@mui/x-data-grid`, `@mui/icons-material`) |
| Data / backend   | Supabase JS 2.118 and an existing Spring Boot REST API |
| Barcode          | `@zxing/browser`, `@zxing/library`, `jsbarcode` |
| Export           | `jspdf`, `xlsx`                               |
| Linting          | ESLint 10 (flat config) + typescript-eslint   |
| Tests            | Node.js built-in test runner (`node --test`)  |
| Styling          | CSS modules-in-files under `src/styles/` + MUI theme under `src/theme/` |

---

## 4. Application Modules (verified from `src/`)

- Authentication / Login (`src/components/LoginScreen.tsx`, `src/context/AuthContext.tsx`, `src/services/authService.ts`)
- Dashboard (`src/components/DashboardModule.tsx`)
- Orders & POS, legacy (`src/components/POSModule.tsx`, `src/components/pos/*`)
- Orders v2 (`src/components/OrdersV2*.tsx`)
- Customers (`src/components/CustomerManagement.tsx`, `CustomerMUI.tsx`, `Customer360Panel.tsx`, `CustomerForm.tsx`)
- Garment inspection (`src/components/GarmentInspectionSection.tsx`)
- Staff master (`src/components/StaffMasterManager.tsx`, `StaffSearchDropdown.tsx`)
- Reports & Analytics (`src/components/ReportsModule.tsx`)
- Audit log (`src/components/AuditLogModule.tsx`)
- Settings / Account / Templates (`src/components/SettingsModule.tsx`, `TemplateManagementSection.tsx`)
- Payments (QR / UPI) (`src/components/UPIPaymentQRDialog.tsx`, `src/components/pos/QRPaymentDialog.tsx`)
- Thermal receipt (`src/components/ThermalReceiptModal.tsx`)

Legacy `Orders & POS` and `Orders v2` must remain independently functional.

---

## 5. Architectural Layers

```
Page / Route Container
        |
Feature Component
        |
Custom Hook
        |
Feature API Service  (ordersApi / customersApi / authService ...)
        |
Existing HTTP client (services/apiClient.ts) or Supabase client (lib/supabase)
        |
Existing Backend (Spring Boot REST) or Supabase (prototype database)
```

- Presentation components must not perform raw network or database access.
- The **new** enterprise layers (`src/features/**`, `src/pages/**`) must never import Supabase
  directly; route through a service. The ESLint boundary rule enforces this for those layers.
- Transitional legacy components are being migrated gradually. Do not regress them.

See `FOLDER_STRUCTURE.md` and `docs/ARCHITECTURE.md` for the full target structure and migration status.

---

## 6. Engineering Documentation Index

| Topic                         | Location                                        |
| :---------------------------- | :---------------------------------------------- |
| Coding standards              | `CODING_STANDARDS.md`                           |
| Folder structure              | `FOLDER_STRUCTURE.md`                           |
| Architecture & data flow      | `docs/ARCHITECTURE.md`                          |
| Component guidelines          | `docs/COMPONENT_GUIDELINES.md`                  |
| API integration               | `docs/API_INTEGRATION.md`                       |
| Error handling                | `docs/ERROR_HANDLING.md`                        |
| State management              | `docs/STATE_MANAGEMENT.md`                      |
| Security standards            | `docs/SECURITY_STANDARDS.md`                    |
| Testing standards             | `docs/TESTING_STANDARDS.md`                     |
| Performance guidelines        | `docs/PERFORMANCE_GUIDELINES.md`                |
| Environment configuration    | `docs/ENVIRONMENT_CONFIGURATION.md`             |
| Contributing                  | `docs/CONTRIBUTING.md`                          |
| Git workflow                  | `docs/GIT_WORKFLOW.md`                          |
| Enterprise standards spec     | `docs/ENGINEERING_STANDARDS_SPECIFICATION.md`   |
| Refactoring report & exceptions | `docs/REFACTORING_IMPLEMENTATION_REPORT.md`   |

---

## 7. Mandatory Verification Pipeline

Check the available scripts in `package.json` before running anything. The canonical commands are:

```bash
npm run lint        # ESLint - must report 0 errors
npm run typecheck   # tsc --noEmit (project config)
npm test            # node --test src/__tests__/*.node.test.ts
npm run build       # tsc --noEmit && vite build
```

- `npm run lint` must remain at **0 errors**. Warnings are tracked technical debt.
- `npm run build` must succeed.
- Tests: record pass/fail counts. Some legacy source-coupling tests were failing before this
  standard was introduced; never weaken or delete tests to force a pass. Report pre-existing failures
  separately from newly introduced ones.
- `npm run typecheck:strict` runs `tsconfig.strict.json` (`noCheck: false`) and is the migration
  tracker for full strict-mode adoption. It is **not** part of the build while legacy debt remains.

---

## 8. Compliance Checklist

Pre-implementation:

- [ ] Read `AGENTS.md`, `CODING_STANDARDS.md`, `FOLDER_STRUCTURE.md` and the relevant `docs/` file.
- [ ] Searched for existing components/hooks/services to reuse.
- [ ] Confirmed no new dependency is required.
- [ ] Confirmed the change preserves UI, UX, business logic and API contracts.

Post-implementation:

- [ ] Zero explicit `any`; explicit return types on exported functions and hooks.
- [ ] Imports grouped and using `@/` alias where appropriate; no circular dependencies.
- [ ] Async states (loading, empty, error, success) handled as before.
- [ ] `npm run lint` has 0 errors; `npm run build` succeeds.
- [ ] Tests run and results reported honestly.
- [ ] Documentation updated if contracts or conventions changed.

---

## 9. Tool-Specific Entry Points

All tool files defer to this `AGENTS.md` as the single source of truth:

| Tool                | File                                    |
| :------------------ | :-------------------------------------- |
| Universal agents    | `AGENTS.md`                             |
| Claude Code         | `CLAUDE.md`                             |
| Gemini / Antigravity| `GEMINI.md`, `.agents/rules/coding_standards.md` |
| Cursor IDE          | `.cursorrules`                          |
| GitHub Copilot      | `.github/copilot-instructions.md`       |
