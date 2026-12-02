# CODING_STANDARDS.md - Washdoor Live Project

> This document sets the mandatory engineering standards, TypeScript strictness, React component
> patterns, architectural conventions, and quality benchmarks for the Washdoor Live Project.
>
> Every developer and AI agent contributing to this repository must strictly follow these rules.
>
> All future implementations must preserve existing application functionality, UI, UX, layouts,
> alignments, responsive behavior and integration contracts unless the user explicitly requests a
> change.
>
> Before making code modifications, every developer and AI agent must read AGENTS.md,
> CODING_STANDARDS.md and FOLDER_STRUCTURE.md.
>
> Implement only the requested scope. Do not perform unrelated changes or introduce unnecessary
> features.

---

## 1. TypeScript Strict Rules

- `tsconfig.json` declares `"strict": true`. New code must compile under strict mode without
  suppression directives.
- **Zero explicit `any`.** Use `unknown` plus type guards, interfaces, generics or existing validators
  in `src/utils/validation.ts`.
- Never use `@ts-ignore` or `@ts-expect-error` to hide errors.
- Avoid unsafe type assertions and unjustified non-null assertions (`!`). Use optional chaining and
  nullish coalescing.
- Give explicit return types to exported functions, services, utilities and custom hooks.
- Use `interface` for object contracts and component props; use `type` for unions and aliases.
- Use `import type` for type-only imports.
- The project currently keeps `"noCheck": true` in `tsconfig.json` while legacy source is migrated.
  `npm run typecheck:strict` (using `tsconfig.strict.json`) reports the outstanding legacy debt and is
  the migration tracker. See `docs/REFACTORING_IMPLEMENTATION_REPORT.md` for the exact baseline and
  rationale. Do not remove `noCheck` while it would break the build; reduce the debt module by module.

## 2. Naming Conventions

| Category                | Convention                       | Example                     |
| :---------------------- | :------------------------------- | :-------------------------- |
| React components        | PascalCase                       | `OrderDetails.tsx`          |
| React pages             | PascalCase                       | `OrdersPage.tsx`            |
| Custom hooks            | camelCase with `use` prefix      | `useOrders.ts`              |
| API files               | camelCase with `Api` suffix      | `ordersApi.ts`              |
| Services                | camelCase with `Service` suffix  | `authService.ts`            |
| Validation schemas      | camelCase with `Schema` suffix   | `orderSchema.ts`            |
| Interfaces              | PascalCase                       | `OrderDetailsProps`         |
| Type files              | camelCase.types.ts               | `order.types.ts`            |
| Variables / functions   | camelCase                        | `selectedOrder`             |
| Constants               | UPPER_SNAKE_CASE                 | `MAX_RETRY_COUNT`           |
| Boolean variables       | `is` / `has` / `can` prefix      | `isLoading`                 |
| Event handler functions | `handle` prefix                  | `handleSubmit`              |
| Event handler props     | `on` prefix                      | `onSubmit`                  |
| Feature folders         | lowercase or kebab-case          | `orders`, `garment-inspection` |
| Barrel exports          | `index.ts`                       | `index.ts`                  |

Do not rename externally consumed API properties, database columns, route URLs, storage keys or
other public contracts. Handle case-sensitive renames for Windows, Git and Linux deployment.

## 3. React Component Structure

Follow this internal order in every component file:

1. External React and third-party imports.
2. Shared components and common imports.
3. Feature-specific imports.
4. Type and interface imports (`import type`).
5. Props interfaces (`ComponentNameProps`).
6. Component declaration.
7. Context and custom hooks.
8. Local state declarations.
9. Derived values and memoized computations.
10. Event handler functions.
11. Effects and lifecycle synchronization.
12. Conditional rendering and early returns.
13. JSX return.
14. Component exports.

Target a maximum of 150 lines per component file. Components exceeding 200 lines should be split
into focused subcomponents **only where this can be done without changing DOM structure, MUI
hierarchy, CSS selectors, keys, state ownership, event propagation, focus or mount behavior**.
Document any exception in `docs/REFACTORING_IMPLEMENTATION_REPORT.md`.

## 4. Hooks Usage Guidelines

- Follow the Rules of Hooks; never call hooks conditionally.
- Maintain correct dependency arrays; never suppress `react-hooks/exhaustive-deps`.
- Extract complex state handling and API orchestration into reusable custom hooks.
- Use `useMemo` and `useCallback` only when justified.
- Preserve existing state initialization, update behavior, API call timing, caching and synchronization.
- Do not introduce new caching, debouncing, retry or refresh behavior.

The current lint baseline records legacy hook-rule warnings. These are tracked debt; do not add new
violations.

## 5. Props and Interface Conventions

- Use explicitly named props interfaces following `ComponentNameProps`.
- Destructure props in component parameters; define optional properties correctly.
- Use `React.ReactNode` for children.
- Extend native HTML or Material UI prop types for base components where appropriate.
- Avoid duplicate interfaces and complex inline prop definitions.
- Preserve existing prop contracts, defaults and behavior.

## 6. Imports and Exports

- Group imports: external, shared, feature, then type-only.
- Use the `@/` alias (configured in `tsconfig.json` and `vite.config.ts`) instead of deep relative
  paths in new code.
- Use feature-level barrel exports (`index.ts`) as public boundaries.
- Remove unused imports and prevent circular dependencies.
- Preserve existing default and named export compatibility where required.

## 7. Error Handling and Logging

- Use properly typed error objects. Handle async exceptions safely; avoid unhandled rejections.
- Use `src/utils/errorNormalizer.ts` to normalize unknown errors and redact sensitive data.
- Route application logging through `src/services/logging/loggingService.ts`; do not add raw
  `console.log` to application code.
- Reuse `src/services/apiClient.ts` for HTTP traffic and preserve existing error messages, toast
  behavior and recovery actions.
- Do not introduce new error dialogs, retry buttons or visual error states as part of a refactor.
- Never expose passwords, tokens, API keys or sensitive customer data in logs.

## 8. Prohibited Practices

Explicit `any`, unsafe casts, unjustified non-null assertions, suppression directives, disabling
ESLint rules to bypass failures, hardcoded credentials or personal data, direct state mutation,
conditional hooks, duplicate business logic, circular dependencies, direct database calls from
presentation components, unnecessary dependencies, framework upgrades, copying reference environment
files, and unrelated feature development are all prohibited.

## 9. Verification Checklist

- [ ] `npm run lint` reports 0 errors.
- [ ] `npm run typecheck` succeeds; no new `any` introduced.
- [ ] `npm test` results compared with the documented baseline; no new failures.
- [ ] `npm run build` succeeds.
- [ ] UI, UX, layout, responsive behavior, API and auth behavior unchanged.
