import { writeFileSync } from 'fs';

import { isPackageInstalled } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { PERIODIC_TOOL_PACKAGES } from '../periodic/types.ts';
import { IExecutorOptions } from '../types.ts';

import { CheckTargetExecutor } from './CheckTargetExecutor.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  existsSync: vi.fn(() => false),
  statSync: vi.fn(),
  writeFileSync: vi.fn(),
  rmSync: vi.fn(),
}));

vi.mock('@ladamczyk/qoq-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ladamczyk/qoq-utils')>()),
  isPackageInstalled: vi.fn(),
}));

const { analyzeTarget, formatHumanReport } = vi.hoisted(() => ({
  analyzeTarget: vi.fn(),
  formatHumanReport: vi.fn(),
}));

vi.mock('@ladamczyk/check-target', () => ({ analyzeTarget, formatHumanReport }));

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const config = { ...dummyModulesConfig, modules: { periodic: { every: 14, tools: [] } } };

// Only its identity matters: the executor passes the result through untouched.
const result = { status: 'fail', recommended: 'ES2020' };

describe('CheckTargetExecutor', () => {
  let stdoutMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    stdoutMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    vi.mocked(isPackageInstalled).mockReturnValue(true);
    analyzeTarget.mockResolvedValue(result);
    formatHumanReport.mockReturnValue('REPORT\n');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(writeFileSync).mockReset();
    analyzeTarget.mockReset();
    formatHumanReport.mockReset();
  });

  it('is named check-target', () => {
    const executor = new CheckTargetExecutor(config, true, true);

    expect(executor['getCommandName']()).toBe('check-target');
    expect(executor.getName()).toBe('Check-target');
  });

  it('runs with tool defaults', async () => {
    await new CheckTargetExecutor(config, true, true).run(baseOptions);

    expect(analyzeTarget).toHaveBeenCalledExactlyOnceWith({});
  });

  it('prints the report', async () => {
    await new CheckTargetExecutor(config, false, true).run(baseOptions);

    expect(formatHumanReport).toHaveBeenCalledWith(result);
    expect(stdoutMock).toHaveBeenCalledWith('REPORT\n');
  });

  it('prints the readable output beside the JSON report', async () => {
    await new CheckTargetExecutor(config, false, true).run({
      ...baseOptions,
      json: 'true',
      output: '/r',
    });

    expect(writeFileSync).toHaveBeenCalledWith(
      '/r/check-target-report.json',
      JSON.stringify(result)
    );
    expect(stdoutMock).toHaveBeenCalledWith('REPORT\n');
  });

  it('prints nothing when silent under --json', async () => {
    await new CheckTargetExecutor(config, true, true).run({
      ...baseOptions,
      json: 'true',
      output: '/r',
    });

    expect(writeFileSync).toHaveBeenCalledWith(
      '/r/check-target-report.json',
      JSON.stringify(result)
    );
    expect(stdoutMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ skipped: false, suggestedTarget: 'es2022' }, 'done', 'suggests es2022', true],
    [{ skipped: true }, 'done', 'no suggestion', undefined],
    [{ skipped: false, suggestedTarget: null }, 'done', 'no suggestion', undefined],
  ])('reports the suggested target for %j', async (analysis, status, metric, isAdvisory) => {
    analyzeTarget.mockResolvedValue(analysis);

    const outcome = await new CheckTargetExecutor(config, true, true).runTool(baseOptions);

    expect(outcome).toMatchObject({ status, metric });
    expect(outcome.isAdvisory).toBe(isAdvisory);
  });

  it('is in the periodic table', () => {
    expect(PERIODIC_TOOL_PACKAGES['check-target']).toBe('@ladamczyk/check-target');
  });
});
