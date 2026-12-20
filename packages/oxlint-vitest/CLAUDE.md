# CLAUDE.md

Consumer-facing context and parity tables live in `AGENTS.md` and `README.md`.

## Commands

```bash
npm run build --workspace=@ladamczyk/qoq-oxlint-vitest
npm run oxlint:parity # from repo root — re-check parity against installed oxlint
```

## Internal architecture

Exports `OXLINT_ANALYZED_VERSION`, `OXLINT_RELEASE_URL`, `rules`, `layer`, and `configs`.
