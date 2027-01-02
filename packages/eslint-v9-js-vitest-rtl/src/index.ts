import {
  EslintLayer,
  JS_ONLY_TEST_DISABLED_RULES,
  createRtlLayer,
  jsLayer,
} from '@ladamczyk/qoq-eslint-v9-js';
import { vitestLayer } from '@ladamczyk/qoq-eslint-v9-js-vitest';
import { defineConfig } from 'eslint/config';
import testingLibrary from 'eslint-plugin-testing-library';

import type { Linter } from 'eslint';

/**
 * Everything this package adds or changes on top of the JS-Vitest base, as a single
 * flat-config layer for `defineConfig` composition. Contains only RTL concerns — no
 * vitest- or JS-specific overrides — so `eslint-v9-ts-vitest-rtl` can consume it directly.
 */
export const rtlLayer: EslintLayer = createRtlLayer(
  'qoq-eslint-v9-js-vitest-rtl',
  testingLibrary.configs['flat/react']
);

/**
 * Flat-config array form: the JS base, the vitest layer, the RTL layer, and the JS-only
 * relaxations, merged per file by ESLint's own cascade instead of being pre-merged.
 * Composed from delta layers (never from `eslint-v9-js-vitest`'s own `configs.base`),
 * which would re-apply the JS base mid-chain and clobber the vitest layer's rule restorations.
 */
export const configs: Record<'base', Linter.Config[]> = {
  base: defineConfig(jsLayer, vitestLayer, rtlLayer, {
    name: 'qoq-eslint-v9-js-vitest-rtl-js-only',
    rules: JS_ONLY_TEST_DISABLED_RULES,
  }),
};
