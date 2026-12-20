import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installPackages } from '../helpers/packages.ts';

import { execute, initConfig } from './index.ts';

const answers = vi.hoisted((): Record<string, unknown> => ({
  srcPath: './src',
  configType: 'ESM',
  periodicTools: [],
  knipEntry: [],
  knipProject: [],
  knipIgnore: [],
  knipIgnoreDependencies: [],
  knipIgnoreBinaries: [],
  knipIgnoreFiles: [],
  knipIgnoreMembers: [],
  knipIgnoreUnresolved: [],
  formatEngine: 'prettier',
  otherSources: false,
  eslintPackages: ['eslint-v9-js'],
  files: [],
  ignores: [],
  jscpdThreshold: 2,
  jscpdFormat: [],
  jscpdIgnore: [],
  stylelint: false,
  structurelint: false,
  skillslint: false,
  justifyDisable: 'off',
}));

vi.mock('prompts', () => ({
  default: {
    prompt: vi.fn(
      (questions: { name: string } | { name: string }[], options?: { onCancel: () => void }) => {
        const asked = [questions].flat();

        // An Error answer is a Ctrl-C, which prompts reports through onCancel.
        if (asked.some(({ name }) => answers[name] instanceof Error)) {
          options?.onCancel();

          return Promise.resolve({});
        }

        return Promise.resolve(Object.fromEntries(asked.map(({ name }) => [name, answers[name]])));
      }
    ),
  },
}));
vi.mock('@ladamczyk/qoq-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ladamczyk/qoq-utils')>()),
  executeCommand: vi.fn(),
}));
vi.mock('./runner/workerPool.ts', () => ({
  WorkerPool: class {
    run = vi.fn().mockResolvedValue({ status: 'done', durationMs: 0, suggestedSkills: [] });
    close = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock('./runner/logStore.ts', () => ({
  createLogStore: () => ({ record: vi.fn(), hasLog: vi.fn(), write: vi.fn() }),
}));
vi.mock('../helpers/packages.ts', () => ({ installPackages: vi.fn() }));
vi.mock('../helpers/stats.ts', () => ({
  askStatsConsent: vi.fn(() => Promise.resolve(false)),
  getUsedOptions: vi.fn(() => []),
  sendStats: vi.fn(),
  writeStatsConsent: vi.fn(),
}));
vi.mock('../helpers/skillHint.ts', () => ({
  printSkillHint: vi.fn(),
  shouldShowSkillHint: vi.fn(() => false),
  suggestSkill: vi.fn(),
  drainSuggestedSkills: vi.fn(() => []),
}));

describe('initConfig in an empty directory', () => {
  const originalCwd = process.cwd();
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), 'qoq-init-'));
    process.chdir(projectDir);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.chdir(originalCwd);
    rmSync(projectDir, { recursive: true, force: true });
  });

  it('resolves without throwing', async () => {
    await expect(initConfig(undefined)).resolves.toBeDefined();
  });

  it('writes .prettierrc inside the directory', async () => {
    await initConfig(undefined);

    expect(existsSync(join(projectDir, '.prettierrc'))).toBe(true);
  });

  it('writes a qoq.config.js without a configPaths key', async () => {
    await initConfig(undefined);

    const written = readFileSync(join(projectDir, 'qoq.config.js'), 'utf-8');

    expect(written).toContain('export default');
    expect(written).not.toContain('configPaths');
  });

  it('writes and returns the picked formatter engine', async () => {
    const { modules } = await initConfig(undefined);

    const written = readFileSync(join(projectDir, 'qoq.config.js'), 'utf-8');

    expect(written).toContain('"format":{"engine":"prettier"}');
    expect(modules.format).toStrictEqual({ engine: 'prettier', sources: ['./src'] });
  });

  it('omits format from qoq.config.js when oxfmt is picked with default sources', async () => {
    answers.formatEngine = 'oxfmt';

    const { modules } = await initConfig(undefined);

    answers.formatEngine = 'prettier';
    const written = readFileSync(join(projectDir, 'qoq.config.js'), 'utf-8');

    expect(written).not.toContain('"format":{');
    expect(written).not.toContain('"oxfmt"');
    expect(modules.format).toStrictEqual({ engine: 'oxfmt', sources: ['./src'] });
  });

  it('hands execute() a config the first run resolves on', async () => {
    const modulesConfig = await initConfig(undefined, true);

    await expect(
      execute(modulesConfig, {
        fix: false,
        disableCache: false,
        concurrency: 'auto',
        ci: true,
        output: '',
      })
    ).resolves.toBeUndefined();
  });

  it('writes an oxfmt.config.ts that imports the oxfmt template when oxfmt is picked', async () => {
    answers.formatEngine = 'oxfmt';

    await initConfig(undefined);

    answers.formatEngine = 'prettier';
    expect(readFileSync(join(projectDir, 'oxfmt.config.ts'), 'utf-8')).toBe(
      "import config from '@ladamczyk/qoq-oxfmt'; export default config;"
    );
  });

  it('writes oxfmt.config.ts with require in a "type": "commonjs" project', async () => {
    writeFileSync(join(projectDir, 'package.json'), '{"type":"commonjs"}');
    answers.formatEngine = 'oxfmt';

    await initConfig(undefined);

    answers.formatEngine = 'prettier';
    expect(readFileSync(join(projectDir, 'oxfmt.config.ts'), 'utf-8')).toBe(
      "const config = require('@ladamczyk/qoq-oxfmt'); module.exports = config;"
    );
  });

  it('installs the oxfmt template and oxfmt when oxfmt is picked', async () => {
    answers.formatEngine = 'oxfmt';

    await initConfig(undefined);

    answers.formatEngine = 'prettier';
    expect(vi.mocked(installPackages).mock.lastCall?.[0]).toStrictEqual(
      expect.arrayContaining(['@ladamczyk/qoq-oxfmt', expect.stringMatching(/^oxfmt@\d/)])
    );
  });

  it('installs a pinned oxfmt over another installed version', async () => {
    const installedDir = join(projectDir, 'node_modules/oxfmt');
    mkdirSync(installedDir, { recursive: true });
    writeFileSync(join(installedDir, 'package.json'), '{"name":"oxfmt","version":"0.0.1"}');
    answers.formatEngine = 'oxfmt';

    await initConfig(undefined);

    answers.formatEngine = 'prettier';
    expect(vi.mocked(installPackages).mock.lastCall?.[0]).toContainEqual(
      expect.stringMatching(/^oxfmt@\d/)
    );
  });

  it('does not reinstall a package the project already has', async () => {
    const installedDir = join(projectDir, 'node_modules/@ladamczyk/qoq-knip');
    mkdirSync(installedDir, { recursive: true });
    writeFileSync(join(installedDir, 'package.json'), '{"name":"@ladamczyk/qoq-knip"}');

    await initConfig(undefined);

    const installed = vi.mocked(installPackages).mock.lastCall?.[0];

    expect(installed).toContain('@ladamczyk/qoq-cli');
    expect(installed).not.toContain('@ladamczyk/qoq-knip');
  });

  it('writes no config files when the formatter prompt is cancelled', async () => {
    answers.formatEngine = undefined;

    await expect(initConfig(undefined)).rejects.toThrow('No formatter selected');

    answers.formatEngine = 'prettier';
    expect(existsSync(join(projectDir, 'qoq.config.js'))).toBe(false);
    expect(existsSync(join(projectDir, '.prettierrc'))).toBe(false);
  });

  it('exits non-zero with a one-line message and no configs when a question is cancelled', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    answers.formatEngine = new Error('Ctrl-C');

    await expect(initConfig(undefined)).rejects.toThrow('exit');

    answers.formatEngine = 'prettier';
    expect(exit).toHaveBeenCalledWith(2);
    expect(stderr.mock.calls).toStrictEqual([
      [expect.stringMatching(/^[^\n]*Setup cancelled[^\n]*\n[^\n]*$/)],
    ]);
    expect(existsSync(join(projectDir, 'qoq.config.js'))).toBe(false);
    expect(existsSync(join(projectDir, '.prettierrc'))).toBe(false);
  });
});
