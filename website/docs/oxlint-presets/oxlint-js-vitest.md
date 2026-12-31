---
sidebar_position: 5
sidebar_label: qoq-oxlint-js-vitest
title: qoq-oxlint-js-vitest Oxlint JS + Vitest preset
description: 'How to configure @ladamczyk/qoq-oxlint-js-vitest in qoq: Oxlint JavaScript and Vitest preset, 97.8% ESLint parity at oxlint@1.100.0, and omitted rules.'
keywords:
  - qoq-oxlint-js-vitest
  - qoq Oxlint preset
  - Oxlint Vitest JavaScript
  - ESLint to Oxlint parity
  - oxlint vitest rules
---

# `@ladamczyk/qoq-oxlint-js-vitest`

Oxlint JavaScript + Vitest preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-js-vitest`](../presets/eslint-v9-js-vitest.mdx)
- **ESLint compatibility, everything this preset includes:** **97.8%** (270 / 276 rules: 129 native, 141 `jsPlugins`, 6 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js-vitest oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js-vitest',
        files: ['src/**/*.spec.js'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), so one entry per set of files is enough.
- 28 / 28 Vitest rules enabled by `qoq-eslint-v9-*-vitest` are native in `oxlint@1.100.0`.

## Omitted rules

Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules).

| ESLint Rule                               | Why omitted                                                                                                               | Alternative                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `sonarjs/no-incompatible-assertion-types` | Needs type information, which `oxlint@1.100.0` does not give to JS plugins. ESLint enables it only in the `ts-*` presets. | Use `lint.engine: 'eslint'` if you rely on this rule. |
