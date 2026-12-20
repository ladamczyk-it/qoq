import { stripVTControlCharacters } from 'node:util';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { execute } from './index.ts';
import { createLogStore } from './runner/logStore.ts';
import { formatLogsHint } from './runner/summary.ts';

import type { TToolRunner } from './runner/dagScheduler.ts';
import type { ILastRunMetadata } from './runner/logStore.ts';
import type { IToolOutcome, TToolName } from './runner/types.ts';
import type { IExecutorOptions, IModulesConfig } from './types.ts';
import type { Mock } from 'vitest';

const pool = vi.hoisted(() => ({ run: vi.fn<TToolRunner>() }));

vi.mock('./runner/workerPool.ts', () => ({
  WorkerPool: class {
    run = pool.run;
    close = vi.fn().mockResolvedValue(undefined);
  },
}));

const selfcheck = vi.hoisted(() => ({ runTool: vi.fn(), getWarnings: vi.fn() }));

vi.mock('./basic/BasicExecutor.ts', () => ({
  BasicExecutor: class {
    runTool = selfcheck.runTool;
    getWarnings = selfcheck.getWarnings;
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

const store = vi.hoisted(() => ({
  record: vi.fn(),
  hasLog: vi.fn<(tool: string) => boolean>(),
  write: vi.fn<(metadata: unknown) => void>(),
}));

vi.mock('./runner/logStore.ts', () => ({ createLogStore: vi.fn(() => store) }));

const done = (overrides: Partial<IToolOutcome> = {}): IToolOutcome => ({
  status: 'done',
  durationMs: 0,
  suggestedSkills: [],
  ...overrides,
});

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

const outcomes: Partial<Record<TToolName, IToolOutcome>> = {};

const stdoutText = (): string =>
  (process.stdout.write as unknown as Mock).mock.calls
    .map(([chunk]) => stripVTControlCharacters(String(chunk)))
    .join('');

const originalIsTTY = process.stdout.isTTY;

const writtenMetadata = (): ILastRunMetadata => store.write.mock.calls[0]![0] as ILastRunMetadata;

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  process.stdout.isTTY = false;
  process.exitCode = undefined;
  for (const tool of Object.keys(outcomes)) {
    delete outcomes[tool as TToolName];
  }
  store.record.mockReset();
  store.hasLog.mockReset().mockImplementation((tool) => tool === 'eslint');
  store.write.mockReset();
  selfcheck.runTool.mockReset().mockResolvedValue({});
  selfcheck.getWarnings.mockReset().mockReturnValue({ lines: [], hasRemovedEntries: false });
  vi.mocked(createLogStore).mockClear();
  pool.run.mockReset().mockImplementation(({ tool }, { onOutput }) => {
    if (tool === 'eslint') {
      onOutput('stdout', 'x');
    }

    return Promise.resolve(outcomes[tool] ?? done());
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  process.stdout.isTTY = originalIsTTY;
  process.exitCode = undefined;
});

describe('execute — logs', () => {
  it("should record every tool's output", async () => {
    outcomes.eslint = done({ status: 'findings', durationMs: 1500, metric: '2 errors' });
    outcomes.knip = done({ status: 'skipped', durationMs: 0, reason: 'disabled' });

    await execute(config, baseOptions);

    expect(store.record).toHaveBeenCalledExactlyOnceWith('eslint', 'x');
    expect(store.write).toHaveBeenCalledOnce();

    const metadata = writtenMetadata();

    expect(metadata.exitCode).toBe(process.exitCode ?? 0);
    expect(metadata.exitCode).toBe(EExitCode.ERROR);
    expect(metadata.sumToolDurationMs).toBe(1500);
    expect(metadata.wallDurationMs).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(metadata.timestamp))).toBe(false);
    expect(metadata.tools.map(({ tool }) => tool)).toStrictEqual([
      'knip',
      'format',
      'eslint',
      'jscpd',
      'structurelint',
      'skillslint',
      'justify-disable',
      'outdated',
    ]);
    expect(metadata.tools[0]).toStrictEqual({
      tool: 'knip',
      displayName: 'Knip',
      status: 'skipped',
      durationMs: 0,
      reason: 'disabled',
      hasLog: false,
    });
    expect(metadata.tools[2]).toStrictEqual({
      tool: 'eslint',
      displayName: 'Eslint',
      status: 'findings',
      durationMs: 1500,
      metric: '2 errors',
      hasLog: true,
    });
    expect(metadata.tools[1]).toStrictEqual({
      tool: 'format',
      displayName: 'Format',
      status: 'done',
      durationMs: 0,
      hasLog: false,
    });
  });

  it('should leave unconfigured stylelint out of the run', async () => {
    await execute(config, baseOptions);

    expect(pool.run.mock.calls.map(([{ tool }]) => tool)).toContain('jscpd');
    expect(stdoutText()).not.toContain('Stylelint');
  });

  it('should record exit code 2 when a tool crashes', async () => {
    outcomes.knip = done({ status: 'crashed', reason: 'boom' });

    await execute(config, baseOptions);

    expect(writtenMetadata().exitCode).toBe(EExitCode.EXCEPTION);
    expect(process.exitCode).toBe(EExitCode.EXCEPTION);
  });

  it('should keep logs under --json', async () => {
    await execute(config, { ...baseOptions, json: 'report' });

    expect(store.write).toHaveBeenCalledOnce();
    expect(store.record).toHaveBeenCalledExactlyOnceWith('eslint', 'x');
  });

  it('should write the logs before the summary', async () => {
    await execute(config, baseOptions);

    const { calls, invocationCallOrder } = (process.stdout.write as unknown as Mock).mock;
    const footerIndex = calls.findIndex(([chunk]) =>
      String(chunk).includes('Total execution time')
    );

    expect(store.write.mock.invocationCallOrder[0]).toBeLessThan(invocationCallOrder[footerIndex]!);
  });

  it('should leave logs alone on warmup', async () => {
    await execute(config, { ...baseOptions, warmup: true });

    expect(createLogStore).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
  });

  it('should point at qoq logs after the summary', async () => {
    await execute(config, baseOptions);

    expect(stdoutText().endsWith(formatLogsHint())).toBe(true);
  });

  it('should not point at qoq logs under --json', async () => {
    await execute(config, { ...baseOptions, json: 'report' });

    expect(stdoutText()).not.toContain('qoq logs');
  });

  it('should suppress the timing footer in silent mode', async () => {
    await execute(config, { ...baseOptions, silent: true });

    expect(stdoutText()).not.toContain('Total execution time:');
  });

  it('should print no summary when silent', async () => {
    outcomes.eslint = done({ status: 'findings' });

    await execute(config, { ...baseOptions, silent: true });

    expect(stdoutText()).not.toContain('Eslint');
    expect(stdoutText()).not.toContain('Total execution time:');
  });
});

const stderrText = (): string =>
  (process.stderr.write as unknown as Mock).mock.calls.map(([chunk]) => String(chunk)).join('');

const failWrite = (): void => {
  store.write.mockImplementation(() => {
    throw new Error('EROFS: read-only file system');
  });
};

describe('execute — logs that cannot be written', () => {
  it("should still print the summary when the logs can't be written", async () => {
    failWrite();
    outcomes.eslint = done({ status: 'findings', metric: '2 errors' });

    await expect(execute(config, baseOptions)).resolves.toBeUndefined();

    expect(stdoutText()).toContain('Eslint');
    expect(stdoutText()).toContain('Format');
    expect(stdoutText()).toContain('Total execution time');
  });

  it('should say why the logs are missing', async () => {
    failWrite();

    await execute(config, baseOptions);

    const message = 'Could not save the run logs: EROFS: read-only file system';
    const lines = stderrText()
      .split('\n')
      .filter((line) => line.includes(message));

    expect(lines).toHaveLength(1);

    const { calls, invocationCallOrder } = (process.stderr.write as unknown as Mock).mock;
    const stdoutCalls = (process.stdout.write as unknown as Mock).mock;
    const footerIndex = stdoutCalls.calls.findIndex(([chunk]) =>
      String(chunk).includes('Total execution time')
    );
    const stderrIndex = calls.findIndex(([chunk]) => String(chunk).includes(message));

    expect(invocationCallOrder[stderrIndex]).toBeGreaterThan(
      stdoutCalls.invocationCallOrder[footerIndex]!
    );
  });

  it('should not point at logs that were not written', async () => {
    failWrite();

    await execute(config, baseOptions);

    expect(stdoutText()).not.toContain('qoq logs');
  });

  it("should keep the exit code when the logs can't be written", async () => {
    failWrite();
    outcomes.eslint = done({ status: 'findings' });

    await execute(config, baseOptions);

    expect(process.exitCode).toBe(EExitCode.ERROR);

    process.exitCode = undefined;
    delete outcomes.eslint;

    await execute(config, baseOptions);

    expect(process.exitCode).toBeUndefined();
  });

  it('should stay silent about the logs under silent', async () => {
    failWrite();

    await execute(config, { ...baseOptions, silent: true });

    expect(stderrText()).not.toContain('Could not save');
  });
});

describe('execute — Selfcheck outcome', () => {
  it('should show a Selfcheck crash in the summary', async () => {
    selfcheck.runTool.mockResolvedValue(done({ status: 'crashed', reason: 'boom' }));

    await execute(config, baseOptions);

    const rows = stdoutText().split('\n').filter(Boolean);

    expect(rows.findLast((row) => row.includes('Selfcheck'))).toContain(
      '💥 Selfcheck — crashed: boom'
    );
    expect(rows.findLast((row) => row.includes('Selfcheck'))).toBe(
      rows.filter((row) => row.includes('—')).at(-1)
    );
  });

  it('should fail the run when Selfcheck crashes', async () => {
    selfcheck.runTool.mockResolvedValue(done({ status: 'crashed', reason: 'boom' }));

    await execute(config, baseOptions);

    expect(process.exitCode).toBe(EExitCode.EXCEPTION);
    expect(writtenMetadata().exitCode).toBe(EExitCode.EXCEPTION);
    expect(writtenMetadata().tools.map(({ displayName }) => displayName)).not.toContain(
      'Selfcheck'
    );
  });

  it('should keep a Selfcheck with warnings out of the summary rows', async () => {
    selfcheck.runTool.mockResolvedValue(done());
    selfcheck.getWarnings.mockReturnValue({ lines: ['some warning'], hasRemovedEntries: false });

    await execute(config, baseOptions);

    expect(stdoutText()).toContain('some warning');
    expect(stdoutText()).not.toContain('Selfcheck —');
    expect(process.exitCode).toBeUndefined();
  });
});
