---
sidebar_position: 9
sidebar_label: qoq-oxlint-ts-jest
title: qoq-oxlint-ts-jest Oxlint TS + Jest preset
description: 'How to configure @ladamczyk/qoq-oxlint-ts-jest in qoq: Oxlint TypeScript and Jest test preset, 97.8% ESLint parity at oxlint@1.100.0, and omitted rules.'
keywords:
  - qoq-oxlint-ts-jest
  - qoq Oxlint preset
  - Oxlint Jest TypeScript
  - ESLint to Oxlint parity
  - oxlint jest rules
---

# `@ladamczyk/qoq-oxlint-ts-jest`

Oxlint TypeScript + Jest preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts-jest`](../presets/eslint-v9-ts-jest.mdx)
- **ESLint compatibility, everything this preset includes:** **97.8%** (313 / 320 rules: 173 native, 140 `jsPlugins`, 7 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-ts-jest oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-ts-jest',
        files: ['src/**/*.spec.{js,ts}'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), [`qoq-oxlint-js-jest`](./oxlint-js-jest.md), [`qoq-oxlint-ts`](./oxlint-ts.md), so one entry per set of files is enough.
- Turns `typescript/no-unsafe-argument` and `typescript/no-unsafe-member-access` off, as the ESLint test presets do.

## Omitted rules

None of its own. Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules), [`qoq-oxlint-js-jest`](./oxlint-js-jest.md#omitted-rules), [`qoq-oxlint-ts`](./oxlint-ts.md#omitted-rules).
