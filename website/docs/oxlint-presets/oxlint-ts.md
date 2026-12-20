---
sidebar_position: 2
sidebar_label: qoq-oxlint-ts
title: '@ladamczyk/qoq-oxlint-ts — Oxlint TypeScript Preset'
description: 'Oxlint TypeScript delta layer (native + type-aware via oxlint-tsgolint) with 96.8% ESLint rule parity at oxlint@1.98.0.'
---

# `@ladamczyk/qoq-oxlint-ts`

Oxlint TypeScript delta layer for QoQ (native + type-aware via `oxlint-tsgolint`).

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-ts`](../presets/eslint-v9-ts.mdx)
- **ESLint compatibility:** **96.8%** (60 / 62 delta rules: 60 native, 0 `jsPlugins`, 2 omitted)
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js @ladamczyk/qoq-oxlint-ts oxlint@1.98.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js',
        files: ['src/**/*.{js,ts}'],
        ignores: ['**/*.spec.{js,ts}'],
      },
      {
        template: 'qoq-oxlint-ts',
        files: ['src/**/*.ts'],
        ignores: ['**/*.spec.ts'],
      },
    ],
  },
};
```

## Notes

- Bundles `oxlint-tsgolint@7.1.2000` directly as a dependency (no separate `qoq-oxlint-tsgo` package) and sets `options.typeAware: true` with `typeCheck: false`.
- In `oxlint.config.ts`, `options` is root-only; `OxlintExecutor` hoists `typeAware: true` automatically.
- Full 55-rule mapping table lives in [`packages/oxlint-ts/README.md`](https://github.com/ladamczyk-it/qoq/blob/master/packages/oxlint-ts/README.md).

## Omitted rules

| ESLint Rule                            | Why omitted                                                                                         | Alternative                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@typescript-eslint/naming-convention` | No native rule in `oxlint@1.98.0`; loading `@typescript-eslint` via `jsPlugins` defeats Rust speed. | Use `lint.engine: 'eslint'` if QoQ `I`/`T`/`E` prefix conventions are required. |
| `@typescript-eslint/member-ordering`   | No native rule in `oxlint@1.98.0`.                                                                  | Use `lint.engine: 'eslint'` if field/constructor/method ordering is required.   |
