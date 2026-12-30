import { createRequire } from 'module';

import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';
import { layer as vitestLayer } from '@ladamczyk/qoq-oxlint-js-vitest';

import type { OxlintConfig } from 'oxlint';

const req = createRequire(import.meta.url);

export const OXLINT_ANALYZED_VERSION = '1.100.0';
export const OXLINT_RELEASE_URL = 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0';

export const rules = {
  'testing-library/await-async-events': 'error',
  'testing-library/await-async-queries': 'error',
  'testing-library/await-async-utils': 'error',
  'testing-library/no-await-sync-events': 'error',
  'testing-library/no-await-sync-queries': 'error',
  'testing-library/no-container': 'off',
  'testing-library/no-debugging-utils': 'warn',
  'testing-library/no-dom-import': 'error',
  'testing-library/no-global-regexp-flag-in-query': 'error',
  'testing-library/no-manual-cleanup': 'error',
  'testing-library/no-node-access': 'off',
  'testing-library/no-promise-in-fire-event': 'error',
  'testing-library/no-render-in-lifecycle': 'error',
  'testing-library/no-unnecessary-act': 'error',
  'testing-library/no-wait-for-multiple-assertions': 'error',
  'testing-library/no-wait-for-side-effects': 'error',
  'testing-library/no-wait-for-snapshot': 'error',
  'testing-library/prefer-find-by': 'error',
  'testing-library/prefer-presence-queries': 'off',
  'testing-library/prefer-query-by-disappearance': 'error',
  'testing-library/prefer-screen-queries': 'off',
  'testing-library/prefer-user-event': 'warn',
  'testing-library/render-result-naming-convention': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const layer: OxlintConfig = {
  plugins: [],
  jsPlugins: [req.resolve('eslint-plugin-testing-library')],
  rules,
};

/** The whole preset: every parent layer, then this one. */
export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, vitestLayer, layer),
};
