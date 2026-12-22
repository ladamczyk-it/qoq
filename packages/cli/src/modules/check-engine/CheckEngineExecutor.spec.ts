import { readFileSync, writeFileSync } from 'fs';

import { EExitCode, isPackageInstalled } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { PERIODIC_TOOL_PACKAGES } from '../periodic/types.ts';
import { IExecutorOptions } from '../types.ts';

import { CheckEngineExecutor } from './CheckEngineExecutor.ts';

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

const { check, formatHuman } = vi.hoisted(() => ({ check: vi.fn(), formatHuman: vi.fn() }));

vi.mock('@ladamczyk/check-engine', () => ({ check, formatHuman }));

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const config = { ...dummyModulesConfig, modules: { periodic: { every: 14, tools: [] } } };

describe('CheckEngineExecutor', () => {
  let stdoutMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    stdoutMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    vi.mocked(isPackageInstalled).mockReturnValue(true);
    check.mockResolvedValue({ ok: true, lts: null, workspaces: [] });
    formatHuman.mockReturnValue('REPORT\n');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(writeFileSync).mockReset();
    check.mockReset();
    formatHuman.mockReset();
  });

  it('is named check-engine', () => {
    const executor = new CheckEngineExecutor(config, true, true);

    expect(executor['getCommandName']()).toBe('check-engine');
    expect(executor.getName()).toBe('Check-engine');
  });

  it('runs with tool defaults', async () => {
    await new CheckEngineExecutor(config, true, true).run(baseOptions);

    expect(check).toHaveBeenCalledExactlyOnceWith();
  });

  it('prints the report and never fails', async () => {
    const workspaces = [{ path: '.', status: 'fail' }];
    check.mockResolvedValue({ ok: false, lts: null, workspaces });

    await expect(new CheckEngineExecutor(config, false, true).run(baseOptions)).resolves.toBe(
      EExitCode.OK
    );

    expect(formatHuman).toHaveBeenCalledWith(workspaces);
    expect(stdoutMock).toHaveBeenCalledWith('REPORT\n');
  });

  it('prints the readable output beside the JSON report', async () => {
    const report = { ok: false, lts: null, workspaces: [{ path: '.', status: 'fail' }] };
    check.mockResolvedValue(report);

    await new CheckEngineExecutor(config, false, true).run({
      ...baseOptions,
      json: 'true',
      output: '/r',
    });

    expect(writeFileSync).toHaveBeenCalledWith(
      '/r/check-engine-report.json',
      JSON.stringify(report)
    );
    expect(stdoutMock).toHaveBeenCalledWith('REPORT\n');
  });

  it('prints nothing when silent under --json', async () => {
    const report = { ok: false, lts: null, workspaces: [{ path: '.', status: 'fail' }] };
    check.mockResolvedValue(report);

    await new CheckEngineExecutor(config, true, true).run({
      ...baseOptions,
      json: 'true',
      output: '/r',
    });

    expect(writeFileSync).toHaveBeenCalledWith(
      '/r/check-engine-report.json',
      JSON.stringify(report)
    );
    expect(stdoutMock).not.toHaveBeenCalled();
  });

  it('reports the failing workspace count', async () => {
    const workspaces = [{ status: 'pass' }, { status: 'fail' }, { status: 'fail' }];
    check.mockResolvedValue({ ok: false, lts: null, workspaces });

    await expect(
      new CheckEngineExecutor(config, true, true).runTool(baseOptions)
    ).resolves.toMatchObject({
      status: 'done',
      metric: '2 of 3 workspaces fail',
      isAdvisory: true,
    });

    check.mockResolvedValue({
      ok: true,
      lts: null,
      workspaces: workspaces.map(() => ({ status: 'pass' })),
    });

    const clean = await new CheckEngineExecutor(config, true, true).runTool(baseOptions);

    expect(clean).toMatchObject({ metric: '0 of 3 workspaces fail' });
    expect(clean).not.toHaveProperty('isAdvisory');
  });

  it('is in the periodic table', () => {
    expect(PERIODIC_TOOL_PACKAGES['check-engine']).toBe('@ladamczyk/check-engine');
  });

  it('is an optional peer that excludes releases without check()', () => {
    const { peerDependencies, peerDependenciesMeta } = JSON.parse(
      readFileSync(new URL('../../../package.json', import.meta.url), 'utf-8')
    );
    const range: string = peerDependencies['@ladamczyk/check-engine'];

    expect(peerDependenciesMeta['@ladamczyk/check-engine']).toStrictEqual({ optional: true });
    // A caret range excludes 7.8.1 exactly when its floor is above it.
    expect(range.startsWith('^')).toBe(true);
    expect(range.slice(1).localeCompare('7.8.1', 'en', { numeric: true })).toBe(1);
  });
});
