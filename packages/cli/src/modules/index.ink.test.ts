import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { execute } from './index.ts';
import { createPlainReporter } from './runner/plainReporter.ts';

import type { TToolRunner } from './runner/dagScheduler.ts';
import type { createInkReporter } from './runner/inkReporter.ts';
import type { IToolOutcome } from './runner/types.ts';
import type { IExecutorOptions, IModulesConfig } from './types.ts';
import type { MockInstance } from 'vitest';

type TInkArgs = Parameters<typeof createInkReporter>[0];

const ink = vi.hoisted(() => ({
  loaded: vi.fn(),
  create: vi.fn<(args: TInkArgs) => Promise<unknown>>(),
  reporter: {
    onToolStart: vi.fn(),
    onToolProgress: vi.fn(),
    onToolOutput: vi.fn(),
    onToolFinish: vi.fn(),
    finish: vi.fn(),
    unmount: vi.fn(),
  },
}));
const selfcheck = vi.hoisted(() => ({ runTool: vi.fn() }));
const pool = vi.hoisted(() => ({ run: vi.fn<TToolRunner>(), close: vi.fn() }));
const store = vi.hoisted(() => ({
  record: vi.fn(),
  hasLog: vi.fn<(tool: string) => boolean>(),
  write: vi.fn<(metadata: unknown) => void>(),
}));

vi.mock('./runner/inkReporter.ts', () => {
  ink.loaded();

  return { createInkReporter: ink.create };
});

vi.mock('./runner/plainReporter.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./runner/plainReporter.ts')>();

  return { ...actual, createPlainReporter: vi.fn(actual.createPlainReporter) };
});

vi.mock('./runner/workerPool.ts', () => ({
  WorkerPool: class {
    run = pool.run;
    close = pool.close;
  },
}));

vi.mock('./basic/BasicExecutor.ts', () => ({
  BasicExecutor: class {
    runTool = selfcheck.runTool;
    getWarnings = vi.fn().mockReturnValue({ lines: [], hasRemovedEntries: false });
  },
}));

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
vi.mock('./runner/logStore.ts', () => ({ createLogStore: vi.fn(() => store) }));

const done: IToolOutcome = { status: 'done', durationMs: 0, suggestedSkills: [] };
const crashed: IToolOutcome = {
  status: 'crashed',
  reason: 'worker pool closed',
  durationMs: 0,
  suggestedSkills: [],
};

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const config: IModulesConfig = {
  ...dummyModulesConfig,
  modules: {
    format: { engine: 'prettier', sources: [] },
    periodic: { every: 14, tools: ['outdated'] },
  },
};

let stdoutWrite: MockInstance<typeof process.stdout.write>;
const originalIsTTY = process.stdout.isTTY;
const originalStdinIsTTY = process.stdin.isTTY;
const originalCI = process.env.CI;

const mountedOptions = (): TInkArgs => ink.create.mock.calls[0]![0];

beforeEach(() => {
  stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  process.stdout.isTTY = true;
  process.stdin.isTTY = true;
  process.exitCode = undefined;
  ink.create.mockReset().mockResolvedValue(ink.reporter);
  for (const fn of Object.values(ink.reporter)) {
    fn.mockReset();
  }
  ink.reporter.finish.mockResolvedValue(undefined);
  selfcheck.runTool.mockReset().mockResolvedValue({});
  pool.close.mockReset().mockResolvedValue(undefined);
  pool.run.mockReset().mockResolvedValue(done);
  store.write.mockReset();
  vi.mocked(createPlainReporter).mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  process.stdout.isTTY = originalIsTTY;
  process.stdin.isTTY = originalStdinIsTTY;
  process.exitCode = undefined;
  if (originalCI === undefined) {
    delete process.env.CI;
  } else {
    process.env.CI = originalCI;
  }
});

describe('execute — interactive run', () => {
  it('should mount the accordion on a TTY', async () => {
    await execute(config, baseOptions);

    expect(ink.create).toHaveBeenCalledOnce();
    expect(createPlainReporter).not.toHaveBeenCalled();

    const { tools, names, stdout, stdin } = mountedOptions();

    expect(tools).toStrictEqual(['knip', 'format', 'lint', 'jscpd', 'outdated']);
    expect(names.lint).toBe('Lint');
    expect(stdout).toBe(process.stdout);
    expect(stdin).toBe(process.stdin);
    expect(ink.reporter.finish).toHaveBeenCalledOnce();
  });

  it.each([
    ['CI is set', { ...baseOptions, ci: true }, undefined],
    ['files are given', baseOptions, ['a.ts']],
    ['json is set', { ...baseOptions, json: 'report' }, undefined],
  ])('should not load ink outside an interactive run when %s', async (_title, options, files) => {
    // A fresh graph: an earlier case may already have loaded the mocked module.
    vi.resetModules();
    ink.loaded.mockClear();
    vi.doMock('./runner/inkReporter.ts', () => {
      ink.loaded();

      return { createInkReporter: ink.create };
    });

    const { execute: freshExecute } = await import('./index.ts');

    await freshExecute(config, options, files);

    expect(ink.create).not.toHaveBeenCalled();
    expect(ink.loaded).not.toHaveBeenCalled();
  });

  it.each([
    ['should report plainly when stdin is not a TTY', true, false],
    ['should report plainly when stdout is not a TTY', false, true],
  ])('%s', async (_title, stdoutIsTTY, stdinIsTTY) => {
    process.stdout.isTTY = stdoutIsTTY;
    process.stdin.isTTY = stdinIsTTY;

    await execute(config, baseOptions);

    expect(ink.create).not.toHaveBeenCalled();
    expect(createPlainReporter).toHaveBeenCalledOnce();
    expect(stdoutWrite).toHaveBeenCalled();
  });

  // Jobs settle only once the pool closes, as terminated workers' do.
  const hangUntilClosed = (trigger: () => void): void => {
    const pending: Array<(outcome: IToolOutcome) => void> = [];
    let isClosed = false;

    pool.close.mockImplementation(() => {
      isClosed = true;
      pending.splice(0).forEach((resolve) => resolve(crashed));

      return Promise.resolve();
    });
    pool.run.mockImplementation(
      () =>
        new Promise((resolve) => {
          if (isClosed) {
            resolve(crashed);

            return;
          }

          pending.push(resolve);
          trigger();
        })
    );
  };

  describe('on ctrl+c', () => {
    beforeEach(() => {
      hangUntilClosed(() => mountedOptions().onAbort());
    });

    it('should abort cleanly on ctrl+c', async () => {
      await execute(config, baseOptions);

      expect(pool.close).toHaveBeenCalled();
      expect(process.exitCode).toBe(130);
      expect(ink.reporter.unmount).toHaveBeenCalled();
      expect(ink.reporter.finish).not.toHaveBeenCalled();
      expect(stdoutWrite).not.toHaveBeenCalled();
      expect(selfcheck.runTool).not.toHaveBeenCalled();
    });

    it('should unmount at the abort, before the pool settles its jobs', async () => {
      await execute(config, baseOptions);

      expect(ink.reporter.unmount.mock.invocationCallOrder[0]).toBeLessThan(
        pool.close.mock.invocationCallOrder[0]!
      );
    });

    it('should keep the previous logs on ctrl+c', async () => {
      await execute(config, baseOptions);

      expect(store.write).not.toHaveBeenCalled();
    });

    it('should not start tools when the abort comes before the pool exists', async () => {
      ink.create.mockImplementation((args) => {
        args.onAbort();

        return Promise.resolve(ink.reporter);
      });
      pool.run.mockResolvedValue(done);

      await execute(config, baseOptions);

      expect(process.exitCode).toBe(130);
      expect(pool.close.mock.invocationCallOrder[0]).toBeLessThan(
        pool.run.mock.invocationCallOrder[0] as number
      );
    });
  });

  it.each(['SIGINT', 'SIGTERM'] as const)('should abort like ctrl+c on %s', async (signal) => {
    const before = process.listenerCount(signal);
    let during = 0;

    hangUntilClosed(() => {
      during = process.listenerCount(signal);
      process.emit(signal);
    });

    await execute(config, baseOptions);

    expect(during).toBe(before + 1);
    expect(process.exitCode).toBe(130);
    expect(pool.close).toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
    expect(process.listenerCount(signal)).toBe(before);
  });

  it('should say the logs above are an excerpt', async () => {
    await execute(config, baseOptions);

    expect(stdoutWrite.mock.calls.map(([chunk]) => String(chunk)).join('')).toContain(
      'Logs above show up to 20 lines per tool.'
    );
  });

  it('should unmount on an unexpected throw', async () => {
    ink.reporter.onToolStart.mockImplementation(() => {
      throw new Error('render failed');
    });

    await expect(execute(config, baseOptions)).rejects.toThrow('render failed');

    expect(ink.reporter.unmount).toHaveBeenCalled();
  });

  it('should remove its signal handlers', async () => {
    const before = { int: process.listenerCount('SIGINT'), term: process.listenerCount('SIGTERM') };

    await execute(config, baseOptions);

    expect(process.listenerCount('SIGINT')).toBe(before.int);
    expect(process.listenerCount('SIGTERM')).toBe(before.term);
  });
});
