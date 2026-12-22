---
sidebar_position: 3
sidebar_label: qoq-oxlint-js-jest
title: '@ladamczyk/qoq-oxlint-js-jest — Oxlint JavaScript + Jest Preset'
description: 'Oxlint JavaScript + Jest preset for QoQ, covering 97.8% of the rules its ESLint counterpart enables at oxlint@1.99.0.'
---

# `@ladamczyk/qoq-oxlint-js-jest`

Oxlint JavaScript + Jest preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.99.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.99.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.99.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-js-jest`](../presets/eslint-v9-js-jest.mdx)
- **ESLint compatibility, everything this preset includes:** **97.8%** (270 / 276 rules: 129 native, 141 `jsPlugins`, 6 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js-jest oxlint@1.99.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js-jest',
        files: ['src/**/*.spec.js'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), so one entry per set of files is enough.
- 28 / 28 Jest rules enabled by `qoq-eslint-v9-*-jest` are native in `oxlint@1.99.0`.

## Omitted rules

Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules).

| ESLint Rule                               | Why omitted                                                                                                              | Alternative                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `sonarjs/no-incompatible-assertion-types` | Needs type information, which `oxlint@1.99.0` does not give to JS plugins. ESLint enables it only in the `ts-*` presets. | Use `lint.engine: 'eslint'` if you rely on this rule. |
