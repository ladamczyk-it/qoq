import { createRequire } from 'module';

import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';

import type { OxlintConfig } from 'oxlint';

const req = createRequire(import.meta.url);

export const OXLINT_ANALYZED_VERSION = '1.100.0';
export const OXLINT_RELEASE_URL = 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0';

export const rules = {
  'compat/compat': 'error',
  'react/error-boundaries': 'error',
  'react/exhaustive-deps': 'warn',
  'react/hook-use-state': 'warn',
  'react/jsx-curly-brace-presence': [
    'error',
    { props: 'never', children: 'never', propElementValues: 'always' },
  ],
  'react/jsx-key': 'error',
  'react/jsx-no-comment-textnodes': 'warn',
  'react/jsx-no-script-url': 'warn',
  'react/no-array-index-key': 'warn',
  'react/no-children-prop': 'error',
  'react/no-clone-element': 'warn',
  'react/no-danger': 'warn',
  'react/no-danger-with-children': 'error',
  'react/no-did-mount-set-state': 'warn',
  'react/no-did-update-set-state': 'warn',
  'react/no-direct-mutation-state': 'error',
  'react/no-find-dom-node': 'error',
  'react/no-multi-comp': 'error',
  'react/no-namespace': 'error',
  'react/no-react-children': 'warn',
  'react/no-render-return-value': 'error',
  'react/no-unsafe': 'warn',
  'react/no-unstable-nested-components': 'error',
  'react/no-will-update-set-state': 'warn',
  'react/only-export-components': ['error', { allowConstantExport: true }],
  'react/purity': 'warn',
  'react/rules-of-hooks': 'error',
  'react/set-state-in-effect': 'warn',
  'react/set-state-in-render': 'error',
  'react/static-components': 'error',
  'react/unsupported-syntax': 'error',
  'react/use-memo': 'error',
  'react/void-dom-elements-no-children': 'error',
  'sonarjs/function-return-type': 'off',
  'sonarjs/jsx-no-leaked-render': 'error',
  'sonarjs/link-with-target-blank': 'error',
  'sonarjs/no-table-as-layout': 'error',
  'sonarjs/no-uniq-key': 'error',
  'sonarjs/no-useless-react-setstate': 'error',
  'sonarjs/object-alt-content': 'error',
  'sonarjs/prefer-read-only-props': 'error',
  'sonarjs/table-header': 'error',
  'sonarjs/table-header-reference': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const layer: OxlintConfig = {
  plugins: ['react'],
  jsPlugins: [req.resolve('eslint-plugin-compat')],
  env: { browser: true },
  rules,
};

/** The whole preset: every parent layer, then this one. */
export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, layer),
};
