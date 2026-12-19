import { existsSync, rmSync, statSync, writeFileSync } from 'fs';

import { EExitCode, isPackageInstalled } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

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
let reportedMetric: string | undefined;

class StubPeriodicExecutor extends AbstractPeriodicExecutor {
  protected getCommandName(): 'outdated' {
    return 'outdated';
  }

  protected runPeriodicTool(options: IExecutorOptions): Promise<void> {
    if (reportedMetric) {
      this.reportMetric(reportedMetric);
    }

    return runPeriodicTool(options);
  }
}

const LOCK_PATH = expect.stringMatching(/[/\\]bin[/\\]\.outdated-lock$/);
const ONE_DAY_MS = 86400000;
const INSTALL_HINT = 'needs @ladamczyk/outdated: run `npm i -D @ladamczyk/outdated`';

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const configWithEvery = (every: number): IModulesConfig => ({
  ...dummyModulesConfig,
  modules: { periodic: { every, tools: [] } },
});

const givenLockAged = (ageInMilliseconds: number): void => {
  vi.mocked(existsSync).mockReturnValue(true);
  vi.mocked(statSync).mockReturnValue({ mtimeMs: Date.now() - ageInMilliseconds } as never);
};

describe('AbstractPeriodicExecutor', () => {
  let stderrMock: ReturnType<typeof vi.spyOn>;
  let exitMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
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
    vi.mocked(isPackageInstalled).mockReset();
    vi.mocked(statSync).mockReset();
    runPeriodicTool.mockReset();
    reportedMetric = undefined;
  });

  it('exposes the periodic tool table', () => {
    expect(PERIODIC_TOOL_PACKAGES).toStrictEqual({
      outdated: '@ladamczyk/outdated',
      'check-engine': '@ladamczyk/check-engine',
      'check-target': '@ladamczyk/check-target',
    });
  });

  it('runs and writes the lock when there is no lock', async () => {
    await new StubPeriodicExecutor(configWithEvery(14), true, true).run(baseOptions);

    expect(runPeriodicTool).toHaveBeenCalledOnce();
    expect(writeFileSync).toHaveBeenCalledWith(LOCK_PATH, '');
  });

  it('skips when not due', async () => {
    givenLockAged(3 * ONE_DAY_MS);

    const result = await new StubPeriodicExecutor(configWithEvery(14)).run(baseOptions);

    expect(runPeriodicTool).not.toHaveBeenCalled();
    expect(result).toBe(EExitCode.OK);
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

  it('skips with the reason when the check fails', async () => {
    runPeriodicTool.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    const outcome = await new StubPeriodicExecutor(configWithEvery(14)).runTool(baseOptions);

    expect(outcome).toMatchObject({
      status: 'skipped',
      reason: 'check failed: getaddrinfo ENOTFOUND',
    });
    expect(writeFileSync).not.toHaveBeenCalledWith(LOCK_PATH, expect.anything());
    expect(stderrMock).not.toHaveBeenCalledWith(expect.stringContaining('skipped:'));
  });

  it('removes a partial report on failure', async () => {
    runPeriodicTool.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    await new StubPeriodicExecutor(configWithEvery(14), true, true).runTool({
      ...baseOptions,
      json: 'true',
      output: '/r',
    });

    expect(rmSync).toHaveBeenCalledWith('/r/outdated-report.json', { force: true });
  });

  it('treats a failed lock write as a skip', async () => {
    reportedMetric = '2 outdated';
    vi.mocked(writeFileSync).mockImplementation(() => {
      throw new Error("ENOENT: no such file or directory, open '/x/bin/.outdated-lock'");
    });

    const outcome = await new StubPeriodicExecutor(configWithEvery(14)).runTool(baseOptions);

    expect(outcome.status).toBe('skipped');
    expect(outcome.reason).toMatch(/^check failed: /);
    expect(outcome).not.toHaveProperty('metric');
  });

  it('crashes with the install hint when the package is missing', async () => {
    vi.mocked(isPackageInstalled).mockReturnValue(false);

    const outcome = await new StubPeriodicExecutor(configWithEvery(14)).runTool(baseOptions);

    expect(outcome).toMatchObject({ status: 'crashed', reason: INSTALL_HINT });
    expect(stderrMock).toHaveBeenCalledWith(expect.stringContaining(INSTALL_HINT));
    expect(exitMock).not.toHaveBeenCalled();
    expect(runPeriodicTool).not.toHaveBeenCalled();
  });

  it('checks the install before the period', async () => {
    vi.mocked(isPackageInstalled).mockReturnValue(false);
    givenLockAged(ONE_DAY_MS);

    const outcome = await new StubPeriodicExecutor(configWithEvery(14)).runTool(baseOptions);

    expect(outcome).toMatchObject({ status: 'crashed', reason: INSTALL_HINT });
  });

  it('does nothing under warmup', async () => {
    vi.mocked(isPackageInstalled).mockReturnValue(false);

    const outcome = await new StubPeriodicExecutor(configWithEvery(14), true, true).runTool({
      ...baseOptions,
      warmup: true,
    });

    expect(outcome.status).toBe('done');
    expect(isPackageInstalled).not.toHaveBeenCalled();
    expect(runPeriodicTool).not.toHaveBeenCalled();
    expect(stderrMock).not.toHaveBeenCalledWith(expect.stringContaining(INSTALL_HINT));
    expect(exitMock).not.toHaveBeenCalled();
  });
});
