import {
  EslintLayer,
  JS_ONLY_TEST_DISABLED_RULES,
  createRtlLayer,
  jsLayer,
} from '@ladamczyk/qoq-eslint-v9-js';
import { jestLayer } from '@ladamczyk/qoq-eslint-v9-js-jest';
import { defineConfig } from 'eslint/config';
import testingLibrary from 'eslint-plugin-testing-library';

import type { Linter } from 'eslint';

/**
 * Everything this package adds or changes on top of the JS-Jest base, as a single
 * flat-config layer for `defineConfig` composition. Contains only RTL concerns — no
 * jest- or JS-specific overrides — so `eslint-v9-ts-jest-rtl` can consume it directly.
 */
export const rtlLayer: EslintLayer = createRtlLayer(
  'qoq-eslint-v9-js-jest-rtl',
  testingLibrary.configs['flat/react']
);

/**
 * Flat-config array form: the JS base, the jest layer, the RTL layer, and the JS-only
 * relaxations, merged per file by ESLint's own cascade instead of being pre-merged.
 * Composed from delta layers (never from `eslint-v9-js-jest`'s own
 * `configs.base`), which would re-apply the JS base mid-chain and clobber the jest
 * layer's rule restorations.
 */
export const configs: Record<'base', Linter.Config[]> = {
  base: defineConfig(jsLayer, jestLayer, rtlLayer, {
    name: 'qoq-eslint-v9-js-jest-rtl-js-only',
    rules: JS_ONLY_TEST_DISABLED_RULES,
  }),
};
