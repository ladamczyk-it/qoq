import { describe, expect, it } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';
import { EConfigType } from '../../helpers/types.ts';

import { findLintError, findRenamedLintKeyError } from './findLintError.ts';

const baseOptions = {
  fix: false,
  disableCache: false,
  concurrency: 'off' as const,
  output: '.',
};

describe('findLintError', () => {
  it('returns undefined when warmup is set', () => {
    const config = { ...dummyModulesConfig, rawConfig: { eslint: [] } as never };

    expect(findLintError(config, { ...baseOptions, warmup: true })).toBeUndefined();
  });

  it('rejects legacy eslint key with migration hint', () => {
    const config = { ...dummyModulesConfig, rawConfig: { eslint: [] } as never };

    expect(findLintError(config, baseOptions)).toContain("lint: { engine: 'eslint', configs }");
  });

  it('rejects legacy configPaths.eslint key with migration hint', () => {
    const config = {
      ...dummyModulesConfig,
      rawConfig: { configPaths: { eslint: './eslint.config.js' } } as never,
    };

    expect(findRenamedLintKeyError(config)).toBe(
      '`configPaths.eslint` was renamed to `configPaths.lint`.'
    );
  });

  it('accepts omitted or valid lint.engine', () => {
    expect(findLintError({ ...dummyModulesConfig, rawConfig: {} }, baseOptions)).toBeUndefined();
    expect(
      findLintError(
        { ...dummyModulesConfig, rawConfig: { lint: { engine: 'eslint' } } },
        baseOptions
      )
    ).toBeUndefined();
    expect(
      findLintError(
        { ...dummyModulesConfig, rawConfig: { lint: { engine: 'oxlint' } } },
        baseOptions
      )
    ).toBeUndefined();
  });

  it('rejects unknown lint.engine', () => {
    const config = {
      ...dummyModulesConfig,
      configType: EConfigType.ESM,
      rawConfig: { lint: { engine: 'biome' } } as never,
    };

    expect(findLintError(config, baseOptions)).toBe(
      'Invalid `lint.engine`: "biome". Allowed values: eslint, oxlint.'
    );
  });
});
