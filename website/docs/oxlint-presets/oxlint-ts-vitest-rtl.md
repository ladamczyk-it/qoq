---
sidebar_position: 12
sidebar_label: qoq-oxlint-ts-vitest-rtl
title: qoq-oxlint-ts-vitest-rtl Oxlint TS + Vitest + RTL
description: 'How to configure @ladamczyk/qoq-oxlint-ts-vitest-rtl in qoq: Oxlint TS, Vitest, and Testing Library preset with 97.9% ESLint parity at oxlint@1.100.0.'
keywords:
  - qoq-oxlint-ts-vitest-rtl
  - qoq Oxlint preset
  - Oxlint Vitest TypeScript Testing Library
  - ESLint to Oxlint parity
  - oxlint testing-library
---

# `@ladamczyk/qoq-oxlint-ts-vitest-rtl`

Oxlint TypeScript + Vitest + Testing Library preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts-vitest-rtl`](../presets/eslint-v9-ts-vitest-rtl.mdx)
- **ESLint compatibility, everything this preset includes:** **97.9%** (332 / 339 rules: 173 native, 159 `jsPlugins`, 7 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-ts-vitest-rtl oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-ts-vitest-rtl',
        files: ['src/**/*.spec.{js,jsx,ts,tsx}'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), [`qoq-oxlint-js-vitest`](./oxlint-js-vitest.md), [`qoq-oxlint-js-vitest-rtl`](./oxlint-js-vitest-rtl.md), [`qoq-oxlint-ts`](./oxlint-ts.md), [`qoq-oxlint-ts-vitest`](./oxlint-ts-vitest.md), so one entry per set of files is enough.
- Turns `typescript/no-unsafe-argument` and `typescript/no-unsafe-member-access` off, as the ESLint test presets do.
- Sets `settings.vitest.typecheck: true`. Oxlint only reads `settings` at the root, so QoQ hoists it there.

## Omitted rules

None of its own. Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules), [`qoq-oxlint-js-vitest`](./oxlint-js-vitest.md#omitted-rules), [`qoq-oxlint-ts`](./oxlint-ts.md#omitted-rules).
