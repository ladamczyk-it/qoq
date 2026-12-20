# CLAUDE.md

Consumer-facing context (exported config, plugins) lives in `AGENTS.md`.

Blank-line rules are off (`null` in `rules`); property order stays enforced.

## Commands

```bash
npm run build # Rolldown → ./lib
npm test      # from the repo root — no per-package test script
```

## Internal architecture

Single source file `src/index.ts` that exports `baseConfig` — a plain Stylelint config object composed from `extends` (standard + clean-order) and three plugins (file-max-lines, high-performance-animation, no-unsupported-browser-features). The `order/properties-order` override is built at import time from clean-order's `propertyGroups`; there is no other logic.
