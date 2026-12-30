---
sidebar_position: 11
sidebar_label: qoq-oxlint-ts-vitest
title: qoq-oxlint-ts-vitest Oxlint TS + Vitest preset
description: 'How to configure @ladamczyk/qoq-oxlint-ts-vitest in qoq: Oxlint TypeScript and Vitest preset, 97.8% ESLint parity at oxlint@1.100.0, and omitted rules.'
keywords:
  - qoq-oxlint-ts-vitest
  - qoq Oxlint preset
  - Oxlint Vitest TypeScript
  - ESLint to Oxlint parity
  - oxlint vitest rules
---

# `@ladamczyk/qoq-oxlint-ts-vitest`

Oxlint TypeScript + Vitest preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts-vitest`](../presets/eslint-v9-ts-vitest.mdx)
- **ESLint compatibility, everything this preset includes:** **97.8%** (313 / 320 rules: 173 native, 140 `jsPlugins`, 7 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-ts-vitest oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-ts-vitest',
        files: ['src/**/*.spec.{js,ts}'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), [`qoq-oxlint-js-vitest`](./oxlint-js-vitest.md), [`qoq-oxlint-ts`](./oxlint-ts.md), so one entry per set of files is enough.
- Turns `typescript/no-unsafe-argument` and `typescript/no-unsafe-member-access` off, as the ESLint test presets do.
- Sets `settings.vitest.typecheck: true`. Oxlint only reads `settings` at the root, so QoQ hoists it there.

## Omitted rules

None of its own. Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules), [`qoq-oxlint-js-vitest`](./oxlint-js-vitest.md#omitted-rules), [`qoq-oxlint-ts`](./oxlint-ts.md#omitted-rules).
