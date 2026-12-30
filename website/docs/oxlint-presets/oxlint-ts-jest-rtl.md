---
sidebar_position: 10
sidebar_label: qoq-oxlint-ts-jest-rtl
title: qoq-oxlint-ts-jest-rtl Oxlint TS + Jest + RTL preset
description: 'How to configure @ladamczyk/qoq-oxlint-ts-jest-rtl in qoq: Oxlint TS, Jest, and Testing Library preset with 97.9% ESLint parity at oxlint@1.100.0.'
keywords:
  - qoq-oxlint-ts-jest-rtl
  - qoq Oxlint preset
  - Oxlint Jest TypeScript Testing Library
  - ESLint to Oxlint parity
  - oxlint testing-library
---

# `@ladamczyk/qoq-oxlint-ts-jest-rtl`

Oxlint TypeScript + Jest + Testing Library preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts-jest-rtl`](../presets/eslint-v9-ts-jest-rtl.mdx)
- **ESLint compatibility, everything this preset includes:** **97.9%** (332 / 339 rules: 173 native, 159 `jsPlugins`, 7 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-ts-jest-rtl oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-ts-jest-rtl',
        files: ['src/**/*.spec.{js,jsx,ts,tsx}'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), [`qoq-oxlint-js-jest`](./oxlint-js-jest.md), [`qoq-oxlint-js-jest-rtl`](./oxlint-js-jest-rtl.md), [`qoq-oxlint-ts`](./oxlint-ts.md), so one entry per set of files is enough.
- Turns `typescript/no-unsafe-argument` and `typescript/no-unsafe-member-access` off, as the ESLint test presets do.

## Omitted rules

None of its own. Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules), [`qoq-oxlint-js-jest`](./oxlint-js-jest.md#omitted-rules), [`qoq-oxlint-ts`](./oxlint-ts.md#omitted-rules).
