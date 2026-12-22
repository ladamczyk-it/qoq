# CLAUDE.md

Consumer-facing context and parity tables live in `README.md`.

## Commands

```bash
npm run build --workspace=@ladamczyk/qoq-oxlint-js
npm run oxlint:parity # from repo root — re-check parity against installed oxlint
```

## Internal architecture

Exports `OXLINT_ANALYZED_VERSION`, `OXLINT_RELEASE_URL`, `rules`, `layer`, and `configs`.
Resolves `eslint-plugin-sonarjs` via `createRequire(import.meta.url).resolve(...)` so nested `node_modules` still work.

`mergeLayers` flattens layers into one config; every other preset builds its `configs.base` with it.
