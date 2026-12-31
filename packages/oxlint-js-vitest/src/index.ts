import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';

import type { OxlintConfig } from 'oxlint';

export const OXLINT_ANALYZED_VERSION = '1.100.0';
export const OXLINT_RELEASE_URL = 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0';

export const rules = {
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
  'vitest/expect-expect': 'error',
  'vitest/max-nested-describe': 'warn',
  'vitest/no-commented-out-tests': 'error',
  'vitest/no-conditional-expect': 'error',
  'vitest/no-conditional-in-test': 'warn',
  'vitest/no-conditional-tests': 'warn',
  'vitest/no-disabled-tests': 'warn',
  'vitest/no-duplicate-hooks': 'warn',
  'vitest/no-focused-tests': 'error',
  'vitest/no-identical-title': 'error',
  'vitest/no-import-node-test': 'error',
  'vitest/no-interpolation-in-snapshots': 'error',
  'vitest/no-large-snapshots': 'warn',
  'vitest/no-mocks-import': 'error',
  'vitest/no-standalone-expect': 'error',
  'vitest/no-test-prefixes': 'warn',
  'vitest/no-test-return-statement': 'warn',
  'vitest/no-unneeded-async-expect-function': 'error',
  'vitest/prefer-called-exactly-once-with': 'error',
  'vitest/prefer-hooks-in-order': 'warn',
  'vitest/prefer-strict-equal': 'warn',
  'vitest/prefer-to-be': 'warn',
  'vitest/require-local-test-context-for-concurrent-snapshots': 'error',
  'vitest/require-to-throw-message': 'warn',
  'vitest/valid-describe-callback': 'error',
  'vitest/valid-expect': 'error',
  'vitest/valid-expect-in-promise': 'error',
  'vitest/valid-title': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const layer: OxlintConfig = {
  plugins: ['vitest'],
  rules,
};

/** The whole preset: every parent layer, then this one. */
export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, layer),
};
