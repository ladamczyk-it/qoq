import { stripVTControlCharacters } from 'node:util';

import { EExitCode } from '@ladamczyk/qoq-utils';
import prompts from 'prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { printSkillHint, shouldShowSkillHint, suggestSkill } from '../helpers/skillHint.ts';
import { askStatsConsent, sendStats } from '../helpers/stats.ts';

import { execute, getConfig, loadModulesConfig, scan } from './index.ts';
import { IExecutorOptions, IModulesConfig } from './types.ts';

import type { TToolRunner } from './runner/dagScheduler.ts';
import type { IToolOutcome, TToolName } from './runner/types.ts';
import type { Mock } from 'vitest';

const pool = vi.hoisted(() => ({ construct: vi.fn(), run: vi.fn<TToolRunner>(), close: vi.fn() }));

vi.mock('./runner/workerPool.ts', () => ({
  WorkerPool: class {
    run = pool.run;
    close = pool.close;

    constructor(opts: unknown) {
      pool.construct(opts);
    }
  },
}));

const selfcheck = vi.hoisted(() => ({ runTool: vi.fn(), getWarnings: vi.fn() }));

vi.mock('./basic/BasicExecutor.ts', () => ({
  BasicExecutor: class {
    runTool = selfcheck.runTool;
    getWarnings = selfcheck.getWarnings;
  },
}));

const scanExecutor = vi.hoisted(() => {
  const run = vi.fn();
  const ctor = vi.fn(function () {
    return { run };
  });

  return { run, ctor };
});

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

const writesTo = (stream: NodeJS.WriteStream): string[] =>
  (stream.write as unknown as Mock).mock.calls.map(([chunk]) =>
    stripVTControlCharacters(String(chunk))
  );

const stdoutText = (): string => writesTo(process.stdout).join('');

const stderrText = (): string => writesTo(process.stderr).join('');

const noWarnings = { lines: [], hasRemovedEntries: false };

const ALL_TOOLS: TToolName[] = [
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
];

const allToolsExcept = (...excluded: TToolName[]): TToolName[] =>
  ALL_TOOLS.filter((tool) => !excluded.includes(tool)).toSorted();

let outcomes: Partial<Record<TToolName, IToolOutcome>> = {};

const requests = (): Array<Parameters<TToolRunner>[0]> =>
  pool.run.mock.calls.map(([request]) => request);

const toolsRun = (): TToolName[] => requests().map(({ tool }) => tool);

const resetRun = () => {
  outcomes = {};
  pool.construct.mockReset();
  pool.close.mockReset().mockResolvedValue(undefined);
  pool.run.mockReset().mockImplementation(({ tool }, { onOutput }) => {
    onOutput('stdout', `output of ${tool}\n`);

    return Promise.resolve(outcomes[tool] ?? done());
  });
  selfcheck.runTool.mockReset().mockResolvedValue(done());
  selfcheck.getWarnings.mockReset().mockReturnValue(noWarnings);
};

const originalIsTTY = process.stdout.isTTY;

const setUpRun = () => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  process.stdout.isTTY = false;
  resetRun();
  process.exitCode = undefined;
  vi.mocked(suggestSkill).mockClear();
  vi.mocked(printSkillHint).mockClear();
};

const tearDownRun = () => {
  vi.restoreAllMocks();
  process.stdout.isTTY = originalIsTTY;
  process.exitCode = undefined;
};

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

const withPeriodic = (periodic: unknown): IModulesConfig =>
  ({
    ...dummyModulesConfig,
    modules: { ...dummyModulesConfig.modules, periodic },
  }) as IModulesConfig;

describe('execute — pool', () => {
  beforeEach(setUpRun);
  afterEach(tearDownRun);

  it('should run tools through a pool sized by concurrency', async () => {
    await execute(
      {
        ...configWithLinters,
        workspaces: ['packages/*'],
        modules: { ...configWithLinters.modules, periodic: { every: 14, tools: ['outdated'] } },
      },
      { ...baseOptions, concurrency: 3, skipStylelint: true }
    );

    expect(pool.construct).toHaveBeenCalledExactlyOnceWith({ size: 3, workspaces: ['packages/*'] });
    expect(toolsRun().toSorted()).toStrictEqual(
      allToolsExcept('stylelint', 'check-engine', 'check-target')
    );
    expect(stdoutText()).not.toContain('Check-');

    await execute(configWithLinters, { ...baseOptions, concurrency: 'off' });

    expect(pool.construct).toHaveBeenLastCalledWith(expect.objectContaining({ size: 1 }));
  });

  it('should skip crash dependents and exit 2', async () => {
    outcomes.knip = done({ status: 'crashed', reason: 'no config' });

    await execute(configWithLinters, baseOptions);

    expect(toolsRun().toSorted()).toStrictEqual(
      allToolsExcept('prettier', 'eslint', 'stylelint', 'jscpd')
    );

    for (const name of ['Prettier', 'Eslint', 'Stylelint', 'JSCPD']) {
      expect(stdoutText()).toContain(`⊘ ${name} — skipped: upstream crashed`);
    }

    expect(process.exitCode).toBe(2);
  });

  it('should run past a skipped tool', async () => {
    await execute(configWithLinters, { ...baseOptions, skipPrettier: true });

    expect(toolsRun()).not.toContain('prettier');
    expect(toolsRun()).toContain('eslint');
    expect(toolsRun()).toContain('stylelint');
  });

  it('should run and report every tool under --fix', async () => {
    outcomes.jscpd = done({ status: 'findings', metric: '2.1% dup' });

    await execute(configWithLinters, { ...baseOptions, fix: true });

    expect(toolsRun().toSorted()).toStrictEqual(allToolsExcept());
    expect(requests().every(({ options }) => options.fix)).toBe(true);
    expect(stdoutText()).toContain('✖ JSCPD — 2.1% dup');
    expect(process.exitCode).toBe(1);

    pool.run.mockClear();
    await execute(configWithLinters, { ...baseOptions, fix: false });

    expect(toolsRun().toSorted()).toStrictEqual(allToolsExcept());
  });

  it('should print only crash reasons under --json', async () => {
    selfcheck.getWarnings.mockReturnValue({
      lines: ['a = 1 — matches the tool default'],
      hasRemovedEntries: false,
    });
    outcomes.eslint = done({ status: 'findings' });

    await execute(configWithLinters, { ...baseOptions, json: 'report' });

    expect(writesTo(process.stdout)).toStrictEqual([]);
    expect(writesTo(process.stderr)).toStrictEqual([]);

    outcomes.structurelint = done({ status: 'crashed', reason: 'no structure' });

    await execute(configWithLinters, { ...baseOptions, json: 'report' });

    expect(writesTo(process.stdout)).toStrictEqual([]);
    expect(writesTo(process.stderr)).toStrictEqual(['Structurelint crashed: no structure\n']);
  });

  it.each([
    ['should report plainly when not on a TTY', false],
    ['should report plainly on a TTY until the interactive view exists', true],
  ])('%s', async (_title, isTTY) => {
    process.stdout.isTTY = isTTY;
    outcomes.eslint = done({ durationMs: 2000 });

    await execute(configWithLinters, baseOptions);

    const writes = writesTo(process.stdout);
    const liveRows = writes.slice(0, ALL_TOOLS.length);

    expect(liveRows.map((row) => row.split(' ')[1]!.toLowerCase()).toSorted()).toStrictEqual(
      allToolsExcept()
    );
    expect(writes.findIndex((text) => text.includes('Total execution time:'))).toBeGreaterThan(
      ALL_TOOLS.length - 1
    );
    expect(writes.at(-1)).toContain('sum of tools 2.0s');
  });

  it('should always close the pool', async () => {
    await execute(configWithLinters, baseOptions);

    expect(pool.close).toHaveBeenCalledOnce();

    pool.close.mockClear();
    pool.run.mockRejectedValueOnce(new Error('worker gone'));
    await execute(configWithLinters, baseOptions);

    expect(pool.close).toHaveBeenCalledOnce();
    expect(stdoutText()).toContain('💥 Knip — crashed: worker gone');
  });

  it('should close the pool when writing a row fails', async () => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => {
      throw new Error('EPIPE');
    });

    await expect(execute(configWithLinters, { ...baseOptions, skipKnip: true })).rejects.toThrow(
      'EPIPE'
    );

    expect(pool.close).toHaveBeenCalledOnce();
  });

  it('should ignore the lock of a named periodic tool', async () => {
    await execute(withPeriodic({ every: 14, tools: [] }), baseOptions, undefined, ['outdated']);

    expect(requests()).toStrictEqual([
      { tool: 'outdated', options: baseOptions, ignoreLock: true },
    ]);
  });

  it('should keep the lock of a periodic tool that is only configured', async () => {
    await execute(withPeriodic({ every: 14, tools: ['outdated'] }), baseOptions);

    expect(requests().find(({ tool }) => tool === 'outdated')?.ignoreLock).toBe(false);
  });

  it('should validate the periodic config before the pool', async () => {
    await execute(withPeriodic({ every: -1, tools: [] }), baseOptions);

    expect(pool.construct).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(2);
  });
});

describe('execute', () => {
  beforeEach(setUpRun);
  afterEach(tearDownRun);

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

    expect(toolsRun()).toStrictEqual(['justify-disable', 'check-engine', 'check-target']);
  });

  it('should not run tools that are absent from the config', async () => {
    await execute(dummyModulesConfig, baseOptions);

    expect(toolsRun()).toStrictEqual(['knip', 'prettier', 'eslint', 'jscpd']);
  });

  it.each(['eslint', 'justify-disable'])('should run only %s when it is named', async (tool) => {
    await execute(configWithLinters, baseOptions, undefined, [tool]);

    expect(toolsRun()).toStrictEqual([tool]);
  });

  it('should forward the files argument to each tool run', async () => {
    const files = ['src/a.ts', 'src/b.ts'];

    await execute(configWithLinters, baseOptions, files);

    expect(requests()).toContainEqual({
      tool: 'eslint',
      options: baseOptions,
      files,
      ignoreLock: false,
    });
    expect(requests().every((request) => request.files === files)).toBe(true);
    expect(toolsRun()).not.toContain('outdated');
  });

  it('should flag a findings outcome and report it as a summary row', async () => {
    outcomes.eslint = done({ status: 'findings' });

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBe(EExitCode.ERROR);
    expect(stdoutText()).toContain('✖ Eslint — findings');
  });

  it('should leave the exit code untouched when every tool succeeds', async () => {
    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBeUndefined();
  });

  it('should suppress the timing footer in silent mode', async () => {
    await execute(configWithLinters, { ...baseOptions, silent: true });

    expect(stdoutText()).not.toContain('Total execution time:');
  });

  it('should run justify-disable after the linters under --fix', async () => {
    await execute(configWithLinters, { ...baseOptions, fix: true });

    const order = toolsRun();

    expect(order).toContain('justify-disable');
    expect(order.indexOf('justify-disable')).toBeGreaterThan(order.indexOf('eslint'));
    expect(order.indexOf('justify-disable')).toBeGreaterThan(order.indexOf('stylelint'));
  });

  it('should not run justify-disable when skipJustifyDisable is set', async () => {
    await execute(configWithLinters, { ...baseOptions, skipJustifyDisable: true });

    expect(toolsRun().toSorted()).toStrictEqual(allToolsExcept('justify-disable'));
  });

  it('should set exitCode to ERROR and suggest the fix skill when justify-disable fails', async () => {
    outcomes['justify-disable'] = done({ status: 'findings' });

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBe(EExitCode.ERROR);
    expect(suggestSkill).toHaveBeenCalledWith('fix');
  });
});

describe('execute — periodic', () => {
  let exitMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setUpRun();
    exitMock = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  });

  afterEach(tearDownRun);

  it('runs every periodic tool last, in table order', async () => {
    await execute(configWithLinters, baseOptions);

    expect(toolsRun().slice(-3)).toStrictEqual(['outdated', 'check-engine', 'check-target']);
    expect(pool.run.mock.invocationCallOrder.at(-1)).toBeLessThan(
      selfcheck.runTool.mock.invocationCallOrder[0]!
    );
  });

  it.each<[string, string[], Partial<IExecutorOptions>, string[] | undefined]>([
    ['that is not enabled', [], {}, undefined],
    ['in staged', ['outdated', 'check-engine'], {}, ['a.ts']],
    ['under --skip-outdated', ['outdated'], { skipOutdated: true }, undefined],
  ])('never runs a periodic tool %s', async (_name, tools, options, files) => {
    await execute(withPeriodic({ every: 14, tools }), { ...baseOptions, ...options }, files);

    expect(toolsRun()).toStrictEqual(['knip', 'prettier', 'eslint', 'jscpd']);
  });

  it('runs a named check-target ignoring the lock', async () => {
    await execute(withPeriodic({ every: 14, tools: [] }), baseOptions, undefined, ['check-target']);

    expect(requests()).toStrictEqual([
      { tool: 'check-target', options: baseOptions, ignoreLock: true },
    ]);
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
    expect(pool.construct).not.toHaveBeenCalled();
    expect(selfcheck.runTool).not.toHaveBeenCalled();
  });

  it('does not validate periodic config in staged', async () => {
    await execute(withPeriodic({ every: 14, tools: ['outdatd'] }), baseOptions, ['a.ts']);

    expect(process.exitCode).toBeUndefined();
    expect(stderrText()).not.toContain('Invalid');
    expect(toolsRun()).toContain('eslint');
  });
});

describe('execute — summary', () => {
  beforeEach(setUpRun);
  afterEach(tearDownRun);

  it('should finish the run and exit 2 when a tool crashes', async () => {
    outcomes.structurelint = done({ status: 'crashed', reason: 'no structure' });

    await execute(configWithLinters, baseOptions);

    expect(toolsRun().toSorted()).toStrictEqual(allToolsExcept());
    expect(selfcheck.runTool).toHaveBeenCalledOnce();
    expect(stdoutText()).toContain('💥 Structurelint — crashed: no structure');
    expect(process.exitCode).toBe(2);
  });

  it('should exit 1 on findings and 0 when clean', async () => {
    outcomes.eslint = done({ status: 'findings' });

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBe(1);

    process.exitCode = undefined;
    outcomes.eslint = done();
    outcomes.knip = done({ status: 'skipped', reason: 'nothing to do' });

    await execute(configWithLinters, baseOptions);

    expect(process.exitCode).toBeUndefined();
  });

  it('should list pre-skipped tools with their reason', async () => {
    const modules = { ...configWithLinters.modules };
    delete modules.structurelint;
    const config: IModulesConfig = { ...configWithLinters, modules };

    await execute(config, { ...baseOptions, skipStylelint: true });

    expect(toolsRun()).toContain('eslint');
    expect(toolsRun()).not.toContain('stylelint');
    expect(stdoutText()).toContain('⊘ Stylelint — skipped: skipped by flag');
    expect(stdoutText()).toContain('⊘ Structurelint — skipped: not configured');

    await execute(configWithLinters, baseOptions, undefined, ['eslint']);

    expect(stdoutText()).toContain('⊘ Knip — skipped: not selected');
  });

  it('should show listed periodic tools and omit the rest', async () => {
    outcomes.outdated = done({ status: 'skipped', reason: 'not due' });

    await execute(
      { ...configWithLinters, modules: { periodic: { every: 14, tools: ['outdated'] } } },
      baseOptions
    );

    expect(stdoutText()).toContain('⊘ Outdated — skipped: not due');
    expect(stdoutText()).not.toContain('Check-engine');
    expect(stdoutText()).not.toContain('Check-target');
    expect(toolsRun()).toContain('outdated');
    expect(toolsRun()).not.toContain('check-engine');
    expect(toolsRun()).not.toContain('check-target');
  });

  it('should omit periodic tools on staged', async () => {
    await execute(configWithLinters, baseOptions, ['a.ts']);

    expect(toolsRun().toSorted()).toStrictEqual(
      allToolsExcept('outdated', 'check-engine', 'check-target')
    );
    expect(stdoutText()).not.toContain('Outdated');
    expect(stdoutText()).not.toContain('Check-');
  });

  it('should keep the summary in table order whatever finishes first', async () => {
    await execute(configWithLinters, baseOptions);

    const summary = stdoutText()
      .split('\n')
      .slice(ALL_TOOLS.length, ALL_TOOLS.length * 2);

    expect(toolsRun().indexOf('eslint')).toBeLessThan(toolsRun().indexOf('jscpd'));
    expect(summary.map((row) => row.split(' ')[1]!.toLowerCase())).toStrictEqual(ALL_TOOLS);
  });

  it('should put Selfcheck warnings in the summary', async () => {
    selfcheck.getWarnings.mockReturnValue({
      lines: ['a = 1 — matches the tool default'],
      hasRemovedEntries: false,
    });

    await execute(configWithLinters, baseOptions);

    expect(stdoutText()).toContain('Config health check found 1 redundant entry:');
    expect(selfcheck.runTool).toHaveBeenCalledWith(baseOptions, undefined, {});
    expect(process.exitCode).toBeUndefined();
  });

  it('should merge suggested skills from outcomes', async () => {
    outcomes.eslint = done({ status: 'findings', suggestedSkills: ['fix'] });
    outcomes.jscpd = done({ status: 'findings' });

    await execute(configWithLinters, baseOptions);

    expect(suggestSkill).toHaveBeenCalledWith('fix');
    expect(suggestSkill).toHaveBeenCalledWith('refactor');
  });

  it.each(['knip', 'structurelint', 'justify-disable'] as const)(
    'should suggest fix when only %s has findings',
    async (tool) => {
      outcomes[tool] = done({ status: 'findings' });

      await execute(configWithLinters, baseOptions);

      expect(suggestSkill).toHaveBeenCalledExactlyOnceWith('fix');
    }
  );

  describe('skill hint', () => {
    beforeEach(() => {
      vi.mocked(shouldShowSkillHint).mockReturnValue(true);
    });

    afterEach(() => {
      vi.mocked(shouldShowSkillHint).mockReturnValue(false);
    });

    it('should print the hint once, after the footer', async () => {
      await execute(configWithLinters, baseOptions);

      const { calls, invocationCallOrder } = (process.stdout.write as unknown as Mock).mock;
      const orderOf = (text: string) =>
        invocationCallOrder[calls.findIndex(([chunk]) => String(chunk).includes(text))]!;

      expect(printSkillHint).toHaveBeenCalledOnce();

      const [hintOrder] = vi.mocked(printSkillHint).mock.invocationCallOrder;

      expect(orderOf('Knip')).toBeLessThan(orderOf('Total execution time:'));
      expect(orderOf('Total execution time:')).toBeLessThan(hintOrder!);
    });

    it.each([
      ['on staged', {}, ['a.ts']],
      ['when silent', { silent: true }, undefined],
      ['under --json', { json: 'report' }, undefined],
    ])('should not print the hint %s', async (_name, options, files) => {
      await execute(configWithLinters, { ...baseOptions, ...options }, files);

      expect(printSkillHint).not.toHaveBeenCalled();
    });
  });

  it('should print the output of a failing tool between the live rows and the footer', async () => {
    outcomes.eslint = done({ status: 'findings' });

    await execute(configWithLinters, baseOptions);

    expect(writesTo(process.stdout)[ALL_TOOLS.length]).toBe('\n── Eslint ──\noutput of eslint\n');
    expect(writesTo(process.stdout).at(-1)).toContain('Total execution time:');
  });

  it('should print no summary when silent', async () => {
    outcomes.eslint = done({ status: 'findings' });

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
    resetRun();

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
