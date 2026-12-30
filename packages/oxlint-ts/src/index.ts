import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';

import type { OxlintConfig } from 'oxlint';

export const OXLINT_ANALYZED_VERSION = '1.100.0';
export const OXLINT_RELEASE_URL = 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0';

export const rules = {
  'eslint/default-param-last': 'warn',
  'eslint/no-array-constructor': 'error',
  'eslint/no-empty-function': 'warn',
  'eslint/no-shadow': 'warn',
  'eslint/no-undef': 'off',
  'eslint/require-await': 'off',
  'eslint/no-unused-expressions': 'error',
  'eslint/no-unused-vars': ['warn', { args: 'after-used' }],
  'eslint/prefer-destructuring': 'warn',
  'import/default': 'off',
  'import/namespace': 'off',
  'import/no-named-as-default-member': 'off',
  'sonarjs/no-array-delete': 'off',
  'typescript/await-thenable': 'error',
  'typescript/ban-ts-comment': 'error',
  'typescript/consistent-return': 'warn',
  'typescript/explicit-module-boundary-types': 'warn',
  'typescript/no-array-delete': 'error',
  'typescript/no-base-to-string': 'error',
  'typescript/no-deprecated': 'warn',
  'typescript/no-duplicate-enum-values': 'error',
  'typescript/no-duplicate-type-constituents': 'error',
  'typescript/no-empty-object-type': 'error',
  'typescript/no-explicit-any': 'error',
  'typescript/no-extra-non-null-assertion': 'error',
  'typescript/no-floating-promises': 'error',
  'typescript/no-for-in-array': 'error',
  'typescript/no-implied-eval': 'error',
  'typescript/no-import-type-side-effects': 'warn',
  'typescript/no-misused-new': 'error',
  'typescript/no-misused-promises': ['warn', { checksVoidReturn: false }],
  'typescript/no-namespace': 'error',
  'typescript/no-non-null-asserted-optional-chain': 'error',
  'typescript/no-redundant-type-constituents': 'error',
  'typescript/no-require-imports': 'error',
  'typescript/no-this-alias': 'error',
  'typescript/no-unnecessary-type-assertion': 'error',
  'typescript/no-unnecessary-type-constraint': 'error',
  'typescript/no-unsafe-argument': 'error',
  'typescript/no-unsafe-call': 'error',
  'typescript/no-unsafe-declaration-merging': 'error',
  'typescript/no-unsafe-enum-comparison': 'error',
  'typescript/no-unsafe-function-type': 'error',
  'typescript/no-unsafe-member-access': 'error',
  'typescript/no-unsafe-return': 'error',
  'typescript/no-unsafe-unary-minus': 'error',
  'typescript/no-wrapper-object-types': 'error',
  'typescript/only-throw-error': 'error',
  'typescript/prefer-as-const': 'error',
  'typescript/prefer-for-of': 'warn',
  'typescript/prefer-includes': 'warn',
  'typescript/prefer-namespace-keyword': 'error',
  'typescript/prefer-nullish-coalescing': 'warn',
  'typescript/prefer-optional-chain': 'warn',
  'typescript/prefer-promise-reject-errors': 'error',
  'typescript/prefer-readonly': 'warn',
  'typescript/prefer-string-starts-ends-with': 'warn',
  'typescript/require-await': 'error',
  'typescript/restrict-plus-operands': 'error',
  'typescript/restrict-template-expressions': [
    'warn',
    { allowNumber: true, allowBoolean: true, allowNullish: true },
  ],
  'typescript/triple-slash-reference': 'error',
  'typescript/unbound-method': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const layer: OxlintConfig = {
  plugins: ['typescript'],
  options: { typeAware: true, typeCheck: false },
  rules,
};

export const testLayer: OxlintConfig = {
  rules: {
    'typescript/no-unsafe-argument': 'off',
    'typescript/no-unsafe-member-access': 'off',
  },
};

export const strictLayer: OxlintConfig = {
  rules: {
    'typescript/no-non-null-assertion': 'warn',
    'typescript/no-unnecessary-condition': 'warn',
    'typescript/prefer-reduce-type-parameter': 'warn',
    'typescript/use-unknown-in-catch-callback-variable': 'warn',
  },
};

/** The whole preset: every parent layer, then this one. */
export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, layer),
};
