# @ladamczyk/qoq-oxlint-rtl

Oxlint Testing Library / RTL delta layer for QoQ (via jsPlugins)

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js-jest-rtl`](../eslint-v9-js-jest-rtl) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-jest-rtl)), [`@ladamczyk/qoq-eslint-v9-ts-jest-rtl`](../eslint-v9-ts-jest-rtl) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts-jest-rtl)), [`@ladamczyk/qoq-eslint-v9-js-vitest-rtl`](../eslint-v9-js-vitest-rtl) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-vitest-rtl)), [`@ladamczyk/qoq-eslint-v9-ts-vitest-rtl`](../eslint-v9-ts-vitest-rtl) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts-vitest-rtl))
- **ESLint compatibility:** **100.0%** (19 / 19 delta rules: 0 native, 19 `jsPlugins`, 0 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`
- **JS plugin (alpha in oxlint):** `eslint-plugin-testing-library`

## Notes

- 19 / 19 `testing-library` rules load and execute via `jsPlugins` (100% conformance in oxlint docs).
- Preserves QoQ's intentional disables (`prefer-screen-queries`, `prefer-presence-queries`, `no-container`, `no-node-access`).

## Omitted Rules & Why

None for this layer — 100% of this layer's ESLint rules are covered.
