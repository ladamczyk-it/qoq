---
sidebar_position: 8
sidebar_label: qoq-oxlint-ts-react
title: qoq-oxlint-ts-react Oxlint TS + React preset
description: 'How to configure @ladamczyk/qoq-oxlint-ts-react in qoq: Oxlint TypeScript and React preset, 89.8% ESLint parity at oxlint@1.100.0, and omitted rules.'
keywords:
  - qoq-oxlint-ts-react
  - qoq Oxlint preset
  - Oxlint React TypeScript
  - ESLint to Oxlint parity
  - oxlint react rules
---

# `@ladamczyk/qoq-oxlint-ts-react`

Oxlint TypeScript + React preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts-react`](../presets/eslint-v9-ts-react.mdx)
- **ESLint compatibility, everything this preset includes:** **89.8%** (324 / 361 rules: 186 native, 138 `jsPlugins`, 37 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-ts-react oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-ts-react',
        files: ['src/**/*.{js,jsx,ts,tsx}'],
        ignores: ['**/*.spec.*'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), [`qoq-oxlint-js-react`](./oxlint-js-react.md), [`qoq-oxlint-ts`](./oxlint-ts.md), so one entry per set of files is enough.

## Omitted rules

None of its own. Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules), [`qoq-oxlint-js-react`](./oxlint-js-react.md#omitted-rules), [`qoq-oxlint-ts`](./oxlint-ts.md#omitted-rules).
