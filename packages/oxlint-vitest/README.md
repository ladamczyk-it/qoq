# @ladamczyk/qoq-oxlint-vitest

Oxlint Vitest delta layer for QoQ (100% native vitest rules)

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js-vitest`](../eslint-v9-js-vitest) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-vitest)), [`@ladamczyk/qoq-eslint-v9-ts-vitest`](../eslint-v9-ts-vitest) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts-vitest))
- **ESLint compatibility:** **100.0%** (40 / 40 delta rules: 28 native `vitest/*`, 12 `sonarjs/*` via `qoq-oxlint-js` `jsPlugins`, 0 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`

## Notes

- 28 / 28 Vitest rules enabled by `qoq-eslint-v9-*-vitest` are native in oxlint 1.98.0.
- `settings.vitest.typecheck: true` is hoisted to root only when combined with `@ladamczyk/qoq-oxlint-ts`.

## Omitted Rules & Why

None for this layer — 100% of this layer's ESLint rules are covered.
