# @ladamczyk/qoq-oxlint-js-react

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-oxlint-js-react?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-oxlint-js-react?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-oxlint-js-react?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-oxlint-js-react?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Oxlint JavaScript + React preset for QoQ (native react + compat via jsPlugins)

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-js-react'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough: the preset already holds every layer it builds on.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-js-react';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js-react`](../eslint-v9-js-react) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js-react))
- **ESLint compatibility, everything this preset includes:** **88.3%** (279 / 316 rules: 140 native, 139 `jsPlugins`, 37 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`
- **JS plugin (alpha in oxlint):** `eslint-plugin-compat`

## Notes

- Includes [`@ladamczyk/qoq-oxlint-js`](../oxlint-js).
- `react/no-multi-comp` is native in oxlint, replacing QoQ's custom `@eslint-react/no-multi-comp` rule.
- `settings.react.version: 'detect'` is omitted because `oxlint@1.100.0` rejects `"detect"` (it expects a semver string or omitted default).

## Mapped / Renamed Rules

| ESLint Rule                                                    | Oxlint Rule                                                                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `@eslint-react/dom-no-dangerously-set-innerhtml`               | [`react/no-danger`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-danger.html)                                         |
| `@eslint-react/dom-no-dangerously-set-innerhtml-with-children` | [`react/no-danger-with-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-danger-with-children.html)             |
| `@eslint-react/dom-no-find-dom-node`                           | [`react/no-find-dom-node`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-find-dom-node.html)                           |
| `@eslint-react/dom-no-render-return-value`                     | [`react/no-render-return-value`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-render-return-value.html)               |
| `@eslint-react/dom-no-script-url`                              | [`react/jsx-no-script-url`](https://oxc.rs/docs/guide/usage/linter/rules/react/jsx-no-script-url.html)                         |
| `@eslint-react/dom-no-void-elements-with-children`             | [`react/void-dom-elements-no-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/void-dom-elements-no-children.html) |
| `@eslint-react/error-boundaries`                               | [`react/error-boundaries`](https://oxc.rs/docs/guide/usage/linter/rules/react/error-boundaries.html)                           |
| `@eslint-react/exhaustive-deps`                                | [`react/exhaustive-deps`](https://oxc.rs/docs/guide/usage/linter/rules/react/exhaustive-deps.html)                             |
| `@eslint-react/jsx-no-children-prop`                           | [`react/no-children-prop`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-children-prop.html)                           |
| `@eslint-react/jsx-no-children-prop-with-children`             | [`react/no-children-prop`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-children-prop.html)                           |
| `@eslint-react/jsx-no-comment-textnodes`                       | [`react/jsx-no-comment-textnodes`](https://oxc.rs/docs/guide/usage/linter/rules/react/jsx-no-comment-textnodes.html)           |
| `@eslint-react/jsx-no-namespace`                               | [`react/no-namespace`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-namespace.html)                                   |
| `@eslint-react/no-array-index-key`                             | [`react/no-array-index-key`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-array-index-key.html)                       |
| `@eslint-react/no-children-count`                              | [`react/no-react-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-react-children.html)                         |
| `@eslint-react/no-children-for-each`                           | [`react/no-react-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-react-children.html)                         |
| `@eslint-react/no-children-map`                                | [`react/no-react-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-react-children.html)                         |
| `@eslint-react/no-children-only`                               | [`react/no-react-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-react-children.html)                         |
| `@eslint-react/no-children-to-array`                           | [`react/no-react-children`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-react-children.html)                         |
| `@eslint-react/no-clone-element`                               | [`react/no-clone-element`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-clone-element.html)                           |
| `@eslint-react/no-direct-mutation-state`                       | [`react/no-direct-mutation-state`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-direct-mutation-state.html)           |
| `@eslint-react/no-missing-key`                                 | [`react/jsx-key`](https://oxc.rs/docs/guide/usage/linter/rules/react/jsx-key.html)                                             |
| `@eslint-react/no-multi-comp`                                  | [`react/no-multi-comp`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-multi-comp.html)                                 |
| `@eslint-react/no-nested-component-definitions`                | [`react/no-unstable-nested-components`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-unstable-nested-components.html) |
| `@eslint-react/no-set-state-in-component-did-mount`            | [`react/no-did-mount-set-state`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-did-mount-set-state.html)               |
| `@eslint-react/no-set-state-in-component-did-update`           | [`react/no-did-update-set-state`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-did-update-set-state.html)             |
| `@eslint-react/no-set-state-in-component-will-update`          | [`react/no-will-update-set-state`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-will-update-set-state.html)           |
| `@eslint-react/no-unsafe-component-will-mount`                 | [`react/no-unsafe`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-unsafe.html)                                         |
| `@eslint-react/no-unsafe-component-will-receive-props`         | [`react/no-unsafe`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-unsafe.html)                                         |
| `@eslint-react/no-unsafe-component-will-update`                | [`react/no-unsafe`](https://oxc.rs/docs/guide/usage/linter/rules/react/no-unsafe.html)                                         |
| `@eslint-react/purity`                                         | [`react/purity`](https://oxc.rs/docs/guide/usage/linter/rules/react/purity.html)                                               |
| `@eslint-react/rules-of-hooks`                                 | [`react/rules-of-hooks`](https://oxc.rs/docs/guide/usage/linter/rules/react/rules-of-hooks.html)                               |
| `@eslint-react/set-state-in-effect`                            | [`react/set-state-in-effect`](https://oxc.rs/docs/guide/usage/linter/rules/react/set-state-in-effect.html)                     |
| `@eslint-react/set-state-in-render`                            | [`react/set-state-in-render`](https://oxc.rs/docs/guide/usage/linter/rules/react/set-state-in-render.html)                     |
| `@eslint-react/static-components`                              | [`react/static-components`](https://oxc.rs/docs/guide/usage/linter/rules/react/static-components.html)                         |
| `@eslint-react/unsupported-syntax`                             | [`react/unsupported-syntax`](https://oxc.rs/docs/guide/usage/linter/rules/react/unsupported-syntax.html)                       |
| `@eslint-react/use-memo`                                       | [`react/use-memo`](https://oxc.rs/docs/guide/usage/linter/rules/react/use-memo.html)                                           |
| `@eslint-react/use-state`                                      | [`react/hook-use-state`](https://oxc.rs/docs/guide/usage/linter/rules/react/hook-use-state.html)                               |
| `@stylistic/jsx-curly-brace-presence`                          | [`react/jsx-curly-brace-presence`](https://oxc.rs/docs/guide/usage/linter/rules/react/jsx-curly-brace-presence.html)           |
| `react-refresh/only-export-components`                         | [`react/only-export-components`](https://oxc.rs/docs/guide/usage/linter/rules/react/only-export-components.html)               |

## Omitted Rules & Why

Also omitted, from the presets it includes: [`@ladamczyk/qoq-oxlint-js`](../oxlint-js#omitted-rules--why).

| ESLint Rule                                             | Why Omitted                                                                                                                                                       | Alternative                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `@eslint-react/dom-no-flush-sync`                       | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/dom-no-hydrate`                          | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/dom-no-render`                           | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/dom-no-unsafe-iframe-sandbox`            | Oxlint's `react/iframe-missing-sandbox` flags missing `sandbox` attributes rather than unsafe `allow-scripts` + `allow-same-origin` combinations; not equivalent. | Use lint.engine: "eslint" if required. |
| `@eslint-react/dom-no-use-form-state`                   | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/jsx-no-key-after-spread`                 | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/jsx-no-leaked-dollar`                    | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/jsx-no-leaked-semicolon`                 | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/naming-convention-context-name`          | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/naming-convention-id-name`               | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/naming-convention-ref-name`              | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-access-state-in-setstate`             | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-component-will-mount`                 | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-component-will-receive-props`         | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-component-will-update`                | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-context-provider`                     | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-create-ref`                           | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-forward-ref`                          | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-nested-lazy-component-declarations`   | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-unnecessary-use-prefix`               | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-unused-class-component-members`       | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/no-use-context`                          | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/rsc-function-definition`                 | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/web-api-no-leaked-event-listener`        | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/web-api-no-leaked-fetch`                 | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/web-api-no-leaked-intersection-observer` | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/web-api-no-leaked-interval`              | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/web-api-no-leaked-resize-observer`       | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@eslint-react/web-api-no-leaked-timeout`               | No native equivalent in oxlint 1.100.0 react plugin.                                                                                                              | Use lint.engine: "eslint" if required. |
| `@stylistic/lines-between-class-members`                | Stylistic spacing rule with no native rule in oxlint 1.100.0.                                                                                                     | Use lint.engine: "eslint" if required. |
| `@stylistic/spaced-comment`                             | Stylistic spacing rule with no native rule in oxlint 1.100.0.                                                                                                     | Use lint.engine: "eslint" if required. |
