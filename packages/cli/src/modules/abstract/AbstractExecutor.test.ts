import { existsSync, rmSync, writeFileSync } from 'fs';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { ExecutorCrashError } from '../../helpers/exceptions/ExecutorCrashError.ts';
import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { suggestSkill, drainSuggestedSkills } from '../../helpers/skillHint.ts';
import { IToolOutcome } from '../runner/types.ts';
import { IExecutorOptions } from '../types.ts';

import { AbstractExecutor } from './AbstractExecutor.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  existsSync: vi.fn(),
  rmSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

// Minimal test double: the template's five hooks and nothing else, so a failure
// here is a failure of run() itself rather than of any tool's own logic.
class TestExecutor extends AbstractExecutor<string> {
  static readonly CACHE_PATH = '.qoq-test.cache';

  executed: { args: string[]; context: string } | undefined;

  constructor(
    modulesConfig = dummyModulesConfig,
    private readonly onPrepare: () => string = () => 'context',
    silent = true,
    hideTimer = true,
    private readonly onExecute: (self: TestExecutor) => EExitCode = () => EExitCode.OK
  ) {
    super(modulesConfig, silent, hideTimer);
  }

  report(output: string): void {
    this.writeReport({ ok: true }, output);
  }

  protected getCommandName(): string {
    return 'testtool';
  }

  protected getCommandArgs(): string[] {
    return ['--base'];
  }

  protected getCachePath(): string | undefined {
    return TestExecutor.CACHE_PATH;
  }

  crash(message: string): never {
    return this.failWithCrash(message);
  }

  prepareFailure(error: unknown): never {
    return this.handlePrepareError(error);
  }

  noteMetric(value: string): void {
    this.reportMetric(value);
  }

  protected prepare(args: string[]): Promise<string> {
    args.push('--from-prepare');

    return Promise.resolve(this.onPrepare());
  }

  protected execute(
    args: string[],
    _options: IExecutorOptions,
    context: string
  ): Promise<EExitCode> {
    this.executed = { args, context };

    return Promise.resolve(this.onExecute(this));
  }
}

const baseOptions: IExecutorOptions = {
  output: 'report-out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const maybeNoteMetric = (
  shouldReport: () => boolean,
  self: { noteMetric(metric: string): void }
): EExitCode => {
  if (shouldReport()) {
    self.noteMetric('3 problems');
  }

  return EExitCode.ERROR;
};

describe('AbstractExecutor', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(existsSync).mockReset();
    vi.mocked(rmSync).mockReset();
    vi.mocked(writeFileSync).mockReset();
  });

  describe('run', () => {
    it('should hand prepare()s return value and its args to execute()', async () => {
      const executor = new TestExecutor();

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.OK);
      expect(executor.executed).toStrictEqual({
        args: ['--base', '--from-prepare'],
        context: 'context',
      });
    });

    it('should not share state between two runs of the same executor', async () => {
      const executor = new TestExecutor();

      await executor.run(baseOptions);
      await executor.run(baseOptions);

      // The second run starts from getCommandArgs() again — prepare()'s push does
      // not accumulate, which is what carrying the context through run() buys.
      expect(executor.executed?.args).toStrictEqual(['--base', '--from-prepare']);
    });

    it('should append cache args when caching is enabled', async () => {
      const executor = new TestExecutor();

      await executor.run({ ...baseOptions, disableCache: false });

      expect(executor.executed?.args).toStrictEqual([
        '--base',
        '--cache',
        '--cache-location',
        TestExecutor.CACHE_PATH,
        '--from-prepare',
      ]);
    });

    it('should skip cache args for an executor that declares no cache path', async () => {
      // getCachePath() returning undefined *is* the declaration that this tool
      // has no cache, so enabled caching simply does not apply to it.
      class NoCacheExecutor extends TestExecutor {
        protected getCachePath(): undefined {
          return undefined;
        }
      }

      const executor = new NoCacheExecutor();

      await executor.run({ ...baseOptions, disableCache: false });

      expect(executor.executed?.args).toStrictEqual(['--base', '--from-prepare']);
    });

    it('should clear an existing cache before prepare() during warmup', async () => {
      vi.mocked(existsSync).mockReturnValue(true);
      const executor = new TestExecutor();

      const result = await executor.run({ ...baseOptions, disableCache: false, warmup: true });

      expect(rmSync).toHaveBeenCalledWith(TestExecutor.CACHE_PATH, {
        recursive: true,
        force: true,
      });
      // prepare() still ran (config regeneration is the point of warmup);
      // execute() did not.
      expect(executor.executed).toBeUndefined();
      expect(result).toBe(EExitCode.OK);
    });

    it('should turn a graceful termination thrown by prepare() into OK', async () => {
      const executor = new TestExecutor(dummyModulesConfig, () => {
        throw new TerminateExecutorGracefully();
      });

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.OK);
      expect(executor.executed).toBeUndefined();
    });

    it('should map outcomes back to exit codes', async () => {
      const outcomes: [IToolOutcome['status'], EExitCode][] = [
        ['done', EExitCode.OK],
        ['skipped', EExitCode.OK],
        ['findings', EExitCode.ERROR],
        ['crashed', EExitCode.EXCEPTION],
      ];

      for (const [status, code] of outcomes) {
        const executor = new TestExecutor();

        vi.spyOn(executor, 'runTool').mockResolvedValue({
          status,
          durationMs: 0,
          suggestedSkills: [],
        });

        expect(await executor.run(baseOptions)).toBe(code);
      }
    });

    it('should print the running message and the timer unless silenced', async () => {
      const writeMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const executor = new TestExecutor(dummyModulesConfig, () => 'context', false, false);

      await executor.run(baseOptions);

      expect(writeMock).toHaveBeenCalledWith(expect.stringContaining('Running Testtool'));
      expect(writeMock).toHaveBeenCalledWith(expect.stringContaining('execution time:'));
    });
  });

  describe('runTool', () => {
    const exec = (onExecute: (self: TestExecutor) => EExitCode, silent = true) =>
      new TestExecutor(dummyModulesConfig, () => 'context', silent, silent, onExecute);

    it('maps OK to done', async () => {
      const outcome = await exec(() => EExitCode.OK).runTool(baseOptions);

      expect(outcome).toMatchObject({ status: 'done', suggestedSkills: [] });
      expect(outcome.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('maps a non-OK code to findings', async () => {
      const outcome = await exec(() => EExitCode.ERROR).runTool(baseOptions);

      expect(outcome.status).toBe('findings');
    });

    it('maps a graceful skip to skipped with its reason', async () => {
      const skip = (message: string) =>
        exec(() => {
          throw new TerminateExecutorGracefully(message);
        }).runTool(baseOptions);

      expect(await skip('not configured')).toMatchObject({
        status: 'skipped',
        reason: 'not configured',
      });
      expect(await skip('')).toMatchObject({ status: 'skipped', reason: 'skipped' });
    });

    it('maps failWithCrash to crashed without exiting', async () => {
      const stderrMock = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      const exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      const outcome = await exec((self) => self.crash('bad structure')).runTool(baseOptions);

      expect(outcome).toMatchObject({ status: 'crashed', reason: 'bad structure' });
      expect(stderrMock).toHaveBeenCalledWith(expect.stringContaining('bad structure'));
      expect(exitMock).not.toHaveBeenCalled();
    });

    it('turns a prepare error into a crash', async () => {
      const exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      const executor = new TestExecutor(dummyModulesConfig, () =>
        new TestExecutor().prepareFailure(new Error('x', { cause: new Error('y') }))
      );
      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
      expect(outcome.reason).toBe("Can't load Testtool package config! x Caused by: Error: y");
      expect(exitMock).not.toHaveBeenCalled();
    });

    it('carries the reported metric for one run only', async () => {
      let report = true;
      const executor = exec((self) => maybeNoteMetric(() => report, self));

      expect(await executor.runTool(baseOptions)).toMatchObject({ metric: '3 problems' });

      report = false;

      expect(await executor.runTool(baseOptions)).not.toHaveProperty('metric');
    });

    it('drains the skills its tool suggested', async () => {
      suggestSkill('bump');

      const outcome = await exec(() => {
        suggestSkill('fix');

        return EExitCode.ERROR;
      }).runTool(baseOptions);

      expect(outcome.suggestedSkills).toStrictEqual(['fix']);
      expect(drainSuggestedSkills()).toStrictEqual([]);
    });

    it('frames output only without a reporter', async () => {
      const writeMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

      await exec(() => EExitCode.OK, false).runTool(baseOptions, undefined, {});

      expect(writeMock).not.toHaveBeenCalled();

      await exec(() => EExitCode.OK, false).runTool(baseOptions);

      expect(writeMock).toHaveBeenCalledWith(expect.stringContaining('Running Testtool'));
      expect(writeMock).toHaveBeenCalledWith(expect.stringContaining('execution time:'));
    });

    it('skips execute on warmup', async () => {
      const executor = exec(() => EExitCode.ERROR);
      const outcome = await executor.runTool({ ...baseOptions, warmup: true });

      expect(outcome.status).toBe('done');
      expect(executor.executed).toBeUndefined();
    });

    it('keeps ExecutorCrashError out of the unknown-error path', async () => {
      const stderrMock = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      const outcome = await exec(() => {
        throw new ExecutorCrashError('mine');
      }).runTool(baseOptions);

      expect(stderrMock).not.toHaveBeenCalled();
      expect(outcome.reason).toBe('mine');
    });
  });

  describe('writeReport', () => {
    it('should write the report to <output>/<tool>-report.json', () => {
      new TestExecutor().report('report-out');

      expect(writeFileSync).toHaveBeenCalledWith(
        'report-out/testtool-report.json',
        JSON.stringify({ ok: true })
      );
    });
  });
});

describe('AbstractExecutor crash reporting', () => {
  const exec = (onExecute: () => EExitCode) =>
    new TestExecutor(dummyModulesConfig, () => 'context', true, true, onExecute);

  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should print the reason of an unexpected crash', async () => {
    const stderrMock = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const outcome = await exec(() => {
      throw new TypeError('bad config');
    }).runTool(baseOptions);

    expect(stderrMock).toHaveBeenCalledWith('TypeError: bad config\n');
    expect(stderrMock).not.toHaveBeenCalledWith(expect.stringContaining('Unknown error!'));
    expect(outcome).toMatchObject({ status: 'crashed', reason: 'TypeError: bad config' });
    expect(exitMock).not.toHaveBeenCalled();
  });

  it('should describe a thrown undefined', async () => {
    const outcome = await exec(() => {
      // @todo the spec throws a non-Error on purpose, to cover what runTool does with one
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw undefined;
    }).runTool(baseOptions);

    expect(outcome).toMatchObject({ status: 'crashed', reason: 'undefined' });
  });

  it('should describe a thrown circular object', async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    const outcome = await exec(() => {
      // @todo the spec throws a non-Error on purpose, to cover what runTool does with one
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw circular;
    }).runTool(baseOptions);

    expect(outcome.status).toBe('crashed');
    expect(outcome.reason).not.toBe('');
  });
});
