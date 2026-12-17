import { existsSync, rmSync, statSync, writeFileSync } from 'fs';

import { EExitCode, isPackageInstalled } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { PERIODIC_TOOL_PACKAGES } from '../periodic/types.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { AbstractPeriodicExecutor } from './AbstractPeriodicExecutor.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  existsSync: vi.fn(),
  statSync: vi.fn(),
  writeFileSync: vi.fn(),
  rmSync: vi.fn(),
}));

vi.mock('@ladamczyk/qoq-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ladamczyk/qoq-utils')>()),
  isPackageInstalled: vi.fn(),
}));

const runPeriodicTool = vi.fn<(options: IExecutorOptions) => Promise<void>>();

class StubPeriodicExecutor extends AbstractPeriodicExecutor {
  protected getCommandName(): string {
    return 'outdated';
  }

  protected runPeriodicTool(options: IExecutorOptions): Promise<void> {
    return runPeriodicTool(options);
  }
}

const LOCK_PATH = expect.stringMatching(/[/\\]bin[/\\]\.outdated-lock$/);
const ONE_DAY_MS = 86400000;

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

// `modules.periodic` is typed by a later ticket (C2); until then the stub config carries it untyped.
const configWithEvery = (every: number): IModulesConfig =>
  ({
    ...dummyModulesConfig,
    modules: { periodic: { every, tools: [] } },
  }) as IModulesConfig;

const givenLockAged = (ageInMilliseconds: number): void => {
  vi.mocked(existsSync).mockReturnValue(true);
  vi.mocked(statSync).mockReturnValue({ mtimeMs: Date.now() - ageInMilliseconds } as never);
};

describe('AbstractPeriodicExecutor', () => {
  let stdoutMock: ReturnType<typeof vi.spyOn>;
  let stderrMock: ReturnType<typeof vi.spyOn>;
  let exitMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    stdoutMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderrMock = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    vi.mocked(existsSync).mockReturnValue(false);
    vi.mocked(isPackageInstalled).mockReturnValue(true);
    runPeriodicTool.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(writeFileSync).mockReset();
    vi.mocked(rmSync).mockReset();
    vi.mocked(statSync).mockReset();
    runPeriodicTool.mockReset();
  });

  it('exposes the periodic tool table', () => {
    expect(PERIODIC_TOOL_PACKAGES).toStrictEqual({ outdated: '@ladamczyk/outdated' });
  });

  it('runs and writes the lock when there is no lock', async () => {
    await new StubPeriodicExecutor(configWithEvery(14), true, true).run(baseOptions);

    expect(runPeriodicTool).toHaveBeenCalledOnce();
    expect(writeFileSync).toHaveBeenCalledWith(LOCK_PATH, '');
  });

  it('stays silent when not due', async () => {
    givenLockAged(3 * ONE_DAY_MS);

    const result = await new StubPeriodicExecutor(configWithEvery(14)).run(baseOptions);

    expect(runPeriodicTool).not.toHaveBeenCalled();
    expect(result).toBe(EExitCode.OK);
    expect(stdoutMock).not.toHaveBeenCalled();
  });

  it('runs when the lock is older than the period', async () => {
    givenLockAged(8 * ONE_DAY_MS);

    await new StubPeriodicExecutor(configWithEvery(7), true, true).run(baseOptions);

    expect(runPeriodicTool).toHaveBeenCalledOnce();
  });

  it('runs every time when every is 0', async () => {
    givenLockAged(60_000);

    await new StubPeriodicExecutor(configWithEvery(0), true, true).run(baseOptions);

    expect(runPeriodicTool).toHaveBeenCalledOnce();
  });

  it('ignores and keeps the lock when named', async () => {
    givenLockAged(ONE_DAY_MS);

    await new StubPeriodicExecutor(configWithEvery(14), true, true, true).run(baseOptions);

    expect(runPeriodicTool).toHaveBeenCalledOnce();
    expect(writeFileSync).not.toHaveBeenCalledWith(LOCK_PATH, expect.anything());
  });

  it('skips with a warning and no lock on failure', async () => {
    runPeriodicTool.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    const result = await new StubPeriodicExecutor(configWithEvery(14)).run(baseOptions);

    expect(result).toBe(EExitCode.OK);
    expect(stderrMock).toHaveBeenCalledWith(
      expect.stringContaining('Outdated skipped: getaddrinfo ENOTFOUND')
    );
    expect(writeFileSync).not.toHaveBeenCalledWith(LOCK_PATH, expect.anything());
  });

  it('removes a partial report on failure', async () => {
    runPeriodicTool.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    await new StubPeriodicExecutor(configWithEvery(14), true, true).run({
      ...baseOptions,
      json: 'true',
      output: '/r',
    });

    expect(rmSync).toHaveBeenCalledWith('/r/outdated-report.json', { force: true });
  });

  it('treats a failed lock write as a skip', async () => {
    vi.mocked(writeFileSync).mockImplementation(() => {
      throw new Error("ENOENT: no such file or directory, open '/x/bin/.outdated-lock'");
    });

    const result = await new StubPeriodicExecutor(configWithEvery(14)).run(baseOptions);

    expect(result).toBe(EExitCode.OK);
    expect(stderrMock).toHaveBeenCalledWith(expect.stringContaining('skipped'));
  });

  it('fails when the package is missing', async () => {
    vi.mocked(isPackageInstalled).mockReturnValue(false);

    await expect(new StubPeriodicExecutor(configWithEvery(14)).run(baseOptions)).rejects.toThrow(
      TerminateExecutorGracefully
    );

    expect(exitMock).toHaveBeenCalledWith(2);
    expect(stderrMock).toHaveBeenCalledWith(
      expect.stringContaining('npm i -D @ladamczyk/outdated')
    );
    expect(runPeriodicTool).not.toHaveBeenCalled();
  });

  it('checks the install before the period', async () => {
    vi.mocked(isPackageInstalled).mockReturnValue(false);
    givenLockAged(ONE_DAY_MS);

    await expect(new StubPeriodicExecutor(configWithEvery(14)).run(baseOptions)).rejects.toThrow(
      TerminateExecutorGracefully
    );

    expect(exitMock).toHaveBeenCalledWith(2);
  });

  it('does nothing under warmup', async () => {
    vi.mocked(isPackageInstalled).mockReturnValue(false);

    await new StubPeriodicExecutor(configWithEvery(14), true, true).run({
      ...baseOptions,
      warmup: true,
    });

    expect(exitMock).not.toHaveBeenCalled();
    expect(runPeriodicTool).not.toHaveBeenCalled();
  });
});
