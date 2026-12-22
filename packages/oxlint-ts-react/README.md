# @ladamczyk/qoq-oxlint-ts-react

Oxlint TypeScript + React preset for QoQ

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-ts-react'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough: the preset already holds every layer it builds on.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-ts-react';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-ts-react`](../eslint-v9-ts-react) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts-react))
- **ESLint compatibility, everything this preset includes:** **89.8%** (324 / 361 rules: 186 native, 138 `jsPlugins`, 37 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`

## Notes

- Includes [`@ladamczyk/qoq-oxlint-js`](../oxlint-js), [`@ladamczyk/qoq-oxlint-js-react`](../oxlint-js-react), [`@ladamczyk/qoq-oxlint-ts`](../oxlint-ts).

## Omitted Rules & Why

None of its own. Also omitted, from the presets it includes: [`@ladamczyk/qoq-oxlint-js`](../oxlint-js#omitted-rules--why), [`@ladamczyk/qoq-oxlint-js-react`](../oxlint-js-react#omitted-rules--why), [`@ladamczyk/qoq-oxlint-ts`](../oxlint-ts#omitted-rules--why).
