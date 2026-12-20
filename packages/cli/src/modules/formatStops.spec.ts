import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { camelFlags, cli } from '../index.ts';

import { loadModulesConfig } from './index.ts';

import type { TToolRunner } from './runner/dagScheduler.ts';
import type { TToolName } from './runner/types.ts';
import type { Mock } from 'vitest';

const pool = vi.hoisted(() => ({ run: vi.fn<TToolRunner>() }));
const logs = vi.hoisted(() => ({ create: vi.fn(), write: vi.fn() }));
const scanRun = vi.hoisted(() => vi.fn());
const cosmiconfigSearch = vi.hoisted(() => vi.fn());

vi.mock('cosmiconfig', () => ({ cosmiconfig: () => ({ search: cosmiconfigSearch }) }));
vi.mock('./runner/workerPool.ts', () => ({
  WorkerPool: class {
    run = pool.run;
    close = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock('./runner/logStore.ts', () => ({ createLogStore: logs.create }));
vi.mock('./scan/ScanExecutor.ts', () => ({
  ScanExecutor: class {
    run = scanRun;
  },
}));
vi.mock('./basic/BasicExecutor.ts', () => ({
  BasicExecutor: class {
    runTool = vi.fn().mockResolvedValue({});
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

const RENAMED_KEY = "`prettier` was renamed: use `format: { engine: 'prettier', sources }`.";
const RENAMED_PATH = '`configPaths.prettier` was renamed to `configPaths.format`.';

const writesTo = (stream: NodeJS.WriteStream): string =>
  (stream.write as unknown as Mock).mock.calls
    .map(([chunk]) => stripVTControlCharacters(String(chunk)))
    .join('');

const withConfig = (config: Record<string, unknown>): void => {
  cosmiconfigSearch.mockResolvedValue({ filepath: 'qoq.config.js', config });
};

const qoq = async (...args: string[]): Promise<void> => {
  cli.parse(camelFlags(['node', 'qoq', ...args]), { run: false });
  await cli.runMatchedCommand();
};

const toolsRun = (): TToolName[] => pool.run.mock.calls.map(([{ tool }]) => tool);

const originalIsTTY = process.stdout.isTTY;

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  process.stdout.isTTY = false;
  process.exitCode = undefined;
  cosmiconfigSearch.mockReset();
  pool.run.mockReset().mockResolvedValue({ status: 'done', durationMs: 0, suggestedSkills: [] });
  logs.create.mockReset().mockReturnValue({
    record: vi.fn(),
    hasLog: vi.fn(),
    write: logs.write,
  });
  logs.write.mockReset();
  scanRun.mockReset().mockResolvedValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.stdout.isTTY = originalIsTTY;
  process.exitCode = undefined;
});

const outcome = () => ({
  exitCode: process.exitCode,
  stderr: writesTo(process.stderr),
  toolsRun: toolsRun(),
});

const stoppedWith = (...messages: string[]) => ({
  exitCode: 2,
  stderr: `${messages.join('\n')}\n`,
  toolsRun: [],
});

describe('renamed keys', () => {
  it('should stop on a prettier key', async () => {
    withConfig({ prettier: {} });

    await qoq('--check');

    expect(outcome()).toStrictEqual(stoppedWith(RENAMED_KEY));
  });

  it('should stop on configPaths.prettier', async () => {
    withConfig({ format: { engine: 'prettier' }, configPaths: { prettier: '/.prettierrc' } });

    await qoq('--check');

    expect(outcome()).toStrictEqual(stoppedWith(RENAMED_PATH));
  });

  it('should print both messages for both old keys', async () => {
    withConfig({ prettier: {}, configPaths: { prettier: '/.prettierrc' } });

    await qoq('--check');

    expect(outcome()).toStrictEqual(stoppedWith(RENAMED_KEY, RENAMED_PATH));
  });

  it('should stop on a removed npm key', async () => {
    withConfig({ npm: { checkOutdatedEvery: 1 } });

    await qoq('--check');

    expect(outcome()).toStrictEqual(
      stoppedWith("`npm` was removed: use `periodic: { tools: ['outdated'], every }`.")
    );
  });

  it('should stop scan on a removed npm key', async () => {
    withConfig({ npm: { checkOutdatedEvery: 1 } });

    await qoq('scan');

    expect(outcome()).toStrictEqual(
      stoppedWith("`npm` was removed: use `periodic: { tools: ['outdated'], every }`.")
    );
    expect(scanRun).not.toHaveBeenCalled();
  });

  it('should not stop warmup on a removed npm key', async () => {
    withConfig({ npm: { checkOutdatedEvery: 1 } });

    await qoq('--warmup');

    expect(process.exitCode).toBeUndefined();
    expect(toolsRun()).not.toHaveLength(0);
  });
});

describe('format engine', () => {
  it('should stop on an unknown engine', async () => {
    withConfig({ format: { engine: 'x' } });

    await qoq('--check');

    expect(outcome()).toStrictEqual(
      stoppedWith('Invalid `format.engine`: "x". Allowed values: prettier, oxfmt.')
    );
  });

  it('should default the format config path to /oxfmt.config.ts when engine is omitted', async () => {
    withConfig({});

    const { configPaths, modules } = await loadModulesConfig();

    expect(configPaths.format).toBe('/oxfmt.config.ts');
    expect(modules.format?.engine).toBe('oxfmt');
  });

  it('should default to oxfmt without an engine on --check', async () => {
    withConfig({});

    await qoq('--check');

    expect(process.exitCode).toBeUndefined();
    expect(toolsRun()).toContain('format');
  });

  it('should default to oxfmt without an engine on staged', async () => {
    withConfig({});

    await qoq('staged', 'a.ts');

    expect(process.exitCode).toBeUndefined();
    expect(toolsRun()).toContain('format');
  });

  it('should run the other tools without an engine under --skip-format', async () => {
    withConfig({});

    await qoq('--check', '--skip-format');

    expect(process.exitCode).toBeUndefined();
    expect(toolsRun()).toContain('lint');
    expect(toolsRun()).toContain('knip');
    expect(toolsRun()).not.toContain('format');
  });

  it('should run ESLint without an engine when only eslint is named', async () => {
    withConfig({});

    await qoq('lint');

    expect(process.exitCode).toBeUndefined();
    expect(toolsRun()).toStrictEqual(['lint']);
  });
});

describe('json sort deprecation', () => {
  const DEPRECATION =
    '`@ladamczyk/qoq-prettier-with-json-sort` is deprecated: use `@ladamczyk/qoq-prettier`.';
  const originalCwd = process.cwd();
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), 'qoq-deprecation-'));
    writeFileSync(join(projectDir, '.prettierrc'), '"@ladamczyk/qoq-prettier-with-json-sort"');
    process.chdir(projectDir);
    withConfig({ format: { engine: 'prettier' } });
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(projectDir, { recursive: true, force: true });
  });

  it('should print on a passing --check', async () => {
    await qoq('--check');

    expect(process.exitCode).toBeUndefined();
    expect(writesTo(process.stderr)).toContain(DEPRECATION);
  });

  it('should not print under --silent', async () => {
    await qoq('--check', '--silent');

    expect(toolsRun()).toContain('format');
    expect(writesTo(process.stderr)).not.toContain(DEPRECATION);
  });
});

describe('warmup', () => {
  it('should not stop on an old key', async () => {
    withConfig({ prettier: {} });

    await qoq('--warmup');

    expect(process.exitCode).toBeUndefined();
    expect(toolsRun()).not.toHaveLength(0);
  });
});

describe('scan and config', () => {
  it('should stop scan on a prettier key', async () => {
    withConfig({ prettier: {} });

    await qoq('scan');

    expect(outcome()).toStrictEqual(stoppedWith(RENAMED_KEY));
    expect(scanRun).not.toHaveBeenCalled();
  });

  it('should not stop scan without an engine', async () => {
    withConfig({});

    await qoq('scan');

    expect(process.exitCode).toBeUndefined();
    expect(scanRun).toHaveBeenCalledOnce();
  });

  it('should print a config that has a prettier key', async () => {
    withConfig({ prettier: {} });

    cli.parse(['node', 'qoq', 'config', '--json'], { run: false });
    await cli.runMatchedCommand();

    expect(process.exitCode).toBeUndefined();
    expect(JSON.parse(writesTo(process.stdout))).toStrictEqual({
      filepath: 'qoq.config.js',
      config: { prettier: {} },
    });
  });
});

describe('logs', () => {
  it('should leave the previous logs alone on a stopped run', async () => {
    withConfig({ format: { engine: 'x' } });

    await qoq('--check');

    expect(logs.create).not.toHaveBeenCalled();
    expect(logs.write).not.toHaveBeenCalled();
  });
});
