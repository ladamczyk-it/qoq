import { execFileSync, spawnSync, type SpawnSyncReturns } from 'child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { stripVTControlCharacters } from 'util';

import { afterEach, beforeEach, describe, it, expect, vi, type MockInstance } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { createExecutor } from '../runner/toolRegistry.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { OxfmtExecutor } from './OxfmtExecutor.ts';
import { PrettierExecutor } from './PrettierExecutor.ts';

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();

  return { ...actual, spawnSync: vi.fn(actual.spawnSync) };
});

const UNFORMATTED = 'const a=1\n';
const FORMATTED = 'const a = 1;\n';

const options: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

let workdir: string;
let cwd: string;
let stderr: MockInstance<typeof process.stderr.write>;

const configFor = (sources: string[]): IModulesConfig => ({
  ...dummyModulesConfig,
  configPaths: { ...dummyModulesConfig.configPaths, format: '/oxfmt.config.ts' },
  modules: { format: { engine: 'oxfmt', sources } },
});

const run = (
  extra: Partial<IExecutorOptions> = {},
  { sources = ['.'], files }: { sources?: string[]; files?: string[] } = {}
): ReturnType<OxfmtExecutor['runTool']> =>
  new OxfmtExecutor(configFor(sources), true, true).runTool(
    { ...options, output: workdir, ...extra },
    files
  );

const write = (file: string, content: string): void => writeFileSync(join(workdir, file), content);
const read = (file: string): string => readFileSync(join(workdir, file), 'utf8');
const report = (): { issues: string[] } =>
  JSON.parse(read('format-report.json')) as { issues: string[] };
const hasReport = (): boolean => existsSync(join(workdir, 'format-report.json'));

const printed = (): string =>
  stripVTControlCharacters(stderr.mock.calls.map(([chunk]) => String(chunk)).join(''));

// A git hook's GIT_DIR would point these commands at the real repository.
const git = (...args: string[]): void => {
  execFileSync('git', args, {
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  });
};

const endListRun = (result: Partial<SpawnSyncReturns<string>>): void => {
  vi.mocked(spawnSync).mockReturnValueOnce(result as SpawnSyncReturns<string>);
};

describe('OxfmtExecutor', () => {
  beforeEach(() => {
    workdir = mkdtempSync(join(tmpdir(), 'qoq-oxfmt-'));
    write('package.json', '{ "type": "module" }\n');
    write(
      'oxfmt.config.ts',
      "export default { ignorePatterns: ['ignored.ts', 'package.json', 'oxfmt.config.ts'] };\n"
    );
    cwd = process.cwd();
    process.chdir(workdir);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    process.chdir(cwd);
    rmSync(workdir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('gives findings with the unformatted file in issues', async () => {
    write('a.ts', UNFORMATTED);

    const outcome = await run({ json: 'true' });

    expect(outcome).toMatchObject({ status: 'findings', metric: '1 unformatted' });
    expect(report()).toStrictEqual({ issues: ['a.ts'] });
    expect(printed()).toContain('[warn] a.ts');
  });

  it('rewrites an unformatted file under --fix and reports done', async () => {
    write('a.ts', UNFORMATTED);

    const outcome = await run({ fix: true });

    expect(outcome).toMatchObject({ status: 'done', metric: '1 formatted' });
    expect(read('a.ts')).toBe(FORMATTED);
  });

  it('leaves the file unchanged under --fix --json', async () => {
    write('a.ts', UNFORMATTED);

    const outcome = await run({ fix: true, json: 'true' });

    expect(outcome).toMatchObject({ status: 'findings' });
    expect(read('a.ts')).toBe(UNFORMATTED);
  });

  it('skips with no report when only ignored files are left', async () => {
    write('ignored.ts', UNFORMATTED);

    const outcome = await run({ json: 'true' });

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
    expect(hasReport()).toBe(false);
  });

  it('gives findings naming the file with a syntax error', async () => {
    write('a.ts', UNFORMATTED);
    write('[bad].ts', 'const =;\n');

    const outcome = await run({ json: 'true' });

    expect(outcome).toMatchObject({ status: 'findings', metric: '1 unformatted, 1 unparsable' });
    expect(report().issues.toSorted()).toStrictEqual(['[bad].ts', 'a.ts']);
    expect(printed()).toContain('[bad].ts:1:7');
  });

  it('writes the parsable files and keeps the unparsable one as a finding under --fix', async () => {
    write('a.ts', UNFORMATTED);
    write('bad.ts', 'const =;\n');

    const outcome = await run({ fix: true });

    expect(outcome).toMatchObject({ status: 'findings', metric: '1 formatted, 1 unparsable' });
    expect(read('a.ts')).toBe(FORMATTED);
  });

  it('crashes with the stderr of oxfmt on a broken config', async () => {
    write('oxfmt.config.ts', 'export default {');
    write('a.ts', UNFORMATTED);

    const outcome = await run({ json: 'true' });

    expect(outcome).toMatchObject({
      status: 'crashed',
      reason: expect.stringContaining('Failed to load configuration file'),
    });
    expect(hasReport()).toBe(false);
  });

  it.each([
    ['ends by signal', { status: null, signal: 'SIGKILL' as const, stderr: '' }],
    ['overflows maxBuffer', { status: null, error: new Error('spawnSync ENOBUFS'), stderr: '' }],
    [
      'has an error beside exit 1',
      { status: 1, error: new Error('spawnSync ENOBUFS'), stderr: '' },
    ],
  ])('crashes and writes nothing when a list run with files %s', async (_case, result) => {
    write('a.ts', UNFORMATTED);
    endListRun({ stdout: 'a.ts\n', ...result });

    const outcome = await run({ fix: true });

    expect(outcome).toMatchObject({ status: 'crashed' });
    expect(read('a.ts')).toBe(UNFORMATTED);
  });

  it('crashes with the message of a spawn failure that has no stderr', async () => {
    write('a.ts', UNFORMATTED);
    endListRun({ status: null, error: new Error('spawnSync E2BIG') });

    const outcome = await run();

    expect(outcome).toMatchObject({ status: 'crashed', reason: 'spawnSync E2BIG' });
  });

  it('crashes on a status other than 0, 1 or 2 with files listed', async () => {
    write('a.ts', UNFORMATTED);
    endListRun({ status: 3, stdout: 'a.ts\n', stderr: '' });

    const outcome = await run({ fix: true });

    expect(outcome).toMatchObject({ status: 'crashed' });
    expect(read('a.ts')).toBe(UNFORMATTED);
  });

  it('never gives oxfmt a staged file outside sources', async () => {
    mkdirSync(join(workdir, 'src'));
    write('src/a.ts', UNFORMATTED);
    write('src/unstaged.ts', UNFORMATTED);
    write('outside.ts', UNFORMATTED);

    const outcome = await run(
      { fix: true },
      { sources: ['./src'], files: ['src/a.ts', 'outside.ts'] }
    );

    expect(outcome).toMatchObject({ status: 'done' });
    expect(read('src/a.ts')).toBe(FORMATTED);
    expect(read('src/unstaged.ts')).toBe(UNFORMATTED);
    expect(read('outside.ts')).toBe(UNFORMATTED);
  });

  it('skips without running oxfmt when every staged file is outside sources', async () => {
    mkdirSync(join(workdir, 'src'));
    write('src/a.ts', UNFORMATTED);
    write('src/unstaged.ts', UNFORMATTED);
    write('outside.ts', UNFORMATTED);

    const outcome = await run({ fix: true }, { sources: ['./src'], files: ['outside.ts'] });

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
    expect(read('outside.ts')).toBe(UNFORMATTED);
    expect(read('src/a.ts')).toBe(UNFORMATTED);
    expect(read('src/unstaged.ts')).toBe(UNFORMATTED);
  });

  it('neither checks nor writes a staged file ignored by git', async () => {
    write('.gitignore', 'generated.ts\n');
    write('a.ts', UNFORMATTED);
    write('generated.ts', UNFORMATTED);
    git('init');
    git('add', '--force', 'a.ts', 'generated.ts');
    const files = ['a.ts', 'generated.ts'];

    await run({ json: 'true' }, { files });

    expect(report()).toStrictEqual({ issues: ['a.ts'] });

    await run({ fix: true }, { files });

    expect(read('a.ts')).toBe(FORMATTED);
    expect(read('generated.ts')).toBe(UNFORMATTED);
  });

  it('skips without running oxfmt when every staged file is ignored by git', async () => {
    write('.gitignore', 'generated.ts\n');
    write('generated.ts', UNFORMATTED);
    git('init');
    vi.mocked(spawnSync).mockClear();

    const outcome = await run({ fix: true }, { files: ['generated.ts'] });

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
    expect(spawnSync).not.toHaveBeenCalledWith(
      process.execPath,
      expect.anything(),
      expect.anything()
    );
  });

  it('does not crash on a staged .png under sources "."', async () => {
    write('image.png', 'PNG');

    const outcome = await run({}, { files: ['image.png'] });

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
  });

  it('checks a file named [id].tsx', async () => {
    write('[id].tsx', UNFORMATTED);

    const outcome = await run({ json: 'true' }, { files: ['[id].tsx'] });

    expect(outcome).toMatchObject({ status: 'findings' });
    expect(report()).toStrictEqual({ issues: ['[id].tsx'] });
  });

  it.each([
    ['oxfmt', OxfmtExecutor],
    ['prettier', PrettierExecutor],
    [undefined, PrettierExecutor],
  ])('is picked by the factory for format.engine %s', (engine, executorClass) => {
    const config = configFor(['.']);
    // The config type learns `oxfmt` with the engine table.
    config.modules.format!.engine = engine as never;

    expect(createExecutor('format', config, { silent: true, ignoreLock: false })).toBeInstanceOf(
      executorClass
    );
  });
});
