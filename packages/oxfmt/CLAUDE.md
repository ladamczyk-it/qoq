# CLAUDE.md

Consumer-facing context (config values) lives in `README.md`.

## Commands

```bash
npm run build --workspace=@ladamczyk/qoq-oxfmt
npm test # from the repo root — no per-package test script
```

## Internal architecture

TypeScript config package matching `@ladamczyk/qoq-knip`: `src/index.ts` exports the oxfmt preset
as default, and Rolldown compiles it to `lib/index.mjs` (ESM) and `lib/index.cjs` (CommonJS,
`exports: 'default'` so `require` gives the plain object). `rolldown-plugin-dts` writes
`lib/index.d.ts`; `tsc --noEmit` only type-checks.

oxfmt silently ignores unknown options, so a passing check proves nothing about the config: assert new
options through formatted output.
