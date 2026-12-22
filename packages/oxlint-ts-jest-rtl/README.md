# @ladamczyk/qoq-oxlint-ts-jest-rtl

Oxlint TypeScript + Jest + Testing Library preset for QoQ

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-ts-jest-rtl'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough: the preset already holds every layer it builds on.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-ts-jest-rtl';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-ts-jest-rtl`](../eslint-v9-ts-jest-rtl) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts-jest-rtl))
- **ESLint compatibility, everything this preset includes:** **97.9%** (332 / 339 rules: 173 native, 159 `jsPlugins`, 7 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`

## Notes

- Includes [`@ladamczyk/qoq-oxlint-js`](../oxlint-js), [`@ladamczyk/qoq-oxlint-js-jest`](../oxlint-js-jest), [`@ladamczyk/qoq-oxlint-js-jest-rtl`](../oxlint-js-jest-rtl), [`@ladamczyk/qoq-oxlint-ts`](../oxlint-ts).
- Turns `typescript/no-unsafe-argument` and `typescript/no-unsafe-member-access` off, as the ESLint test presets do.

## Omitted Rules & Why

None of its own. Also omitted, from the presets it includes: [`@ladamczyk/qoq-oxlint-js`](../oxlint-js#omitted-rules--why), [`@ladamczyk/qoq-oxlint-js-jest`](../oxlint-js-jest#omitted-rules--why), [`@ladamczyk/qoq-oxlint-ts`](../oxlint-ts#omitted-rules--why).
