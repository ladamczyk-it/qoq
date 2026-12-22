# CLAUDE.md

Consumer-facing context and parity tables live in `README.md`.

## Commands

```bash
npm run build --workspace=@ladamczyk/qoq-oxlint-js-vitest-rtl
npm run oxlint:parity # from repo root — re-check parity against installed oxlint
```

## Internal architecture

Exports `OXLINT_ANALYZED_VERSION`, `OXLINT_RELEASE_URL`, `rules`, `layer` (only what this package adds) and `configs.base` (its parent layers and `layer`, merged with `mergeLayers`).
