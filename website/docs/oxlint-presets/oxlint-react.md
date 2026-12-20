---
sidebar_position: 3
sidebar_label: qoq-oxlint-react
title: '@ladamczyk/qoq-oxlint-react — Oxlint React Preset'
description: 'Oxlint React delta layer (native react + compat via jsPlugins) with 61.3% ESLint rule parity at oxlint@1.98.0.'
---

# `@ladamczyk/qoq-oxlint-react`

Oxlint React delta layer for QoQ (native `react` + `compat` via `jsPlugins`).

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint presets:** [`@ladamczyk/qoq-eslint-v9-js-react`](../presets/eslint-v9-js-react.mdx), [`@ladamczyk/qoq-eslint-v9-ts-react`](../presets/eslint-v9-ts-react.mdx)
- **ESLint compatibility:** **61.3%** (49 / 80 delta rules: 39 native, 10 `jsPlugins`, 31 omitted)
- **JS plugin (alpha in oxlint):** `eslint-plugin-compat`
- **Drift check:** `npm run oxlint:parity`

> This 61.3% React rule parity is why `lint.engine` stays `'eslint'` by default in QoQ v8.0.0.

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js @ladamczyk/qoq-oxlint-ts @ladamczyk/qoq-oxlint-react oxlint@1.98.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js',
        files: ['src/**/*.{js,jsx,ts,tsx}'],
      },
      {
        template: 'qoq-oxlint-ts',
        files: ['src/**/*.{ts,tsx}'],
      },
      {
        template: 'qoq-oxlint-react',
        files: ['src/**/*.{jsx,tsx}'],
      },
    ],
  },
};
```

## Notes

- `react/no-multi-comp` is native in oxlint, replacing QoQ's custom `@eslint-react/no-multi-comp` rule.
- `settings.react.version: 'detect'` is omitted because `oxlint@1.98.0` rejects `'detect'` (it expects a semver string or omitted default).
- Full mapped-rule table lives in [`packages/oxlint-react/README.md`](https://github.com/ladamczyk-it/qoq/blob/master/packages/oxlint-react/README.md).

## Omitted rules (31)

| ESLint Rule                                             | Why omitted                                                                                               | Alternative                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `@eslint-react/dom-no-flush-sync`                       | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-hydrate`                          | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-render`                           | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-unsafe-iframe-sandbox`            | `react/iframe-missing-sandbox` flags missing `sandbox`, not unsafe `allow-scripts` + `allow-same-origin`. | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/dom-no-use-form-state`                   | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/jsx-no-key-after-spread`                 | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/jsx-no-leaked-dollar`                    | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/jsx-no-leaked-semicolon`                 | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/naming-convention-context-name`          | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/naming-convention-id-name`               | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/naming-convention-ref-name`              | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-access-state-in-setstate`             | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-component-will-mount`                 | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-component-will-receive-props`         | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-component-will-update`                | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-context-provider`                     | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-create-ref`                           | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-forward-ref`                          | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-nested-lazy-component-declarations`   | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-unnecessary-use-prefix`               | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-unused-class-component-members`       | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/no-use-context`                          | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/rsc-function-definition`                 | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-event-listener`        | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-fetch`                 | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-intersection-observer` | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-interval`              | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-resize-observer`       | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@eslint-react/web-api-no-leaked-timeout`               | No native equivalent in `oxlint@1.98.0` react plugin.                                                     | Use `lint.engine: 'eslint'` if required. |
| `@stylistic/lines-between-class-members`                | Stylistic spacing rule with no native rule in `oxlint@1.98.0`.                                            | Use `lint.engine: 'eslint'` if required. |
| `@stylistic/spaced-comment`                             | Stylistic spacing rule with no native rule in `oxlint@1.98.0`.                                            | Use `lint.engine: 'eslint'` if required. |
