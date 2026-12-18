import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync, writeSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { suggestSkill } from '../../helpers/skillHint.ts';
import { IExecutorOptions } from '../types.ts';

import { StylelintExecutor } from './StylelintExecutor.ts';
import { EModulesStylelint, TModuleStylelintConfig } from './types.ts';

const { lint } = vi.hoisted(() => ({
  lint: vi.fn(),
}));

vi.mock('stylelint', () => ({ default: { lint } }));

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  writeFileSync: vi.fn(),
}));

vi.mock('../../helpers/skillHint.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../helpers/skillHint.ts')>()),
  suggestSkill: vi.fn(),
}));

const baseOptions: IExecutorOptions = {
  output: 'out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const configWith = (stylelint: TModuleStylelintConfig) => ({
  ...dummyModulesConfig,
  modules: { stylelint },
});

const passingResult = {
  results: [],
  errored: false,
  report: '',
  ruleMetadata: {},
};

const lintArg = () => {
  const [firstCall] = vi.mocked(lint).mock.calls;
  const [arg] = firstCall ?? [];

  return arg as Record<string, unknown>;
};

describe('StylelintExecutor', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    lint.mockResolvedValue(passingResult);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    lint.mockReset();
    vi.mocked(writeFileSync).mockClear();
  });

  describe('getName', () => {
    it('should return the capitalized command name', () => {
      expect(new StylelintExecutor(dummyModulesConfig, true, true).getName()).toBe('Stylelint');
    });
  });

  describe('getFilesGlob', () => {
    it('should return the configured pattern as the glob', () => {
      expect(StylelintExecutor.getFilesGlob({ pattern: 'styles/**/*.less' }, './src')).toBe(
        'styles/**/*.less'
      );
    });

    it('should return the scss glob under the source path for the scss template', () => {
      expect(StylelintExecutor.getFilesGlob({ template: 'qoq-stylelint-scss' }, './src')).toBe(
        './src/**/*.{css,scss,sass}'
      );
    });

    it('should return the css glob under the source path for the css template', () => {
      expect(StylelintExecutor.getFilesGlob({ template: 'qoq-stylelint-css' }, 'src')).toBe(
        'src/**/*.css'
      );
    });

    it('should throw when neither a pattern nor a template is configured', () => {
      expect(() => StylelintExecutor.getFilesGlob({}, 'src')).toThrow('Bad config!');
    });
  });

  describe('run', () => {
    it('should terminate gracefully (return OK) when there is no stylelint config', async () => {
      const executor = new StylelintExecutor(dummyModulesConfig, true, true);

      const result = await executor.run(baseOptions);

      expect(lint).not.toHaveBeenCalled();
      expect(result).toBe(EExitCode.OK);
    });

    it('should use the configured pattern as the lint target', async () => {
      const executor = new StylelintExecutor(
        configWith({ strict: false, pattern: 'src/**/*.css' }),
        true,
        true
      );

      await executor.run(baseOptions);

      const arg = lintArg();
      expect(arg.files).toStrictEqual(['src/**/*.css']);
      expect(arg.configFile).toBeTruthy();
      expect(arg.maxWarnings).toBeUndefined();
    });

    it('should lint only the caller-supplied files the configured glob covers', async () => {
      const executor = new StylelintExecutor(
        configWith({ strict: false, pattern: 'src/**/*.css' }),
        true,
        true
      );

      await executor.run(baseOptions, ['src/a.css', 'src/b.ts', 'dist/c.css']);

      expect(lintArg().files).toStrictEqual(['src/a.css']);
    });

    it('should terminate gracefully when the glob covers none of the caller-supplied files', async () => {
      const executor = new StylelintExecutor(
        configWith({ strict: false, pattern: 'src/**/*.css' }),
        true,
        true
      );

      const result = await executor.run(baseOptions, ['src/a.ts', 'dist/b.css']);

      expect(lint).not.toHaveBeenCalled();
      expect(result).toBe(EExitCode.OK);
    });

    it('should extend the template package by name, keeping the consumer own extends after it', async () => {
      const executor = new StylelintExecutor(
        configWith({
          strict: false,
          template: EModulesStylelint.STYLELINT_CSS,
          extends: 'stylelint-config-recess-order',
        }),
        true,
        true
      );

      await executor.run(baseOptions);

      expect(writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining('stylelint.config.'),
        expect.stringContaining(
          '"extends":["@ladamczyk/qoq-stylelint-css","stylelint-config-recess-order"]'
        )
      );
    });

    it('should derive the glob from a scss template and set strict max warnings', async () => {
      const executor = new StylelintExecutor(
        configWith({ strict: true, template: EModulesStylelint.STYLELINT_SCSS }),
        true,
        true
      );

      await executor.run(baseOptions);

      const arg = lintArg();
      expect((arg.files as string[])[0]).toContain('/**/*.{css,scss,sass}');
      expect(arg.maxWarnings).toBe(0);
    });

    it('should print the report text beside the JSON report', async () => {
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      lint.mockResolvedValue({
        ...passingResult,
        report: 'a.css\n 1:1 color-hex-length\n',
        results: [{ source: 'a.css', warnings: [{ rule: 'color-hex-length', line: 1 }] }],
        ruleMetadata: { 'color-hex-length': { fixable: true } },
      });
      const executor = new StylelintExecutor(
        configWith({ strict: false, template: EModulesStylelint.STYLELINT_CSS }),
        true,
        true
      );

      await executor.run({ ...baseOptions, json: 'true' });

      expect(writeFileSync).toHaveBeenCalledWith(
        'out/stylelint-report.json',
        expect.stringContaining('"fixable":true')
      );
      expect(stdoutWrite).toHaveBeenCalledWith('a.css\n 1:1 color-hex-length\n');
    });

    it.each([
      ['every warning is autofixable', { text: 'x', fix: { range: [0, 1], text: '' } }, false],
      ['a warning has no fix', { text: 'x' }, true],
    ])('should suggest /qoq fix only when %s', async (_, warning, suggested) => {
      lint.mockResolvedValue({ ...passingResult, results: [{ warnings: [warning] }] });
      const executor = new StylelintExecutor(
        configWith({ strict: false, template: EModulesStylelint.STYLELINT_CSS }),
        true,
        true
      );

      await executor.run(baseOptions);

      expect(lintArg().computeEditInfo).toBe(true);
      expect(vi.mocked(suggestSkill).mock.calls.length > 0).toBe(suggested);
    });

    it('should return ERROR when stylelint reports errors', async () => {
      lint.mockResolvedValue({ ...passingResult, errored: true });
      const executor = new StylelintExecutor(
        configWith({ strict: false, template: EModulesStylelint.STYLELINT_CSS }),
        true,
        true
      );

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.ERROR);
    });

    it('should report and crash on an invalid config', async () => {
      const executor = new StylelintExecutor(configWith({ strict: false }), true, true);

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
    });
  });

  describe('progress', () => {
    it('should load the generated config, append the progress plugin, and pass it as `config` (never together with `configFile`) when not silent', async () => {
      const workdir = mkdtempSync(join(tmpdir(), 'qoq-stylelint-'));
      const fd = openSync(join(workdir, 'stylelint.config.js'), 'w');
      writeSync(fd, 'export default { rules: {} };\n');
      closeSync(fd);
      const cwd = process.cwd();
      process.chdir(workdir);

      try {
        const executor = new StylelintExecutor(
          {
            ...configWith({ strict: false, template: EModulesStylelint.STYLELINT_CSS }),
            configPaths: { ...dummyModulesConfig.configPaths, stylelint: '/stylelint.config.js' },
          },
          false,
          true
        );

        await executor.run(baseOptions);

        const arg = lintArg();
        expect(arg.configFile).toBeUndefined();
        const config = arg.config as { plugins: unknown[]; rules: Record<string, unknown> };
        expect(config.plugins).toHaveLength(1);
        expect(config.rules['qoq-internal/file-progress']).toBe(true);
      } finally {
        process.chdir(cwd);
        rmSync(workdir, { recursive: true, force: true });
      }
    });

    it('should not append a progress plugin when silent', async () => {
      const executor = new StylelintExecutor(
        configWith({ strict: false, template: EModulesStylelint.STYLELINT_CSS }),
        true,
        true
      );

      await executor.run(baseOptions);

      const arg = lintArg();
      expect(arg.configFile).toBeTruthy();
      expect(arg.config).toBeUndefined();
    });
  });
});

describe('StylelintExecutor outcome', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    lint.mockResolvedValue(passingResult);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    lint.mockReset();
  });

  it('skips with a reason when not configured', async () => {
    const executor = new StylelintExecutor(dummyModulesConfig, true, true);

    const outcome = await executor.runTool(baseOptions);

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'not configured' });
  });

  it('skips staged files outside its glob', async () => {
    const executor = new StylelintExecutor(
      configWith({ strict: false, pattern: 'src/**/*.css' }),
      true,
      true
    );

    const outcome = await executor.runTool(baseOptions, ['src/a.ts']);

    expect(outcome).toMatchObject({ status: 'skipped', reason: 'no matching files' });
  });

  it('reports the problem count', async () => {
    lint.mockResolvedValue({
      ...passingResult,
      results: [{ warnings: [{ fix: {} }, { fix: {} }] }, { warnings: [{ fix: {} }] }],
    });
    const executor = new StylelintExecutor(
      configWith({ strict: false, template: EModulesStylelint.STYLELINT_CSS }),
      true,
      true
    );

    const outcome = await executor.runTool(baseOptions);

    expect(outcome.metric).toBe('3 problems');
  });
});
