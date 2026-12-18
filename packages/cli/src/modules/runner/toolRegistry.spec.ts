import { describe, expect, it } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';

import { selectTool, TOOL_MODULE_KEYS, TOOL_NAMES, TOOL_SKIP_OPTIONS } from './toolRegistry.ts';

import type { IExecutorOptions, IModulesConfig } from '../types.ts';

const withPeriodic = (tools: string[]): IModulesConfig => ({
  ...dummyModulesConfig,
  modules: { periodic: { every: 7, tools } },
});

const opts = (extra: Partial<IExecutorOptions> = {}): IExecutorOptions => ({
  output: '',
  fix: false,
  disableCache: false,
  concurrency: 'off',
  ...extra,
});

describe('toolRegistry', () => {
  it('should list the tools and their config gates', () => {
    expect(TOOL_NAMES).toStrictEqual([
      'knip',
      'prettier',
      'jscpd',
      'eslint',
      'stylelint',
      'structurelint',
      'skillslint',
      'justify-disable',
      'outdated',
      'check-engine',
      'check-target',
    ]);
    expect(TOOL_MODULE_KEYS).toStrictEqual({
      stylelint: 'stylelint',
      structurelint: 'structurelint',
      skillslint: 'skillslint',
      'justify-disable': 'justifyDisable',
    });
  });

  it('should pair every tool with its skip flag', () => {
    expect(TOOL_SKIP_OPTIONS).toStrictEqual({
      knip: 'skipKnip',
      prettier: 'skipPrettier',
      jscpd: 'skipJscpd',
      eslint: 'skipEslint',
      stylelint: 'skipStylelint',
      structurelint: 'skipStructurelint',
      skillslint: 'skipSkillslint',
      'justify-disable': 'skipJustifyDisable',
      outdated: 'skipOutdated',
      'check-engine': 'skipCheckEngine',
      'check-target': 'skipCheckTarget',
    });
  });

  it('should give unlisted and staged periodic tools no row', () => {
    const options = opts();

    expect(selectTool('outdated', withPeriodic([]), options)).toBe('no row');
    expect(selectTool('outdated', withPeriodic(['outdated']), options)).toBe('run');
    expect(selectTool('outdated', withPeriodic(['outdated']), options, ['a.ts'])).toBe('no row');
  });

  it('should follow named tools for periodic rows', () => {
    const options = opts();

    expect(selectTool('check-engine', withPeriodic([]), options, undefined, ['check-engine'])).toBe(
      'run'
    );
    expect(selectTool('outdated', withPeriodic(['outdated']), options, undefined, ['eslint'])).toBe(
      'no row'
    );
  });

  it('should skip a listed periodic tool by flag', () => {
    expect(selectTool('outdated', withPeriodic(['outdated']), opts({ skipOutdated: true }))).toBe(
      'skipped by flag'
    );
  });

  it('should pre-skip per-run tools in rule order', () => {
    const config = { ...dummyModulesConfig, modules: { stylelint: {} } } as IModulesConfig;

    expect(selectTool('stylelint', config, opts({ skipStylelint: true }))).toBe('skipped by flag');
    expect(selectTool('knip', config, opts(), undefined, ['eslint'])).toBe('not selected');
    expect(selectTool('knip', config, opts({ skipKnip: true }), undefined, ['eslint'])).toBe(
      'skipped by flag'
    );
    expect(selectTool('structurelint', config, opts())).toBe('not configured');
    expect(selectTool('eslint', config, opts())).toBe('run');
  });
});
