---
sidebar_position: 6
sidebar_label: qoq-oxlint-rtl
title: '@ladamczyk/qoq-oxlint-rtl — Oxlint Testing Library / RTL Preset'
description: 'Oxlint Testing Library / RTL delta layer via jsPlugins with 100% ESLint rule parity at oxlint@1.98.0.'
---

# `@ladamczyk/qoq-oxlint-rtl`

Oxlint Testing Library / RTL delta layer for QoQ (via `jsPlugins`).

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint presets:** [`@ladamczyk/qoq-eslint-v9-js-jest-rtl`](../presets/eslint-v9-js-jest-rtl.mdx), [`@ladamczyk/qoq-eslint-v9-ts-jest-rtl`](../presets/eslint-v9-ts-jest-rtl.mdx), [`@ladamczyk/qoq-eslint-v9-js-vitest-rtl`](../presets/eslint-v9-js-vitest-rtl.mdx), [`@ladamczyk/qoq-eslint-v9-ts-vitest-rtl`](../presets/eslint-v9-ts-vitest-rtl.mdx)
- **ESLint compatibility:** **100.0%** (19 / 19 delta rules: 0 native, 19 `jsPlugins`, 0 omitted)
- **JS plugin (alpha in oxlint):** `eslint-plugin-testing-library`
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js @ladamczyk/qoq-oxlint-rtl oxlint@1.98.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-rtl',
        files: ['src/**/*.spec.{jsx,tsx}'],
      },
    ],
  },
};
```

## Notes

- 19 / 19 `testing-library` rules load and execute via `jsPlugins` (100% conformance in oxlint docs).
- Preserves QoQ's intentional disables (`prefer-screen-queries`, `prefer-presence-queries`, `no-container`, `no-node-access`).

## Omitted rules

None for this layer — 100% of this layer's ESLint rules are covered.
