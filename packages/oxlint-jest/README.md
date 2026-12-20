# @ladamczyk/qoq-oxlint-jest

Oxlint Jest delta layer for QoQ (100% native jest rules)

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js-jest`](../eslint-v9-js-jest) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-jest)), [`@ladamczyk/qoq-eslint-v9-ts-jest`](../eslint-v9-ts-jest) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts-jest))
- **ESLint compatibility:** **100.0%** (40 / 40 delta rules: 28 native `jest/*`, 12 `sonarjs/*` via `qoq-oxlint-js` `jsPlugins`, 0 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`

## Notes

- 28 / 28 Jest rules enabled by `qoq-eslint-v9-*-jest` are native in oxlint 1.98.0.

## Omitted Rules & Why

None for this layer — 100% of this layer's ESLint rules are covered.
