---
sidebar_position: 2
sidebar_label: qoq-oxlint-js-react
title: qoq-oxlint-js-react Oxlint JS + React preset
description: 'How to configure @ladamczyk/qoq-oxlint-js-react in qoq: Oxlint JavaScript and React preset, 88.3% ESLint parity at oxlint@1.100.0, and omitted rules.'
keywords:
  - qoq-oxlint-js-react
  - qoq Oxlint preset
  - Oxlint React JavaScript
  - ESLint to Oxlint parity
  - oxlint react rules
---

# `@ladamczyk/qoq-oxlint-js-react`

Oxlint JavaScript + React preset for QoQ.

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-js-react`](../presets/eslint-v9-js-react.mdx)
- **ESLint compatibility, everything this preset includes:** **88.3%** (279 / 316 rules: 140 native, 139 `jsPlugins`, 37 omitted)
- **JS plugin (alpha in oxlint):** `eslint-plugin-compat`
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js-react oxlint@1.100.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js-react',
        files: ['src/**/*.{js,jsx}'],
        ignores: ['**/*.spec.*'],
      },
    ],
  },
};
```

## Notes

- Includes [`qoq-oxlint-js`](./oxlint-js.md), so one entry per set of files is enough.
- `react/no-multi-comp` is native in oxlint, replacing QoQ's custom `@eslint-react/no-multi-comp` rule.
- `settings.react.version: 'detect'` is omitted because `oxlint@1.100.0` rejects `'detect'` (it expects a semver string or omitted default).
- Full mapped-rule table lives in [`packages/oxlint-js-react/README.md`](https://github.com/ladamczyk-it/qoq/blob/master/packages/oxlint-js-react/README.md).

## Omitted rules

Also omitted, from the presets it includes: [`qoq-oxlint-js`](./oxlint-js.md#omitted-rules).

| ESLint Rule                                             | Why omitted                                                                                               | Alternative                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `@eslint-react/dom-no-flush-sync`                       | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-hydrate`                          | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-render`                           | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-unsafe-iframe-sandbox`            | `react/iframe-missing-sandbox` flags missing `sandbox`, not unsafe `allow-scripts` + `allow-same-origin`. | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-use-form-state`                   | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/jsx-no-key-after-spread`                 | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/jsx-no-leaked-dollar`                    | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/jsx-no-leaked-semicolon`                 | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/naming-convention-context-name`          | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/naming-convention-id-name`               | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/naming-convention-ref-name`              | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-access-state-in-setstate`             | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-component-will-mount`                 | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-component-will-receive-props`         | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-component-will-update`                | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-context-provider`                     | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-create-ref`                           | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-forward-ref`                          | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-nested-lazy-component-declarations`   | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-unnecessary-use-prefix`               | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-unused-class-component-members`       | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-use-context`                          | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/rsc-function-definition`                 | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-event-listener`        | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-fetch`                 | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-intersection-observer` | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-interval`              | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-resize-observer`       | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-timeout`               | No native equivalent in `oxlint@1.100.0` react plugin.                                                    | Use `lint.engine: 'eslint'` if required. |
| `@stylistic/lines-between-class-members`                | Stylistic spacing rule with no native rule in `oxlint@1.100.0`.                                           | Use `lint.engine: 'eslint'` if required. |
| `@stylistic/spaced-comment`                             | Stylistic spacing rule with no native rule in `oxlint@1.100.0`.                                           | Use `lint.engine: 'eslint'` if required. |
