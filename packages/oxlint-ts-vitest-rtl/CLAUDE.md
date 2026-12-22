# CLAUDE.md

Consumer-facing context lives in `README.md`.

## Commands

```bash
npm run build --workspace=@ladamczyk/qoq-oxlint-ts-vitest-rtl
npm run oxlint:parity # from repo root — re-check parity against installed oxlint
```

## Internal architecture

A composition: `configs.base` merges the layers of the packages it depends on with `mergeLayers`. It adds no rules, so it has no `parity.json`.
