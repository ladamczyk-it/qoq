---
sidebar_position: 5
sidebar_label: qoq-oxlint-vitest
title: '@ladamczyk/qoq-oxlint-vitest — Oxlint Vitest Preset'
description: 'Oxlint Vitest delta layer with 100% ESLint rule parity (28 native vitest/* rules + 12 sonarjs/* via qoq-oxlint-js) at oxlint@1.98.0.'
---

# `@ladamczyk/qoq-oxlint-vitest`

Oxlint Vitest delta layer for QoQ (100% native `vitest/*` rules).

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint presets:** [`@ladamczyk/qoq-eslint-v9-js-vitest`](../presets/eslint-v9-js-vitest.mdx), [`@ladamczyk/qoq-eslint-v9-ts-vitest`](../presets/eslint-v9-ts-vitest.mdx)
- **ESLint compatibility:** **100.0%** (40 / 40 delta rules: 28 native `vitest/*`, 12 `sonarjs/*` via `qoq-oxlint-js` `jsPlugins`, 0 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js @ladamczyk/qoq-oxlint-vitest oxlint@1.98.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-vitest',
        files: ['src/**/*.spec.{js,ts}'],
      },
    ],
  },
};
```

## Notes

- 28 / 28 Vitest rules enabled by `qoq-eslint-v9-*-vitest` are native in `oxlint@1.98.0`.
- `settings.vitest.typecheck: true` is hoisted to root only when combined with `@ladamczyk/qoq-oxlint-ts`.
- When combined with `qoq-oxlint-ts`, QoQ applies the test-layer relaxations for `typescript/no-unsafe-argument` and `typescript/no-unsafe-member-access`.

## Omitted rules

None for this layer — 100% of this layer's ESLint rules are covered.
