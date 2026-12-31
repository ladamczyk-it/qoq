---
sidebar_position: 7
sidebar_label: qoq-oxlint-ts
title: qoq-oxlint-ts Oxlint TypeScript preset and parity
description: 'How to configure @ladamczyk/qoq-oxlint-ts in qoq: Oxlint TypeScript preset rules, 97.9% ESLint parity at oxlint@1.100.0, and omitted rules.'
keywords:
  - qoq-oxlint-ts
  - qoq Oxlint preset
  - Oxlint TypeScript config
  - ESLint to Oxlint parity
  - oxlint typescript rules
---

# `@ladamczyk/qoq-oxlint-ts`

Oxlint TypeScript preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts`](../presets/eslint-v9-ts.mdx)
- **ESLint compatibility, everything this preset includes:** **97.9%** (276 / 282 rules: 147 native, 129 `jsPlugins`, 6 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-ts oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-ts',
        files: ['src/**/*.{js,ts}'],
        ignores: ['**/*.spec.*'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), so one entry per set of files is enough.
- Bundles `oxlint-tsgolint@7.1.2000` directly as a dependency (no separate `qoq-oxlint-tsgo` package) and sets `options.typeAware: true` with `typeCheck: false`.
- In `oxlint.config.ts`, `options` is root-only; `OxlintExecutor` hoists `typeAware: true` automatically.
- Full 55-rule mapping table lives in [`packages/oxlint-ts/README.md`](https://github.com/ladamczyk-it/qoq/blob/master/packages/oxlint-ts/README.md).

## Omitted rules

Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules).

| ESLint Rule                            | Why omitted                                                                                          | Alternative                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@typescript-eslint/naming-convention` | No native rule in `oxlint@1.100.0`; loading `@typescript-eslint` via `jsPlugins` defeats Rust speed. | Use `lint.engine: 'eslint'` if QoQ `I`/`T`/`E` prefix conventions are required. |
| `@typescript-eslint/member-ordering`   | No native rule in `oxlint@1.100.0`.                                                                  | Use `lint.engine: 'eslint'` if field/constructor/method ordering is required.   |
