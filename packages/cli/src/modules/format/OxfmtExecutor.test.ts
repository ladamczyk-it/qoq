import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { stripVTControlCharacters } from 'util';

import { format } from 'oxfmt';
import { afterEach, beforeEach, describe, it, expect, vi, type MockInstance } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { createExecutor } from '../runner/toolRegistry.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { OxfmtExecutor } from './OxfmtExecutor.ts';
import { PrettierExecutor } from './PrettierExecutor.ts';
import { TFormatEngine } from './types.ts';

vi.mock('oxfmt', async (importOriginal) => {
  const actual = await importOriginal<typeof import('oxfmt')>();

  return { ...actual, format: vi.fn(actual.format) };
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

const configFor = (sources: string[], configPath = '/oxfmt.config.ts'): IModulesConfig => ({
  ...dummyModulesConfig,
  configPaths: { ...dummyModulesConfig.configPaths, format: configPath },
  modules: { format: { engine: 'oxfmt', sources } },
});

const run = (
  extra: Partial<IExecutorOptions> = {},
  {
    sources = ['.'],
    files,
    configPath = '/oxfmt.config.ts',
  }: { sources?: string[]; files?: string[]; configPath?: string } = {}
): ReturnType<OxfmtExecutor['runTool']> =>
  new OxfmtExecutor(configFor(sources, configPath), true, true).runTool(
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

const setup = (): void => {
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
};

const teardown = (): void => {
  process.chdir(cwd);
  rmSync(workdir, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.clearAllMocks();
};

describe('OxfmtExecutor', () => {
  beforeEach(setup);
  afterEach(teardown);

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

  it('crashes with oxfmt message on an invalid config option', async () => {
    write(
      'oxfmt.config.ts',
      "export default { printWidth: 'bad', ignorePatterns: ['package.json', 'oxfmt.config.ts'] };\n"
    );
    write('a.ts', UNFORMATTED);

    const outcome = await run({ fix: true });

    expect(outcome).toMatchObject({
      status: 'crashed',
      reason: expect.stringContaining('Failed to parse configuration'),
    });
    expect(read('a.ts')).toBe(UNFORMATTED);
  });

  it('crashes when ignorePatterns contains parent traversal', async () => {
    write('oxfmt.config.ts', "export default { ignorePatterns: ['../outside.ts'] };\n");
    write('a.ts', UNFORMATTED);

    const outcome = await run();

    expect(outcome).toMatchObject({
      status: 'crashed',
      reason: expect.stringContaining('Failed to parse configuration'),
    });
  });

  it('crashes when associations is set because format() does not support it', async () => {
    write(
      'oxfmt.config.ts',
      "export default { associations: [{ files: ['*.wxml'], language: 'html' }] };\n"
    );
    write('a.ts', UNFORMATTED);

    const outcome = await run();

    expect(outcome).toMatchObject({
      status: 'crashed',
      reason: expect.stringContaining('associations'),
    });
  });
});

describe('OxfmtExecutor config and targets', () => {
  beforeEach(setup);
  afterEach(teardown);

  it.each([
    [
      'ESM',
      'module',
      '/oxfmt.config.ts',
      "export default { singleQuote: true, ignorePatterns: ['package.json', 'oxfmt.config.ts'] };\n",
    ],
    [
      'CJS',
      'commonjs',
      '/oxfmt.config.ts',
      "module.exports = { singleQuote: true, ignorePatterns: ['package.json', 'oxfmt.config.ts'] };\n",
    ],
    [
      'JSON',
      'module',
      '/.oxfmtrc.json',
      JSON.stringify({ singleQuote: true, ignorePatterns: ['package.json', 'oxfmt.config.ts'] }),
    ],
  ])('loads %s config from configPaths.format', async (_label, type, configPath, content) => {
    write('package.json', JSON.stringify({ type }));
    write(configPath.slice(1), content);
    write('a.ts', 'const a = "hi";\n');

    await run({ fix: true }, { configPath });

    expect(read('a.ts')).toBe("const a = 'hi';\n");
  });

  it('applies overrides per file with excludeFiles and deep-merged nested options', async () => {
    write(
      'oxfmt.config.ts',
      `export default {
        semi: true,
        singleQuote: true,
        sortImports: { order: 'desc', newlinesBetween: false },
        ignorePatterns: ['package.json', 'oxfmt.config.ts'],
        overrides: [
          { files: ['*.ts'], options: { semi: false } },
          { files: ['special.ts'], options: { sortImports: { newlinesBetween: true } } },
          { files: ['*.ts'], excludeFiles: ['special.ts'], options: { singleQuote: false } },
        ],
      };\n`
    );
    const source =
      'import fs from "fs";\nimport a from "a";\nimport b from "b";\nconst x = "hi";\n';
    write('normal.ts', source);
    write('special.ts', source);

    const outcome = await run({ fix: true });

    expect(outcome).toMatchObject({ status: 'done' });
    expect(read('normal.ts')).toBe(
      'import fs from "fs"\nimport b from "b"\nimport a from "a"\nconst x = "hi"\n'
    );
    expect(read('special.ts')).toBe(
      "import fs from 'fs'\n\nimport b from 'b'\nimport a from 'a'\nconst x = 'hi'\n"
    );
  });

  it('skips files matched by .gitignore (incl. nested negation), .prettierignore and ignorePatterns', async () => {
    mkdirSync(join(workdir, 'sub'));
    write('.gitignore', '*.gen.ts\nneg.ts\n');
    write('sub/.gitignore', '!keep.gen.ts\n');
    write('.prettierignore', 'pret.ts\n!neg.ts\n');
    write('sub/.prettierignore', 'sub-pret.ts\n');
    write(
      'oxfmt.config.ts',
      "export default { ignorePatterns: ['cfg.ts', 'package.json', 'oxfmt.config.ts'] };\n"
    );
    for (const file of [
      'ok.ts',
      'a.gen.ts',
      'sub/b.gen.ts',
      'sub/keep.gen.ts',
      'neg.ts',
      'pret.ts',
      'sub/sub-pret.ts',
      'cfg.ts',
    ]) {
      write(file, UNFORMATTED);
    }

    const outcome = await run({ json: 'true' });

    expect(outcome).toMatchObject({ status: 'findings' });
    expect(report().issues.toSorted()).toStrictEqual([
      'ok.ts',
      'sub/keep.gen.ts',
      'sub/sub-pret.ts',
    ]);
  });

  it('expands directory sources only to file types oxfmt formats and never touches node_modules', async () => {
    mkdirSync(join(workdir, 'node_modules', 'pkg'), { recursive: true });
    write('a.ts', UNFORMATTED);
    write('data.jsonld', '{"a":1,   "b":2}\n');
    write('image.png', 'PNG');
    write('notes.txt', 'a   b\n');
    write('package-lock.json', '{"a":1}');
    write('comp.svelte', '<script>let a=1</script><div>   {a}   </div>\n');
    write('node_modules/pkg/index.ts', UNFORMATTED);

    const outcome = await run({ fix: true, json: 'true' });

    expect(outcome).toMatchObject({ status: 'findings', metric: '2 unformatted' });
    expect(report().issues.toSorted()).toStrictEqual(['a.ts', 'data.jsonld']);
    expect(read('node_modules/pkg/index.ts')).toBe(UNFORMATTED);
  });

  it('ignores nested oxfmt config files', async () => {
    mkdirSync(join(workdir, 'sub'));
    write(
      'oxfmt.config.ts',
      "export default { singleQuote: true, ignorePatterns: ['package.json', 'oxfmt.config.ts'] };\n"
    );
    write('sub/.oxfmtrc.json', '{ "singleQuote": false }\n');
    write('sub/a.ts', 'const a = "hi";\n');

    await run({ fix: true });

    expect(read('sub/a.ts')).toBe("const a = 'hi';\n");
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
    vi.mocked(format).mockClear();

    const outcome = await run({ fix: true }, { files: ['generated.ts'] });

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
    expect(format).not.toHaveBeenCalled();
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
    [undefined, OxfmtExecutor],
  ])('is picked by the factory for format.engine %s', (engine, executorClass) => {
    const config = configFor(['.']);
    config.modules.format!.engine = engine as TFormatEngine;

    expect(createExecutor('format', config, { silent: true, ignoreLock: false })).toBeInstanceOf(
      executorClass
    );
  });
});
