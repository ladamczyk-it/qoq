# @ladamczyk/qoq-oxlint-js-vitest-rtl

Oxlint JavaScript + Vitest + Testing Library preset for QoQ (via jsPlugins)

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-js-vitest-rtl'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough: the preset already holds every layer it builds on.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-js-vitest-rtl';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.99.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.99.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.99.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js-vitest-rtl`](../eslint-v9-js-vitest-rtl) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-vitest-rtl))
- **ESLint compatibility, everything this preset includes:** **98.0%** (289 / 295 rules: 129 native, 160 `jsPlugins`, 6 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`
- **JS plugin (alpha in oxlint):** `eslint-plugin-testing-library`

## Notes

- Includes [`@ladamczyk/qoq-oxlint-js`](../oxlint-js), [`@ladamczyk/qoq-oxlint-js-vitest`](../oxlint-js-vitest).
- 19 / 19 `testing-library` rules load and execute via `jsPlugins` (100% conformance in oxlint docs).
- Preserves QoQ's intentional disables (`prefer-screen-queries`, `prefer-presence-queries`, `no-container`, `no-node-access`).

## Omitted Rules & Why

Also omitted, from the presets it includes: [`@ladamczyk/qoq-oxlint-js`](../oxlint-js#omitted-rules--why).

None of its own.
