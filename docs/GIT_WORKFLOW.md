# GIT_WORKFLOW.md - Washdoor Live Project

## Branches

- `main` - stable, deployable.
- `feature/<short-description>` - new work.
- `fix/<short-description>` - bug fixes.
- `refactor/<short-description>` - internal refactors preserving behavior.

## Commit Messages

Use concise imperative summaries with an optional scope:

```
refactor(config): add editorconfig, prettier, path alias
feat(orders): ...
fix(auth): ...
docs(architecture): ...
```

## Pre-Commit

- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- Never commit secrets, `node_modules`, `dist`, `build`, `coverage` or reference project files.
- Stage only intended files.

## Case-Sensitive Renames

On Windows, perform case-only renames via a temporary intermediate name so Git records the change,
then update imports and verify the build.

## Pull Requests

- Describe scope, files changed, verification results and documented exceptions.
- Keep PRs focused; avoid unrelated changes.
- Do not force-push shared branches or bypass review.
