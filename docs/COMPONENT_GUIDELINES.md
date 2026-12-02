# COMPONENT_GUIDELINES.md - Washdoor Live Project

## Component Categories

| Category | Location | Rule |
| :------- | :------- | :--- |
| Shared UI atoms | `src/components/common/` | Domain-agnostic, props-driven |
| POS subcomponents | `src/components/pos/` | POS-domain, imported by `POSModule.tsx` |
| Feature modules | `src/components/*.tsx` | Domain screens; refactor via `src/features/*` |
| Future shared groups | `src/components/{ui,forms,layout,feedback,data-display}/` | Only when real shared components are migrated |

## Structure

Every component follows: imports -> props interface -> declaration -> hooks -> state -> derived
values -> handlers -> effects -> early returns -> JSX -> export.

## Props

- Name interfaces `<ComponentName>Props`.
- Destructure with defaults; type callbacks precisely; use `React.ReactNode` for children.
- Extend native/MUI prop types for base components.

## Preservation Rules When Refactoring

When extracting a component, preserve DOM structure, MUI component hierarchy, CSS selectors,
component keys, state ownership, event propagation, focus behavior, mount behavior and render
conditions. Do not split components solely to satisfy a line count.

## Styling

- Preserve the existing `src/styles/*.css` classes and `src/theme/theme.ts` configuration.
- Reuse existing design tokens/classes; do not introduce visual changes.
- Support light and dark themes exactly as today.

## Accessibility & Responsiveness

- Keep existing `aria-*` attributes, `title` tooltips and keyboard handlers.
- Preserve breakpoints (mobile <= 768px; tablet; desktop) and responsive behavior.

## Component Size Debt

Several legacy components exceed the target size (for example `POSModule.tsx`,
`OrdersV2List.tsx`). Full decomposition is staged and tracked in
`docs/REFACTORING_IMPLEMENTATION_REPORT.md`. Do not split unless behavior is provably preserved.
