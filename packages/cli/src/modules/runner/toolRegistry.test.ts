import { describe, expect, it, vi } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';

import {
  createExecutor,
  selectTool,
  TOOL_MODULE_KEYS,
  TOOL_NAMES,
  TOOL_SKIP_OPTIONS,
} from './toolRegistry.ts';

import type { IExecutorOptions, IModulesConfig } from '../types.ts';

const outdatedCtor = vi.hoisted(() => vi.fn());

vi.mock('../outdated/OutdatedExecutor.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../outdated/OutdatedExecutor.ts')>();

  return {
    OutdatedExecutor: class extends actual.OutdatedExecutor {
      constructor(...args: ConstructorParameters<typeof actual.OutdatedExecutor>) {
        super(...args);
        outdatedCtor(...args);
      }
    },
  };
});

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
      'format',
      'lint',
      'stylelint',
      'jscpd',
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
      format: 'skipFormat',
      jscpd: 'skipJscpd',
      lint: 'skipLint',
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
    expect(selectTool('outdated', withPeriodic(['outdated']), options, undefined, ['lint'])).toBe(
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
    expect(selectTool('knip', config, opts(), undefined, ['lint'])).toBe('not selected');
    expect(selectTool('knip', config, opts({ skipKnip: true }), undefined, ['lint'])).toBe(
      'skipped by flag'
    );
    expect(selectTool('lint', config, opts())).toBe('run');
  });

  it('should give unconfigured stylelint no row', () => {
    expect(selectTool('stylelint', dummyModulesConfig, opts())).toBe('no row');
    expect(selectTool('stylelint', dummyModulesConfig, opts({ skipStylelint: true }))).toBe(
      'no row'
    );
    expect(selectTool('stylelint', dummyModulesConfig, opts(), undefined, ['lint'])).toBe('no row');
  });

  it.each(['structurelint', 'skillslint', 'justify-disable'] as const)(
    'should give unconfigured %s a row only when named',
    (tool) => {
      expect(selectTool(tool, dummyModulesConfig, opts())).toBe('no row');
      expect(selectTool(tool, dummyModulesConfig, opts(), undefined, ['lint'])).toBe('no row');
      expect(selectTool(tool, dummyModulesConfig, opts(), undefined, [tool])).toBe(
        'not configured'
      );
    }
  );

  it('should explain a named stylelint without config', () => {
    const withBlock = { ...dummyModulesConfig, modules: { stylelint: {} } } as IModulesConfig;

    expect(selectTool('stylelint', dummyModulesConfig, opts(), undefined, ['stylelint'])).toBe(
      'not configured'
    );
    expect(selectTool('stylelint', withBlock, opts(), undefined, ['stylelint'])).toBe('run');
  });

  it("builds every tool's executor", () => {
    const names = TOOL_NAMES.map((tool) =>
      createExecutor(tool, dummyModulesConfig, { silent: true, ignoreLock: false }).getName()
    );

    expect(names).toStrictEqual([
      'Knip',
      'Format',
      'Lint',
      'Stylelint',
      'JSCPD',
      'Structurelint',
      'Skillslint',
      'Justify-disable',
      'Outdated',
      'Check-engine',
      'Check-target',
    ]);
  });

  it('passes ignoreLock to periodic tools', () => {
    createExecutor('outdated', dummyModulesConfig, { silent: false, ignoreLock: true });

    expect(outdatedCtor).toHaveBeenCalledWith(dummyModulesConfig, false, false, true);
  });
});
