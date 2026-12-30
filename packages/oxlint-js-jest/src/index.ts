import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';

import type { OxlintConfig } from 'oxlint';

export const OXLINT_ANALYZED_VERSION = '1.100.0';
export const OXLINT_RELEASE_URL = 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0';

export const rules = {
  'jest/expect-expect': 'warn',
  'jest/max-nested-describe': 'warn',
  'jest/no-alias-methods': 'error',
  'jest/no-commented-out-tests': 'warn',
  'jest/no-conditional-expect': 'error',
  'jest/no-conditional-in-test': 'warn',
  'jest/no-deprecated-functions': 'error',
  'jest/no-disabled-tests': 'warn',
  'jest/no-done-callback': 'error',
  'jest/no-duplicate-hooks': 'warn',
  'jest/no-export': 'error',
  'jest/no-focused-tests': 'error',
  'jest/no-identical-title': 'error',
  'jest/no-interpolation-in-snapshots': 'error',
  'jest/no-jasmine-globals': 'error',
  'jest/no-large-snapshots': 'warn',
  'jest/no-mocks-import': 'error',
  'jest/no-standalone-expect': 'error',
  'jest/no-test-prefixes': 'error',
  'jest/no-test-return-statement': 'warn',
  'jest/prefer-hooks-in-order': 'warn',
  'jest/prefer-strict-equal': 'warn',
  'jest/prefer-to-be': 'warn',
  'jest/require-to-throw-message': 'warn',
  'jest/valid-describe-callback': 'error',
  'jest/valid-expect': 'error',
  'jest/valid-expect-in-promise': 'error',
  'jest/valid-title': 'error',
  'sonarjs/assertions-in-tests': 'off',
  'sonarjs/async-test-assertions': 'error',
  'sonarjs/chai-determinate-assertion': 'off',
  'sonarjs/disabled-timeout': 'off',
  'sonarjs/hooks-before-test-cases': 'error',
  'sonarjs/inverted-assertion-arguments': 'error',
  'sonarjs/no-code-after-done': 'error',
  'sonarjs/no-duplicate-test-title': 'off',
  'sonarjs/no-empty-test-title': 'off',
  'sonarjs/no-exclusive-tests': 'off',
  'sonarjs/no-forced-browser-interaction': 'error',
  'sonarjs/no-incompatible-assertion-types': 'off',
  'sonarjs/no-incomplete-assertions': 'error',
  'sonarjs/no-same-argument-assert': 'off',
  'sonarjs/no-skipped-tests': 'off',
  'sonarjs/no-trivial-assertions': 'error',
  'sonarjs/parameterized-tests': 'error',
  'sonarjs/prefer-specific-assertions': 'error',
  'sonarjs/stable-tests': 'error',
  'sonarjs/test-check-exception': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const layer: OxlintConfig = {
  plugins: ['jest'],
  env: { jest: true },
  rules,
};

/** The whole preset: every parent layer, then this one. */
export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, layer),
};
