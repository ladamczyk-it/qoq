import { EslintConfig } from '@ladamczyk/qoq-eslint-v9-js';

type TPartialBy<T, K extends keyof T> = Pick<Partial<T>, K> & Omit<T, K>;

export enum EModulesEslint {
  ESLINT_V9_JS = 'qoq-eslint-v9-js',
  ESLINT_V9_JS_JEST = 'qoq-eslint-v9-js-jest',
  ESLINT_V9_JS_JEST_RTL = 'qoq-eslint-v9-js-jest-rtl',
  ESLINT_V9_JS_REACT = 'qoq-eslint-v9-js-react',
  ESLINT_V9_JS_VITEST = 'qoq-eslint-v9-js-vitest',
  ESLINT_V9_JS_VITEST_RTL = 'qoq-eslint-v9-js-vitest-rtl',
  ESLINT_V9_TS = 'qoq-eslint-v9-ts',
  ESLINT_V9_TS_JEST = 'qoq-eslint-v9-ts-jest',
  ESLINT_V9_TS_JEST_RTL = 'qoq-eslint-v9-ts-jest-rtl',
  ESLINT_V9_TS_REACT = 'qoq-eslint-v9-ts-react',
  ESLINT_V9_TS_VITEST = 'qoq-eslint-v9-ts-vitest',
  ESLINT_V9_TS_VITEST_RTL = 'qoq-eslint-v9-ts-vitest-rtl',
}

export enum EModulesOxlint {
  OXLINT_JS = 'qoq-oxlint-js',
  OXLINT_JS_JEST = 'qoq-oxlint-js-jest',
  OXLINT_JS_JEST_RTL = 'qoq-oxlint-js-jest-rtl',
  OXLINT_JS_REACT = 'qoq-oxlint-js-react',
  OXLINT_JS_VITEST = 'qoq-oxlint-js-vitest',
  OXLINT_JS_VITEST_RTL = 'qoq-oxlint-js-vitest-rtl',
  OXLINT_TS = 'qoq-oxlint-ts',
  OXLINT_TS_JEST = 'qoq-oxlint-ts-jest',
  OXLINT_TS_JEST_RTL = 'qoq-oxlint-ts-jest-rtl',
  OXLINT_TS_REACT = 'qoq-oxlint-ts-react',
  OXLINT_TS_VITEST = 'qoq-oxlint-ts-vitest',
  OXLINT_TS_VITEST_RTL = 'qoq-oxlint-ts-vitest-rtl',
}

export type TLintTemplate = `${EModulesEslint}` | `${EModulesOxlint}`;

export type TLintEngine = 'eslint' | 'oxlint';

export const LINT_ENGINES: Record<TLintEngine, { configPath: string }> = {
  eslint: { configPath: '/eslint.config.js' },
  oxlint: { configPath: '/oxlint.config.ts' },
};

export const DEFAULT_LINT_ENGINE: TLintEngine = 'eslint';

// The wizard's install pin; a spec holds it to the version `@ladamczyk/qoq-oxlint-js`
// depends on and exports as `OXLINT_ANALYZED_VERSION`.
export const OXLINT_VERSION = '1.100.0';

// Read before findLintError has rejected an unknown engine, hence the eslint fallback.
export const getLintConfigPath = (engine: TLintEngine = DEFAULT_LINT_ENGINE): string =>
  (LINT_ENGINES[engine] ?? LINT_ENGINES[DEFAULT_LINT_ENGINE]).configPath;

export interface IModuleLintConfig extends TPartialBy<EslintConfig, 'rules'> {
  template?: TLintTemplate;
}

export interface IModuleLint {
  engine: TLintEngine;
  configs?: IModuleLintConfig[];
}
