# @ladamczyk/qoq-oxlint-js-jest

Oxlint JavaScript + Jest preset for QoQ (native jest rules)

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-js-jest'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough: the preset already holds every layer it builds on.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-js-jest';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.99.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.99.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.99.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js-jest`](../eslint-v9-js-jest) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-jest))
- **ESLint compatibility, everything this preset includes:** **97.8%** (270 / 276 rules: 129 native, 141 `jsPlugins`, 6 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`

## Notes

- Includes [`@ladamczyk/qoq-oxlint-js`](../oxlint-js).
- 28 / 28 Jest rules enabled by `qoq-eslint-v9-*-jest` are native in oxlint 1.99.0.

## Omitted Rules & Why

Also omitted, from the presets it includes: [`@ladamczyk/qoq-oxlint-js`](../oxlint-js#omitted-rules--why).

| ESLint Rule                               | Why Omitted                                                                                                            | Alternative                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `sonarjs/no-incompatible-assertion-types` | Needs type information, which oxlint 1.99.0 does not give to JS plugins. ESLint enables it only in the `ts-*` presets. | Use lint.engine: "eslint" if you rely on this rule. |
