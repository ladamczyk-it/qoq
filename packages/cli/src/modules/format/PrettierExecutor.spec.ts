import * as fs from 'fs';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { EExitCode } from '@ladamczyk/qoq-utils';
import c from 'picocolors';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { IExecutorOptions } from '../types.ts';

import { FormatConfigHandler } from './FormatConfigHandler.ts';
import { PrettierExecutor } from './PrettierExecutor.ts';

const { check, format, getFileInfo, resolveConfig } = vi.hoisted(() => ({
  check: vi.fn(),
  format: vi.fn(),
  getFileInfo: vi.fn(),
  resolveConfig: vi.fn(),
}));

// Wraps the real read so a spec can make one path unreadable without chmod,
// which does nothing for root.
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();

  return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

vi.mock('prettier', () => ({ check, format, getFileInfo, resolveConfig }));

const baseOptions: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const config = {
  ...dummyModulesConfig,
  modules: { format: { engine: 'prettier' as const, sources: ['.'] } },
};

const executor = new PrettierExecutor(config, true, true);
let workdir: string;
let cwd: string;
let stdout: ReturnType<typeof vi.spyOn>;
let stderr: ReturnType<typeof vi.spyOn>;

// Shared by both top-level describes below (split apart to keep each function under
// this repo's max-lines-per-function) so the temp workdir and spies aren't duplicated.
const setupMocks = (): void => {
  workdir = mkdtempSync(join(tmpdir(), 'qoq-prettier-'));
  writeFileSync(join(workdir, 'a.ts'), 'const a=1');
  writeFileSync(join(workdir, 'b.ts'), 'const b=2');
  cwd = process.cwd();
  process.chdir(workdir);

  stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(console, 'time').mockImplementation(() => undefined);
  vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);

  getFileInfo.mockResolvedValue({ ignored: false, inferredParser: 'typescript' });
  check.mockResolvedValue(true);
  format.mockImplementation((source: string) => Promise.resolve(source));
  resolveConfig.mockResolvedValue({});
};

const teardownMocks = (): void => {
  process.chdir(cwd);
  rmSync(workdir, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.clearAllMocks();
};

describe('PrettierExecutor', () => {
  beforeEach(setupMocks);
  afterEach(teardownMocks);

  describe('getName', () => {
    it('should return the capitalized command name', () => {
      expect(executor.getName()).toBe('Format');
    });
  });

  describe('check mode', () => {
    it('should return OK and report a clean run when every file is formatted', async () => {
      const result = await executor.run(baseOptions);

      expect(check).toHaveBeenCalledTimes(2);
      expect(stdout).toHaveBeenCalledWith('All matched files use Prettier code style!\n');
      expect(result).toBe(EExitCode.OK);
    });

    it('should return ERROR and warn about files that are not formatted', async () => {
      check.mockResolvedValueOnce(false);

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.ERROR);
      expect(stderr).toHaveBeenCalledWith(expect.stringContaining('a.ts'));
    });

    it('should skip ignored files and files with no inferable parser', async () => {
      getFileInfo.mockResolvedValue({ ignored: true, inferredParser: null });

      const result = await executor.run(baseOptions);

      expect(check).not.toHaveBeenCalled();
      expect(result).toBe(EExitCode.OK);
    });
  });

  describe('staged files', () => {
    const scoped = new PrettierExecutor(
      { ...dummyModulesConfig, modules: { format: { engine: 'prettier', sources: ['./src'] } } },
      true,
      true
    );

    beforeEach(() => {
      mkdirSync(join(workdir, 'src'));
      writeFileSync(join(workdir, 'src', 'c.ts'), 'const c=3');
    });

    it('should check a staged file inside the configured sources', async () => {
      await scoped.run(baseOptions, ['src/c.ts']);

      expect(check).toHaveBeenCalledTimes(1);
    });

    it('should check only the files under format.sources from the config', async () => {
      const modulesConfig = new FormatConfigHandler(structuredClone(dummyModulesConfig), {
        format: { engine: 'prettier', sources: ['./src'] },
      }).getModulesFromConfig();

      await new PrettierExecutor(modulesConfig, true, true).run(baseOptions);

      expect(check).toHaveBeenCalledTimes(1);
    });

    it('should skip a staged file outside the configured sources', async () => {
      const result = await scoped.run(baseOptions, ['a.ts']);

      expect(check).not.toHaveBeenCalled();
      expect(result).toBe(EExitCode.OK);
    });
  });

  describe('fix mode', () => {
    it('should write reformatted files and return OK', async () => {
      format.mockResolvedValue('FIXED');

      const result = await executor.run({ ...baseOptions, fix: true });

      expect(readFileSync(join(workdir, 'a.ts'), 'utf8')).toBe('FIXED');
      expect(readFileSync(join(workdir, 'b.ts'), 'utf8')).toBe('FIXED');
      expect(result).toBe(EExitCode.OK);
    });

    it('should print no per-file lines, only the final summary, mirroring ESLint', async () => {
      format.mockResolvedValue('FIXED');

      await executor.run({ ...baseOptions, fix: true });

      expect(stdout).not.toHaveBeenCalledWith(expect.stringContaining('a.ts'));
      expect(stdout).not.toHaveBeenCalledWith(expect.stringContaining('b.ts'));
      expect(stderr).toHaveBeenCalledWith(
        expect.stringContaining('Code style issues fixed in 2 files.')
      );
    });

    it('should stay silent per-file when a file is already formatted', async () => {
      format.mockImplementation((source: string) => Promise.resolve(source));

      const result = await executor.run({ ...baseOptions, fix: true });

      expect(stdout).toHaveBeenCalledWith('All matched files use Prettier code style!\n');
      expect(result).toBe(EExitCode.OK);
    });

    it('should report a formatting error via the aggregate count, not a per-file line', async () => {
      format.mockRejectedValueOnce(new Error('boom'));

      const result = await executor.run({ ...baseOptions, fix: true });

      expect(stderr).not.toHaveBeenCalled();
      expect(stdout).toHaveBeenCalledWith('Error occurred when checking code style in 1 file.\n');
      expect(result).toBe(EExitCode.ERROR);
    });
  });

  describe('progress', () => {
    it('should print per-file progress and clear it before the final summary when not silent', async () => {
      const progressExecutor = new PrettierExecutor(config, false, true);

      const result = await progressExecutor.run(baseOptions);

      expect(stdout).toHaveBeenCalledWith(expect.stringContaining('a.ts'));
      expect(stdout).toHaveBeenCalledWith(expect.stringContaining('b.ts'));
      expect(stdout).toHaveBeenCalledWith('All matched files use Prettier code style!\n');
      expect(result).toBe(EExitCode.OK);
    });

    it('should not print progress when silent', async () => {
      await executor.run(baseOptions);

      expect(stdout).not.toHaveBeenCalledWith(expect.stringContaining('Processing:'));
    });
  });

  describe('json mode', () => {
    const readReport = (): { issues: string[] } =>
      JSON.parse(readFileSync(join(workdir, 'format-report.json'), 'utf8')) as {
        issues: string[];
      };

    it('should write the unformatted files to the report and return ERROR', async () => {
      check.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

      const result = await executor.run({ ...baseOptions, json: 'true', output: workdir });

      expect(result).toBe(EExitCode.ERROR);
      expect(readReport()).toStrictEqual({ issues: ['a.ts'] });
    });

    it('should print the offending files beside the JSON report', async () => {
      check.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('SyntaxError'));

      const run = executor.run({ ...baseOptions, json: 'true', output: workdir });

      await expect(run).resolves.toBe(EExitCode.ERROR);
      expect(readReport()).toStrictEqual({ issues: ['a.ts', 'b.ts'] });
      expect(stderr).toHaveBeenCalledWith(`[${c.yellow('warn')}] a.ts\n`);
      expect(stderr).toHaveBeenCalledWith(`[${c.red('error')}] b.ts: Error: SyntaxError\n`);
    });

    it('should write an empty report and return OK when there are no issues', async () => {
      const result = await executor.run({ ...baseOptions, json: 'true', output: workdir });

      expect(result).toBe(EExitCode.OK);
      expect(readReport()).toStrictEqual({ issues: [] });
    });

    it('should not rewrite files under --json', async () => {
      check.mockResolvedValue(false);
      format.mockResolvedValue('FIXED');

      await executor.run({ ...baseOptions, fix: true, json: 'true', output: workdir });

      expect(readFileSync(join(workdir, 'a.ts'), 'utf8')).toBe('const a=1');
    });
  });

  describe('cache', () => {
    it('should recheck every file on a later run even with caching enabled', async () => {
      await executor.run({ ...baseOptions, disableCache: false });

      check.mockClear();

      const result = await executor.run({ ...baseOptions, disableCache: false });

      expect(check).toHaveBeenCalledTimes(2);
      expect(result).toBe(EExitCode.OK);
    });
  });
});

describe('PrettierExecutor outcome', () => {
  beforeEach(setupMocks);
  afterEach(teardownMocks);

  describe('outcome', () => {
    it('skips with a reason when nothing matches', async () => {
      getFileInfo.mockResolvedValue({ ignored: true, inferredParser: null });

      const outcome = await executor.runTool(baseOptions);

      expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
    });

    it('treats an unparsable file as a finding', async () => {
      check.mockRejectedValue(new Error('SyntaxError'));

      const outcome = await executor.runTool(baseOptions);
      const result = await executor.run(baseOptions);

      expect(outcome.status).toBe('findings');
      expect(result).toBe(EExitCode.ERROR);
    });

    const denyFirstRead = (): void => {
      vi.mocked(fs.readFileSync).mockImplementationOnce(() => {
        throw Object.assign(new Error("EACCES: permission denied, open 'a.ts'"), {
          code: 'EACCES',
        });
      });
    };

    it('should report an unreadable file as a finding', async () => {
      denyFirstRead();

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('findings');
      expect(stderr).toHaveBeenCalledWith(expect.stringContaining('a.ts: Error: EACCES'));
      expect(check).toHaveBeenCalledTimes(1);
    });

    it('should list an unreadable file in the report', async () => {
      denyFirstRead();

      await executor.runTool({ ...baseOptions, json: 'true', output: workdir });

      expect(JSON.parse(readFileSync(join(workdir, 'format-report.json'), 'utf8'))).toStrictEqual({
        issues: ['a.ts'],
      });
    });

    it('should still crash on a broken config', async () => {
      resolveConfig.mockRejectedValue(new Error('no such config'));

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
    });

    it('reports an unparsable file under --json', async () => {
      check.mockRejectedValueOnce(new Error('SyntaxError'));
      const single = new PrettierExecutor(
        { ...dummyModulesConfig, modules: { format: { engine: 'prettier', sources: ['a.ts'] } } },
        true,
        true
      );

      const outcome = await single.runTool({ ...baseOptions, json: 'true', output: workdir });

      expect(outcome.status).toBe('findings');
      expect(JSON.parse(readFileSync(join(workdir, 'format-report.json'), 'utf8'))).toStrictEqual({
        issues: ['a.ts'],
      });
      expect(stderr).toHaveBeenCalledWith(`[${c.red('error')}] a.ts: Error: SyntaxError\n`);
    });

    it('reports unformatted and unparsable counts', async () => {
      writeFileSync(join(workdir, 'c.ts'), 'const c=3');
      check.mockResolvedValue(false);
      expect((await executor.runTool(baseOptions)).metric).toBe('3 unformatted');

      check.mockReset();
      check
        .mockResolvedValueOnce(false)
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValue(true);
      rmSync(join(workdir, 'c.ts'));
      expect((await executor.runTool(baseOptions)).metric).toBe('1 unformatted, 1 unparsable');

      format.mockResolvedValue('FIXED');
      expect((await executor.runTool({ ...baseOptions, fix: true })).metric).toBe('2 formatted');
    });
  });
});
