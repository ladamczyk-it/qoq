import { stripVTControlCharacters } from 'node:util';

import { EExitCode } from '@ladamczyk/qoq-utils';
import prompts from 'prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { printSkillHint, shouldShowSkillHint, suggestSkill } from '../helpers/skillHint.ts';
import { askStatsConsent, sendStats } from '../helpers/stats.ts';

import { execute, getConfig, loadModulesConfig, scan } from './index.ts';
import { IExecutorOptions, IModulesConfig } from './types.ts';

import type { IToolOutcome } from './runner/types.ts';
import type { Mock } from 'vitest';

const executors = vi.hoisted(() => {
  const make = (name: string) => {
    const runTool = vi.fn();
    const getWarnings = vi.fn();
    const spy = vi.fn();

    class StubExecutor {
      runTool = runTool;
      getWarnings = getWarnings;

      constructor(...args: unknown[]) {
        spy(...args);
      }

      getName(): string {
        return name;
      }
    }

    return { runTool, getWarnings, spy, ctor: StubExecutor };
  };

  return {
    outdated: make('Outdated'),
    knip: make('Knip'),
    prettier: make('Prettier'),
    jscpd: make('JSCPD'),
    eslint: make('Eslint'),
    stylelint: make('Stylelint'),
    structurelint: make('Structurelint'),
    skillslint: make('Skillslint'),
    justifyDisable: make('Justify-disable'),
    checkEngine: make('Check-engine'),
    checkTarget: make('Check-target'),
    basic: make('Selfcheck'),
  };
});

const scanExecutor = vi.hoisted(() => {
  const run = vi.fn();
  const ctor = vi.fn(function () {
    return { run };
  });

  return { run, ctor };
});

vi.mock('./outdated/OutdatedExecutor.ts', () => ({
  OutdatedExecutor: executors.outdated.ctor,
}));
vi.mock('./check-engine/CheckEngineExecutor.ts', () => ({
  CheckEngineExecutor: executors.checkEngine.ctor,
}));
vi.mock('./check-target/CheckTargetExecutor.ts', () => ({
  CheckTargetExecutor: executors.checkTarget.ctor,
}));
vi.mock('./basic/BasicExecutor.ts', () => ({ BasicExecutor: executors.basic.ctor }));
vi.mock('./knip/KnipExecutor.ts', () => ({ KnipExecutor: executors.knip.ctor }));
vi.mock('./prettier/PrettierExecutor.ts', () => ({ PrettierExecutor: executors.prettier.ctor }));
vi.mock('./jscpd/JscpdExecutor.ts', () => ({ JscpdExecutor: executors.jscpd.ctor }));
vi.mock('./eslint/EslintExecutor.ts', () => ({ EslintExecutor: executors.eslint.ctor }));
vi.mock('./stylelint/StylelintExecutor.ts', () => ({
  StylelintExecutor: executors.stylelint.ctor,
}));
vi.mock('./structurelint/StructurelintExecutor.ts', () => ({
  StructurelintExecutor: executors.structurelint.ctor,
}));
vi.mock('./skillslint/SkillslintExecutor.ts', () => ({
  SkillslintExecutor: executors.skillslint.ctor,
}));

vi.mock('./justify-disable/JustifyDisableExecutor.ts', () => ({
  JustifyDisableExecutor: executors.justifyDisable.ctor,
}));

const cosmiconfigSearch = vi.hoisted(() => vi.fn());

vi.mock('cosmiconfig', () => ({ cosmiconfig: () => ({ search: cosmiconfigSearch }) }));

vi.mock('./scan/ScanExecutor.ts', () => ({ ScanExecutor: scanExecutor.ctor }));
vi.mock('../helpers/skillHint.ts', () => ({
  printSkillHint: vi.fn(),
  shouldShowSkillHint: vi.fn().mockReturnValue(false),
  suggestSkill: vi.fn(),
}));
vi.mock('../helpers/stats.ts', () => ({
  askStatsConsent: vi.fn(),
  getUsedOptions: vi.fn().mockReturnValue([]),
  sendStats: vi.fn(),
  writeStatsConsent: vi.fn(),
}));

const done = (overrides: Partial<IToolOutcome> = {}): IToolOutcome => ({
  status: 'done',
  durationMs: 0,
  suggestedSkills: [],
  ...overrides,
});

const writtenTo = (stream: NodeJS.WriteStream): string =>
  (stream.write as unknown as Mock).mock.calls.map(([chunk]) => String(chunk)).join('');

const stdoutText = (): string => stripVTControlCharacters(writtenTo(process.stdout));

const stderrText = (): string => stripVTControlCharacters(writtenTo(process.stderr));

const noWarnings = { lines: [], hasRemovedEntries: false };

const resetStubs = () =>
  Object.values(executors).forEach((stub) => {
    stub.runTool.mockResolvedValue(done());
    stub.getWarnings.mockReturnValue(noWarnings);
    stub.spy.mockClear();
  });

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const configWithLinters: IModulesConfig = {
  ...dummyModulesConfig,
  modules: {
    stylelint: { strict: false },
    structurelint: { structure: [] },
    skillslint: { path: './skills' },
    justifyDisable: {},
    periodic: { every: 14, tools: ['outdated', 'check-engine', 'check-target'] },
  },
};

describe('execute', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    resetStubs();
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.values(executors).forEach((stub) => stub.runTool.mockReset());
    process.exitCode = undefined;
  });

  it('should run every enabled tool when no skip flags are set', async () => {
    await execute(configWithLinters, baseOptions);

    Object.values(executors).forEach((stub) => {
      expect(stub.runTool).toHaveBeenCalledOnce();
    });
  });

  it('should skip tools whose skip flag is set', async () => {
    await execute(configWithLinters, {
      ...baseOptions,
      skipOutdated: true,
      skipKnip: true,
      skipPrettier: true,
      skipJscpd: true,
      skipEslint: true,
      skipStylelint: true,
      skipStructurelint: true,
      skipSkillslint: true,
    });

    expect(executors.outdated.runTool).not.toHaveBeenCalled();
    expect(executors.knip.runTool).not.toHaveBeenCalled();
    expect(executors.prettier.runTool).not.toHaveBeenCalled();
    expect(executors.jscpd.runTool).not.toHaveBeenCalled();
    expect(executors.eslint.runTool).not.toHaveBeenCalled();
    expect(executors.stylelint.runTool).not.toHaveBeenCalled();
    expect(executors.structurelint.runTool).not.toHaveBeenCalled();
    expect(executors.skillslint.runTool).not.toHaveBeenCalled();
  });

  it('should not run stylelint, structurelint or skillslint when they are absent from the config', async () => {
    await execute(dummyModulesConfig, baseOptions);

    expect(executors.stylelint.runTool).not.toHaveBeenCalled();
    expect(executors.structurelint.runTool).not.toHaveBeenCalled();
    expect(executors.skillslint.runTool).not.toHaveBeenCalled();
    expect(executors.eslint.runTool).toHaveBeenCalledOnce();
  });

  it('should only run the tools named in the tools filter', async () => {
    await execute(configWithLinters, baseOptions, undefined, ['eslint']);

    expect(executors.eslint.runTool).toHaveBeenCalledOnce();
    expect(executors.outdated.runTool).not.toHaveBeenCalled();
    expect(executors.prettier.runTool).not.toHaveBeenCalled();
    expect(executors.stylelint.runTool).not.toHaveBeenCalled();
  });

  it('should forward the files argument to each executor run', async () => {
    const files = ['src/a.ts', 'src/b.ts'];

    await execute(configWithLinters, baseOptions, files);

    expect(executors.eslint.runTool).toHaveBeenCalledWith(baseOptions, files);
    expect(executors.outdated.runTool).not.toHaveBeenCalled();
  });

  it('should flag a findings outcome and report it as a summary row', async () => {
    executors.eslint.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBe(EExitCode.ERROR);
    expect(stdoutText()).toContain('✖ Eslint — findings');
  });

  it('should leave the exit code untouched when every tool succeeds', async () => {
    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBeUndefined();
  });

  it('should print the timing footer when messages are not hidden', async () => {
    const stdoutMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await execute(configWithLinters, baseOptions);

    expect(stdoutMock).toHaveBeenCalledWith(expect.stringContaining('Total execution time:'));
  });

  it('should suppress the timing footer in silent mode', async () => {
    const stdoutMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await execute(configWithLinters, { ...baseOptions, silent: true });

    expect(stdoutMock).not.toHaveBeenCalledWith(expect.stringContaining('Total execution time:'));
  });

  it('should run justify-disable after skillslint when modules.justifyDisable is set', async () => {
    await execute(configWithLinters, baseOptions);

    expect(executors.justifyDisable.runTool).toHaveBeenCalledOnce();
    expect(executors.justifyDisable.runTool.mock.invocationCallOrder[0]).toBeGreaterThan(
      executors.skillslint.runTool.mock.invocationCallOrder[0]!
    );
  });

  it('should not run justify-disable when modules.justifyDisable is absent from the config', async () => {
    await execute(dummyModulesConfig, baseOptions);

    expect(executors.justifyDisable.runTool).not.toHaveBeenCalled();
  });

  it('should not run justify-disable when skipJustifyDisable is set', async () => {
    await execute(configWithLinters, { ...baseOptions, skipJustifyDisable: true });

    expect(executors.justifyDisable.runTool).not.toHaveBeenCalled();
  });

  it('should run only justify-disable when it is the sole tool named in the tools filter', async () => {
    await execute(configWithLinters, baseOptions, undefined, ['justify-disable']);

    expect(executors.justifyDisable.runTool).toHaveBeenCalledOnce();
    expect(executors.eslint.runTool).not.toHaveBeenCalled();
    expect(executors.skillslint.runTool).not.toHaveBeenCalled();
  });

  it('should set exitCode to ERROR and suggest the fix skill when justify-disable fails', async () => {
    executors.justifyDisable.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBe(EExitCode.ERROR);
    expect(suggestSkill).toHaveBeenCalledWith('fix');
  });
});

describe('execute — periodic', () => {
  const withPeriodic = (periodic: unknown): IModulesConfig =>
    ({
      ...dummyModulesConfig,
      modules: { ...dummyModulesConfig.modules, periodic },
    }) as IModulesConfig;

  let exitMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    exitMock = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

    resetStubs();
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.values(executors).forEach((stub) => stub.runTool.mockReset());
    process.exitCode = undefined;
  });

  it('runs periodic tools last', async () => {
    await execute(
      {
        ...dummyModulesConfig,
        modules: { justifyDisable: {}, periodic: { every: 14, tools: ['outdated'] } },
      },
      baseOptions
    );

    const [outdated] = executors.outdated.runTool.mock.invocationCallOrder;

    expect(outdated).toBeGreaterThan(executors.justifyDisable.runTool.mock.invocationCallOrder[0]!);
    expect(outdated).toBeLessThan(executors.basic.runTool.mock.invocationCallOrder[0]!);
  });

  it('runs every periodic tool last, in table order', async () => {
    await execute(
      {
        ...dummyModulesConfig,
        modules: {
          justifyDisable: {},
          periodic: { every: 14, tools: ['outdated', 'check-engine', 'check-target'] },
        },
      },
      baseOptions
    );

    const justifyDisable = executors.justifyDisable.runTool.mock.invocationCallOrder[0]!;
    const outdated = executors.outdated.runTool.mock.invocationCallOrder[0]!;
    const checkEngine = executors.checkEngine.runTool.mock.invocationCallOrder[0]!;
    const checkTarget = executors.checkTarget.runTool.mock.invocationCallOrder[0]!;
    const selfcheck = executors.basic.runTool.mock.invocationCallOrder[0]!;

    expect(justifyDisable).toBeLessThan(outdated);
    expect(outdated).toBeLessThan(checkEngine);
    expect(checkEngine).toBeLessThan(checkTarget);
    expect(checkTarget).toBeLessThan(selfcheck);
  });

  it('skips a periodic tool that is not enabled', async () => {
    await execute(withPeriodic({ every: 14, tools: [] }), baseOptions);

    expect(executors.outdated.runTool).not.toHaveBeenCalled();
  });

  it('never runs periodic tools in staged', async () => {
    await execute(withPeriodic({ every: 14, tools: ['outdated'] }), baseOptions, ['a.ts']);

    expect(executors.outdated.runTool).not.toHaveBeenCalled();
  });

  it('never runs check-engine in staged', async () => {
    await execute(withPeriodic({ every: 14, tools: ['check-engine'] }), baseOptions, ['a.ts']);

    expect(executors.checkEngine.runTool).not.toHaveBeenCalled();
  });

  it('honours --skip-outdated', async () => {
    await execute(withPeriodic({ every: 14, tools: ['outdated'] }), {
      ...baseOptions,
      skipOutdated: true,
    });

    expect(executors.outdated.runTool).not.toHaveBeenCalled();
  });

  it('runs a named periodic tool ignoring the lock', async () => {
    await execute(withPeriodic({ every: 14, tools: [] }), baseOptions, undefined, ['outdated']);

    expect(executors.outdated.spy.mock.calls[0]![3]).toBe(true);
    expect(executors.outdated.runTool).toHaveBeenCalledOnce();
    expect(executors.eslint.runTool).not.toHaveBeenCalled();
  });

  it('runs a named check-target ignoring the lock', async () => {
    await execute(withPeriodic({ every: 14, tools: [] }), baseOptions, undefined, ['check-target']);

    expect(executors.checkTarget.spy.mock.calls[0]![3]).toBe(true);
    expect(executors.checkTarget.runTool).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'an unknown periodic tool',
      { every: 14, tools: ['outdatd'] },
      undefined,
      'Invalid `periodic.tools` entry "outdatd". Allowed values: outdated, check-engine, check-target.\n',
    ],
    [
      'a non-array periodic.tools',
      { every: 14, tools: 'outdated' },
      undefined,
      'Invalid `periodic.tools`: expected an array of tool names.',
    ],
    [
      'a negative period',
      { every: -1, tools: [] },
      undefined,
      'Invalid `periodic.every`: -1. Expected a whole number of days, 0 or more.',
    ],
    [
      'a fractional period',
      { every: 1.5, tools: [] },
      undefined,
      'Invalid `periodic.every`: 1.5. Expected a whole number of days, 0 or more.',
    ],
    [
      'a string period',
      { every: '7', tools: [] },
      undefined,
      'Invalid `periodic.every`: "7". Expected a whole number of days, 0 or more.',
    ],
    [
      'npm as a tool name',
      { every: 14, tools: [] },
      ['npm'],
      'Unknown tool "npm". Per-run tools: knip, prettier, jscpd, eslint, stylelint, structurelint, skillslint, justify-disable. Periodic tools: outdated, check-engine, check-target.\n`npm` was removed: run `qoq outdated`, or add \'outdated\' to `periodic.tools`.',
    ],
    [
      'an unknown tool name',
      { every: 14, tools: [] },
      ['foo'],
      'Unknown tool "foo". Per-run tools: knip, prettier, jscpd, eslint, stylelint, structurelint, skillslint, justify-disable. Periodic tools: outdated, check-engine, check-target.',
    ],
  ])('refuses %s', async (_name, periodic, tools, message) => {
    await execute(withPeriodic(periodic), baseOptions, undefined, tools);

    expect(process.exitCode).toBe(2);
    expect(stderrText()).toContain(message);
    expect(exitMock).not.toHaveBeenCalled();
    Object.values(executors).forEach((stub) => expect(stub.runTool).not.toHaveBeenCalled());
  });

  it('does not validate periodic config in staged', async () => {
    await execute(withPeriodic({ every: 14, tools: ['outdatd'] }), baseOptions, ['a.ts']);

    expect(process.exitCode).toBeUndefined();
    expect(stderrText()).not.toContain('Invalid');
    expect(executors.eslint.runTool).toHaveBeenCalledOnce();
  });
});

describe('execute — summary', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    resetStubs();
    process.exitCode = undefined;
    vi.mocked(suggestSkill).mockClear();
    vi.mocked(printSkillHint).mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.values(executors).forEach((stub) => stub.runTool.mockReset());
    process.exitCode = undefined;
  });

  it('should finish the run and exit 2 when a tool crashes', async () => {
    executors.structurelint.runTool.mockResolvedValue(
      done({ status: 'crashed', reason: 'no structure' })
    );

    await execute(configWithLinters, baseOptions);

    expect(executors.skillslint.runTool).toHaveBeenCalledOnce();
    expect(executors.justifyDisable.runTool).toHaveBeenCalledOnce();
    expect(executors.outdated.runTool).toHaveBeenCalledOnce();
    expect(executors.checkEngine.runTool).toHaveBeenCalledOnce();
    expect(executors.checkTarget.runTool).toHaveBeenCalledOnce();
    expect(executors.basic.runTool).toHaveBeenCalledOnce();
    expect(stdoutText()).toContain('💥 Structurelint — crashed: no structure');
    expect(process.exitCode).toBe(2);
  });

  it('should exit 1 on findings and 0 when clean', async () => {
    executors.eslint.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBe(1);

    process.exitCode = undefined;
    executors.eslint.runTool.mockResolvedValue(done());
    executors.knip.runTool.mockResolvedValue(done({ status: 'skipped', reason: 'nothing to do' }));

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBeUndefined();
  });

  it('should list pre-skipped tools with their reason', async () => {
    const modules = { ...configWithLinters.modules };
    delete modules.structurelint;
    const config: IModulesConfig = { ...configWithLinters, modules };

    await execute(config, { ...baseOptions, skipStylelint: true });

    expect(executors.stylelint.runTool).not.toHaveBeenCalled();
    expect(stdoutText()).toContain('⊘ Stylelint — skipped: skipped by flag');
    expect(stdoutText()).toContain('⊘ Structurelint — skipped: not configured');

    await execute(configWithLinters, baseOptions, undefined, ['eslint']);

    expect(stdoutText()).toContain('⊘ Knip — skipped: not selected');
  });

  it('should show listed periodic tools and omit the rest', async () => {
    executors.outdated.runTool.mockResolvedValue(done({ status: 'skipped', reason: 'not due' }));

    await execute(
      { ...configWithLinters, modules: { periodic: { every: 14, tools: ['outdated'] } } },
      baseOptions
    );

    expect(stdoutText()).toContain('⊘ Outdated — skipped: not due');
    expect(stdoutText()).not.toContain('Check-engine');
    expect(stdoutText()).not.toContain('Check-target');
    expect(executors.checkEngine.runTool).not.toHaveBeenCalled();
    expect(executors.checkTarget.runTool).not.toHaveBeenCalled();
  });

  it('should omit periodic tools on staged', async () => {
    await execute(configWithLinters, baseOptions, ['a.ts']);

    expect(executors.outdated.runTool).not.toHaveBeenCalled();
    expect(executors.checkEngine.runTool).not.toHaveBeenCalled();
    expect(executors.checkTarget.runTool).not.toHaveBeenCalled();
    expect(stdoutText()).not.toContain('Outdated');
    expect(stdoutText()).not.toContain('Check-');
  });

  it('should put Selfcheck warnings in the summary', async () => {
    executors.basic.getWarnings.mockReturnValue({
      lines: ['a = 1 — matches the tool default'],
      hasRemovedEntries: false,
    });

    await execute(configWithLinters, baseOptions);

    expect(stdoutText()).toContain('Config health check found 1 redundant entry:');
    expect(executors.basic.runTool).toHaveBeenCalledWith(baseOptions, undefined, {});
    expect(process.exitCode).toBeUndefined();
  });

  it('should merge suggested skills from outcomes', async () => {
    executors.eslint.runTool.mockResolvedValue(
      done({ status: 'findings', suggestedSkills: ['fix'] })
    );
    executors.jscpd.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, baseOptions);

    expect(suggestSkill).toHaveBeenCalledWith('fix');
    expect(suggestSkill).toHaveBeenCalledWith('refactor');
  });

  it.each([
    ['knip', executors.knip],
    ['structurelint', executors.structurelint],
    ['justify-disable', executors.justifyDisable],
  ])('should suggest fix when only %s has findings', async (_name, stub) => {
    stub.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, baseOptions);

    expect(suggestSkill).toHaveBeenCalledExactlyOnceWith('fix');
  });

  describe('skill hint', () => {
    beforeEach(() => {
      vi.mocked(shouldShowSkillHint).mockReturnValue(true);
    });

    afterEach(() => {
      vi.mocked(shouldShowSkillHint).mockReturnValue(false);
      vi.mocked(printSkillHint).mockClear();
    });

    it('should print the hint once, between the summary and the footer', async () => {
      await execute(configWithLinters, baseOptions);

      const { calls, invocationCallOrder } = (process.stdout.write as unknown as Mock).mock;
      const orderOf = (text: string) =>
        invocationCallOrder[calls.findIndex(([chunk]) => String(chunk).includes(text))]!;

      expect(printSkillHint).toHaveBeenCalledOnce();

      const [hintOrder] = vi.mocked(printSkillHint).mock.invocationCallOrder;

      expect(orderOf('Knip')).toBeLessThan(hintOrder!);
      expect(hintOrder).toBeLessThan(orderOf('Total execution time:'));
    });

    it('should not print the hint on staged', async () => {
      await execute(configWithLinters, baseOptions, ['a.ts']);

      expect(printSkillHint).not.toHaveBeenCalled();
    });

    it('should not print the hint when silent', async () => {
      await execute(configWithLinters, { ...baseOptions, silent: true });

      expect(printSkillHint).not.toHaveBeenCalled();
    });
  });

  it('should replace the found-errors lines with the summary', async () => {
    executors.eslint.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, baseOptions);

    expect(stdoutText()).not.toContain('QoQ found some');
    expect(stderrText()).not.toContain('QoQ found some');
  });

  it('should print no summary when silent', async () => {
    executors.eslint.runTool.mockResolvedValue(done({ status: 'findings' }));

    await execute(configWithLinters, { ...baseOptions, silent: true });

    expect(stdoutText()).not.toContain('Eslint');
    expect(stdoutText()).not.toContain('Total execution time:');
  });
});

describe('scan', () => {
  beforeEach(() => {
    scanExecutor.run.mockResolvedValue(EExitCode.OK);
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.clearAllMocks();
    process.exitCode = undefined;
  });

  it('should set exitCode to 1 when the scan resolves ERROR', async () => {
    scanExecutor.run.mockResolvedValue(EExitCode.ERROR);

    await scan(dummyModulesConfig, baseOptions);

    expect(process.exitCode).toBe(1);
  });

  it('should leave exitCode unset when the scan resolves OK', async () => {
    await scan(dummyModulesConfig, baseOptions);

    expect(process.exitCode).toBeUndefined();
  });

  it('should construct ScanExecutor with config, silent, false and timeout', async () => {
    await scan(dummyModulesConfig, { ...baseOptions, silent: true }, 5000);

    expect(scanExecutor.ctor).toHaveBeenCalledWith(dummyModulesConfig, true, false, 5000);
    expect(scanExecutor.run).toHaveBeenCalledWith({ ...baseOptions, silent: true });
  });

  it('should send stats when stats is enabled', async () => {
    await scan({ ...dummyModulesConfig, stats: true }, baseOptions);

    expect(sendStats).toHaveBeenCalledOnce();
  });

  it('should not send stats when stats is disabled', async () => {
    await scan({ ...dummyModulesConfig, stats: false }, baseOptions);

    expect(sendStats).not.toHaveBeenCalled();
  });

  it('should never construct ScanExecutor from execute()', async () => {
    resetStubs();

    await execute(configWithLinters, { ...baseOptions, silent: true });

    expect(scanExecutor.ctor).not.toHaveBeenCalled();
  });
});

describe('getConfig', () => {
  it('should map the qoq.config justifyDisable block into modules.justifyDisable', async () => {
    cosmiconfigSearch.mockResolvedValue({
      config: { justifyDisable: { severity: 'error' } },
      filepath: 'qoq.config.js',
    });

    const modulesConfig = await getConfig(dummyModulesConfig.workspaces, true);

    expect(modulesConfig.modules.justifyDisable).toStrictEqual({ severity: 'error' });
  });
});

describe('loadModulesConfig', () => {
  const originalIsTTY = process.stdout.isTTY;

  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(prompts, 'prompt').mockResolvedValue({ config: false });
    vi.mocked(askStatsConsent).mockClear();
    process.stdout.isTTY = true;
  });

  afterEach(() => {
    process.stdout.isTTY = originalIsTTY;
    vi.restoreAllMocks();
  });

  it('should load the config quietly', async () => {
    const config = { justifyDisable: { severity: 'error' } };
    cosmiconfigSearch.mockResolvedValue({ config, filepath: 'qoq.config.js' });

    const modulesConfig = await loadModulesConfig(['packages/*']);

    expect(modulesConfig.workspaces).toStrictEqual(['packages/*']);
    expect(modulesConfig.rawConfig).toBe(config);
    expect(prompts.prompt).not.toHaveBeenCalled();
    expect(askStatsConsent).not.toHaveBeenCalled();
    expect(stderrText()).toBe('');
  });

  it('should fall back to defaults silently', async () => {
    cosmiconfigSearch.mockResolvedValue(null);

    const modulesConfig = await loadModulesConfig();

    expect(modulesConfig.rawConfig).toStrictEqual({});
    expect(prompts.prompt).not.toHaveBeenCalled();
    expect(stderrText()).toBe('');
  });
});
