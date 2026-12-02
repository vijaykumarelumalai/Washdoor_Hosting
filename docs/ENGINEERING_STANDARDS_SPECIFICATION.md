# ENGINEERING_STANDARDS_SPECIFICATION.md - Washdoor Live Project

This specification defines the enforceable engineering bar for the Washdoor Live Project and is
referenced by `AGENTS.md` and `CODING_STANDARDS.md`.

## 1. Mandatory Directive

This document sets the mandatory engineering standards, TypeScript strictness, React component
patterns, architectural conventions, and quality benchmarks for the Washdoor Live Project. Every
developer and AI agent contributing to this repository must strictly follow these rules. All future
implementations must preserve existing application functionality, UI, UX, layouts, alignments,
responsive behavior and integration contracts unless the user explicitly requests a change. Before
making code modifications, every developer and AI agent must read AGENTS.md, CODING_STANDARDS.md and
FOLDER_STRUCTURE.md. Implement only the requested scope. Do not perform unrelated changes or
introduce unnecessary features.

## 2. Quality Pillars

| Pillar | Requirement |
| :----- | :---------- |
| Type safety | Zero explicit `any`; explicit return types; strict-compatible new code |
| Architecture | Layered flow; features via barrels; services own backend access |
| React | Rules of Hooks; sensible component size; preserved behavior |
| Tooling | EditorConfig, Prettier, ESLint flat config, `@/` alias |
| Verification | 0 lint errors, successful typecheck/build, honest test reporting |
| Documentation | Governance and `docs/` kept synchronized |

## 3. Actor Responsibilities

- Developers: follow the workflow, run verification, report honestly.
- AI agents: read governance first, reuse, preserve behavior, verify, report exceptions.
- Reviewers: enforce the checklist; reject suppressions used to bypass failures.

## 4. Enforcement

| Concern | Enforced by |
| :------ | :---------- |
| No explicit `any` | ESLint `@typescript-eslint/no-explicit-any: error` |
| No debugger | ESLint `no-debugger: error` |
| Hooks rules | ESLint `react-hooks/*` (tracked warnings) |
| UI/DB boundary | ESLint `no-restricted-imports` for `src/features/**`, `src/pages/**` |
| Formatting | Prettier + EditorConfig + VS Code settings |
| Type debt tracking | `npm run typecheck:strict` (`tsconfig.strict.json`, not in build) |

## 5. Documented Exceptions

Legacy constraints that currently prevent full enforcement are recorded in
`docs/REFACTORING_IMPLEMENTATION_REPORT.md`, including `noCheck`, oversized components, hook-rule
warnings, path-coupled tests and the single legacy Supabase-in-component import. These are tracked
debt, not licensed violations for new code.
