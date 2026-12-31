---
sidebar_position: 6
sidebar_label: qoq-oxlint-js-vitest-rtl
title: qoq-oxlint-js-vitest-rtl Oxlint JS + Vitest + RTL
description: 'How to configure @ladamczyk/qoq-oxlint-js-vitest-rtl in qoq: Oxlint JS, Vitest, and Testing Library preset with 98.0% ESLint parity at oxlint@1.100.0.'
keywords:
  - qoq-oxlint-js-vitest-rtl
  - qoq Oxlint preset
  - Oxlint Vitest Testing Library
  - ESLint to Oxlint parity
  - oxlint testing-library
---

# `@ladamczyk/qoq-oxlint-js-vitest-rtl`

Oxlint JavaScript + Vitest + Testing Library preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-js-vitest-rtl`](../presets/eslint-v9-js-vitest-rtl.mdx)
- **ESLint compatibility, everything this preset includes:** **98.0%** (289 / 295 rules: 129 native, 160 `jsPlugins`, 6 omitted)
- **JS plugin (alpha in oxlint):** `eslint-plugin-testing-library`
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js-vitest-rtl oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js-vitest-rtl',
        files: ['src/**/*.spec.{js,jsx}'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), [`qoq-oxlint-js-vitest`](./oxlint-js-vitest.md), so one entry per set of files is enough.
- 19 / 19 `testing-library` rules load and execute via `jsPlugins` (100% conformance in oxlint docs).
- Preserves QoQ's intentional disables (`prefer-screen-queries`, `prefer-presence-queries`, `no-container`, `no-node-access`).

## Omitted rules

None of its own. Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules), [`qoq-oxlint-js-vitest`](./oxlint-js-vitest.md#omitted-rules).
