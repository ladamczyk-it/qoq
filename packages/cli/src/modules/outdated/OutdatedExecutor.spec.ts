import { writeFileSync } from 'fs';

import { EExitCode, isPackageInstalled } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { suggestSkill } from '../../helpers/skillHint.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { OutdatedExecutor } from './OutdatedExecutor.ts';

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

vi.mock('../../helpers/skillHint.ts', () => ({ suggestSkill: vi.fn() }));

const { check, formatTable } = vi.hoisted(() => ({ check: vi.fn(), formatTable: vi.fn() }));

vi.mock('@ladamczyk/outdated', () => ({ check, formatTable }));

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

// `modules.periodic` is typed by a later ticket (C2); until then the config carries it untyped.
const config = { ...dummyModulesConfig, modules: { periodic: { every: 14, tools: [] } } };

const makeExecutor = (silent: boolean): OutdatedExecutor =>
  new OutdatedExecutor(config as unknown as IModulesConfig, silent, true);

describe('OutdatedExecutor', () => {
  let stdoutMock: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    stdoutMock = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    vi.mocked(isPackageInstalled).mockReturnValue(true);
    check.mockResolvedValue({ schemaVersion: 3, packages: [] });
    formatTable.mockReturnValue('TABLE\n');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(writeFileSync).mockReset();
    vi.mocked(suggestSkill).mockReset();
    check.mockReset();
    formatTable.mockReset();
  });

  it('is named outdated', () => {
    const executor = makeExecutor(true);

    expect(executor['getCommandName']()).toBe('outdated');
    expect(executor.getName()).toBe('Outdated');
  });

  it('writes the report verbatim under --json', async () => {
    const result = { schemaVersion: 3, packages: [{ name: 'pkg', flags: ['ok'] }] };
    check.mockResolvedValue(result);

    await makeExecutor(true).run({ ...baseOptions, json: 'true', output: '/r' });

    expect(writeFileSync).toHaveBeenCalledWith('/r/outdated-report.json', JSON.stringify(result));
    expect(formatTable).not.toHaveBeenCalled();
  });

  it('prints the table', async () => {
    await makeExecutor(false).run(baseOptions);

    expect(stdoutMock).toHaveBeenCalledWith('TABLE\n');
    expect(formatTable).toHaveBeenCalledWith(expect.anything(), { now: expect.any(Date) });
  });

  it('suggests bump only when something is outdated or deprecated', async () => {
    check.mockResolvedValue({ schemaVersion: 3, packages: [{ name: 'a', flags: ['ok'] }] });
    await makeExecutor(true).run(baseOptions);

    expect(suggestSkill).not.toHaveBeenCalled();

    check.mockResolvedValue({ schemaVersion: 3, packages: [{ name: 'a', flags: ['deprecated'] }] });
    await makeExecutor(true).run(baseOptions);

    expect(suggestSkill).toHaveBeenCalledWith('bump');
  });

  it('stays advisory when the check fails', async () => {
    check.mockRejectedValue(new Error('offline'));

    await expect(makeExecutor(true).run(baseOptions)).resolves.toBe(EExitCode.OK);
  });
});
