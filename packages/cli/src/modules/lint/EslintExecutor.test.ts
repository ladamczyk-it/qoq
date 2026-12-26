import { writeFileSync } from 'fs';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { EConfigType } from '../../helpers/types.ts';
import { IExecutorOptions } from '../types.ts';

import { EslintExecutor } from './EslintExecutor.ts';
import { EModulesEslint } from './types.ts';

const { lintFiles, loadFormatter, outputFixes, format, getOptions, ESLint } = vi.hoisted(() => {
  const lintFilesMock = vi.fn();
  const formatMock = vi.fn();
  const loadFormatterMock = vi.fn(() => Promise.resolve({ format: formatMock }));
  const outputFixesMock = vi.fn();
  let lastOptions: Record<string, unknown> = {};

  class MockESLint {
    lintFiles = lintFilesMock;
    loadFormatter = loadFormatterMock;

    constructor(options: Record<string, unknown>) {
      lastOptions = options;
    }
  }

  // `outputFixes` is a static method on the real ESLint class; attach it here as a
  // property (rather than a static field) to keep the camelCase name lint-clean.
  (MockESLint as unknown as { outputFixes: typeof outputFixesMock }).outputFixes = outputFixesMock;

  return {
    lintFiles: lintFilesMock,
    loadFormatter: loadFormatterMock,
    outputFixes: outputFixesMock,
    format: formatMock,
    getOptions: () => lastOptions,
    ESLint: MockESLint,
  };
});

vi.mock('eslint', () => ({ ESLint }));

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  writeFileSync: vi.fn(),
}));

const baseOptions: IExecutorOptions = {
  output: 'out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const configWithEslint = {
  ...dummyModulesConfig,
  modules: { lint: { engine: 'eslint' as const, configs: [] } },
};

const okResult = {
  filePath: '/repo/src/index.ts',
  messages: [],
  errorCount: 0,
  warningCount: 0,
};

// Shared by both top-level describes below (split apart to keep each function under
// this repo's max-lines-per-function) so the mock lifecycle isn't duplicated.
const setupMocks = (): void => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(console, 'time').mockImplementation(() => undefined);
  vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
  lintFiles.mockResolvedValue([okResult]);
  format.mockResolvedValue('');
};

const teardownMocks = (): void => {
  vi.restoreAllMocks();
  lintFiles.mockReset();
  loadFormatter.mockClear();
  outputFixes.mockReset();
  format.mockReset();
  vi.mocked(writeFileSync).mockClear();
};

describe('EslintExecutor', () => {
  beforeEach(setupMocks);
  afterEach(teardownMocks);

  describe('getName', () => {
    it('should return the capitalized command name', () => {
      expect(new EslintExecutor(dummyModulesConfig, true, true).getName()).toBe('Lint');
    });
  });

  describe('run', () => {
    it('should write the generated config and lint the cwd when no files are given', async () => {
      const executor = new EslintExecutor(configWithEslint, true, true);

      const result = await executor.run(baseOptions);

      expect(writeFileSync).toHaveBeenCalled();
      expect(lintFiles).toHaveBeenCalledWith(['.']);
      expect(getOptions().overrideConfigFile).toBeTruthy();
      expect(result).toBe(EExitCode.OK);
    });

    it('should enable fixing and flush fixes to disk when fix is requested', async () => {
      const executor = new EslintExecutor(configWithEslint, true, true);

      await executor.run({ ...baseOptions, fix: true });

      expect(getOptions().fix).toBe(true);
      expect(outputFixes).toHaveBeenCalledWith([okResult]);
    });

    it('should print the stylish output beside the JSON report', async () => {
      lintFiles.mockResolvedValue([
        {
          filePath: '/repo/src/index.ts',
          messages: [
            {
              ruleId: 'no-unused-vars',
              severity: 2,
              message: 'x is unused',
              line: 3,
              column: 5,
              fix: { range: [0, 1], text: '' },
            },
          ],
          errorCount: 1,
          warningCount: 0,
        },
      ]);
      format.mockResolvedValue('src/index.ts\n  3:5  error  x is unused\n');
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const executor = new EslintExecutor(configWithEslint, true, true);

      await executor.run({ ...baseOptions, json: 'true' });

      expect(writeFileSync).toHaveBeenCalledWith(
        'out/lint-report.json',
        expect.stringContaining('"fix":true')
      );
      expect(stdoutWrite).toHaveBeenCalledWith('src/index.ts\n  3:5  error  x is unused\n\n');
    });

    it('should format with the stylish formatter when json is not requested', async () => {
      const executor = new EslintExecutor(configWithEslint, true, true);

      await executor.run(baseOptions);

      expect(loadFormatter).toHaveBeenCalledWith('stylish');
    });

    it('should say so when nothing was found', async () => {
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

      await new EslintExecutor(configWithEslint, true, true).run(baseOptions);

      expect(stdoutWrite).toHaveBeenCalledWith('ESLint found no errors or warnings.\n');
    });

    it('should not claim a clean run with errors or warnings', async () => {
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

      lintFiles.mockResolvedValue([{ ...okResult, messages: [{}], errorCount: 1 }]);
      await new EslintExecutor(configWithEslint, true, true).run(baseOptions);
      lintFiles.mockResolvedValue([{ ...okResult, messages: [{}], warningCount: 1 }]);
      await new EslintExecutor(configWithEslint, true, true).run(baseOptions);

      expect(stdoutWrite).not.toHaveBeenCalledWith('ESLint found no errors or warnings.\n');
    });

    it('should return ERROR when eslint reports errors', async () => {
      lintFiles.mockResolvedValue([{ ...okResult, messages: [{}], errorCount: 1 }]);
      const executor = new EslintExecutor(configWithEslint, true, true);

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.ERROR);
    });

    it('should fail on warnings, mirroring --max-warnings 0', async () => {
      const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      lintFiles.mockResolvedValue([{ ...okResult, messages: [{}], warningCount: 1 }]);
      const executor = new EslintExecutor(configWithEslint, true, true);

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.ERROR);
      expect(stderrWrite).toHaveBeenCalledWith('ESLint found too many warnings (maximum: 0).\n');
    });

    it('should report and crash when config writing throws', async () => {
      vi.mocked(writeFileSync).mockImplementationOnce(() => {
        throw new Error('boom');
      });
      const executor = new EslintExecutor(configWithEslint, true, true);

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
    });

    it('should lint caller-supplied files as given and let eslint drop the ignored ones silently', async () => {
      const executor = new EslintExecutor(configWithEslint, true, true);

      await executor.run(baseOptions, ['package.json', 'README.md']);

      expect(lintFiles).toHaveBeenCalledWith(['package.json', 'README.md']);
      expect(getOptions().warnIgnored).toBe(false);
    });

    it('should inject a progress override config and print a done line when not silent', async () => {
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const executor = new EslintExecutor(configWithEslint, false, true);

      await executor.run(baseOptions);

      expect(getOptions().overrideConfig).toBeTruthy();
      expect(stdoutWrite).toHaveBeenCalledWith(expect.stringContaining('Lint done.\n'));
    });

    it('should still print progress for cache-hit files the live rule never visited', async () => {
      // The mocked ESLint never actually invokes the injected rule's create()
      // (unlike the real linter, which skips it for cached files too), so this
      // exercises the same fallback path: every result should still get a
      // progress line even though the rule reported none.
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const executor = new EslintExecutor(configWithEslint, false, true);

      await executor.run(baseOptions);

      expect(stdoutWrite).toHaveBeenCalledWith(expect.stringContaining('src/index.ts'));
    });

    it('should not inject a progress override config when silent', async () => {
      const executor = new EslintExecutor(configWithEslint, true, true);

      await executor.run(baseOptions);

      expect(getOptions().overrideConfig).toBeUndefined();
    });

    it('should not inject a progress override config under --json', async () => {
      const executor = new EslintExecutor(configWithEslint, false, true);

      await executor.run({ ...baseOptions, json: 'true' });

      expect(getOptions().overrideConfig).toBeUndefined();
    });
  });
});

const configWithTemplate = {
  ...dummyModulesConfig,
  modules: {
    lint: {
      engine: 'eslint' as const,
      configs: [{ template: EModulesEslint.ESLINT_V9_TS, files: ['src/**/*.ts'], ignores: [] }],
    },
  },
};

const writtenConfig = () => (vi.mocked(writeFileSync).mock.calls[0]?.[1] as string) ?? '';

describe('EslintExecutor outcome', () => {
  beforeEach(setupMocks);
  afterEach(teardownMocks);

  it.each(['auto', 4, 'off'] as const)(
    'never passes concurrency to ESLint (%s)',
    async (concurrency) => {
      const executor = new EslintExecutor(configWithEslint, true, true);

      await executor.run({
        ...baseOptions,
        concurrency,
      });

      expect(getOptions()).not.toHaveProperty('concurrency');
    }
  );

  it('reports error and warning counts', async () => {
    lintFiles.mockResolvedValue([{ ...okResult, messages: [{}], errorCount: 2, warningCount: 1 }]);
    const executor = new EslintExecutor(configWithEslint, true, true);

    const findings = await executor.runTool(baseOptions);

    expect(findings).toMatchObject({ status: 'findings', metric: '2 errors, 1 warnings' });

    lintFiles.mockResolvedValue([okResult]);

    const clean = await executor.runTool(baseOptions);

    expect(clean).toMatchObject({ status: 'done', metric: '0 errors, 0 warnings' });
  });
});

describe('EslintExecutor generated config', () => {
  beforeEach(setupMocks);
  afterEach(teardownMocks);

  describe('workspaces', () => {
    it('restores import-x/no-cycle ignoreExternal:false ahead of user overrides when workspaces are detected', async () => {
      const executor = new EslintExecutor(
        { ...configWithTemplate, workspaces: ['packages/*'] },
        true,
        true
      );

      await executor.run(baseOptions);

      // defineConfig expands `extends` in order and appends the extending object
      // (the user's qoq.config.js block) last, so this ordering is what makes the
      // user's own rules win over both monorepo overrides.
      expect(writtenConfig()).toContain(
        'const config0 = defineConfig({ extends: [configs0.base, ' +
          '{"rules":{"import-x/no-cycle":[1,{"ignoreExternal":false}]}}, ' +
          "{ settings: { 'import-x/resolver-next': [createTypeScriptImportResolver({ project: " +
          '["packages/*/tsconfig.json","tsconfig.json"], noWarnOnMultipleProjects: true }), ' +
          'createNodeResolver()] } }], ...{"files":["src/**/*.ts"],"ignores":[]} })'
      );
    });

    it('leaves the template default (ignoreExternal:true) untouched when workspaces are not detected', async () => {
      const executor = new EslintExecutor(configWithTemplate, true, true);

      await executor.run(baseOptions);

      expect(writtenConfig()).not.toContain('import-x/no-cycle');
    });

    it('points the TypeScript resolver at every workspace tsconfig when workspaces are detected on a ts template', async () => {
      const executor = new EslintExecutor(
        { ...configWithTemplate, workspaces: ['packages/*'] },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(writtenConfig()).toContain(
        'createTypeScriptImportResolver({ project: ["packages/*/tsconfig.json","tsconfig.json"], noWarnOnMultipleProjects: true })'
      );
      expect(writtenConfig()).toContain(
        "import { createTypeScriptImportResolver, createNodeResolver } from '@ladamczyk/qoq-eslint-v9-ts'"
      );
    });

    it('leaves the resolver untouched when workspaces are not detected', async () => {
      const executor = new EslintExecutor(configWithTemplate, true, true);

      await executor.run(baseOptions);

      expect(writtenConfig()).not.toContain('createTypeScriptImportResolver');
    });

    it('does not override the resolver for non-ts templates even when workspaces are detected', async () => {
      const configWithJsTemplate = {
        ...dummyModulesConfig,
        modules: {
          lint: {
            engine: 'eslint' as const,
            configs: [
              { template: EModulesEslint.ESLINT_V9_JS, files: ['src/**/*.js'], ignores: [] },
            ],
          },
        },
        workspaces: ['packages/*'],
      };
      const executor = new EslintExecutor(configWithJsTemplate, true, true);

      await executor.run(baseOptions);

      expect(writtenConfig()).not.toContain('createTypeScriptImportResolver');
      expect(writtenConfig()).toContain('import-x/no-cycle');
    });
  });

  describe('composition', () => {
    it('extends the template configs.base through defineConfig in ESM form', async () => {
      const executor = new EslintExecutor(configWithTemplate, true, true);

      await executor.run(baseOptions);

      expect(writtenConfig()).toContain(
        "import { defineConfig } from 'eslint/config';" +
          "import { includeIgnoreFile } from '@eslint/compat';" +
          "import { configs as configs0 } from '@ladamczyk/qoq-eslint-v9-ts';" +
          'const config0 = defineConfig({ extends: [configs0.base], ' +
          '...{"files":["src/**/*.ts"],"ignores":[]} });'
      );
      expect(writtenConfig().endsWith('.concat(config0);')).toBe(true);
    });

    it('extends the template configs.base through defineConfig in CJS form', async () => {
      const executor = new EslintExecutor(
        { ...configWithTemplate, configType: EConfigType.CJS },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(writtenConfig()).toContain(
        "const { defineConfig } = require('eslint/config');" +
          "const { includeIgnoreFile } = require('@eslint/compat');" +
          "const { configs: configs0 } = require('@ladamczyk/qoq-eslint-v9-ts');" +
          'const config0 = defineConfig({ extends: [configs0.base], ' +
          '...{"files":["src/**/*.ts"],"ignores":[]} });'
      );
    });

    it('never emits a qoq-utils import', async () => {
      const executor = new EslintExecutor(
        { ...configWithTemplate, workspaces: ['packages/*'] },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(writtenConfig()).not.toContain('@ladamczyk/qoq-utils');
    });

    it('emits a bare config array with no template import for an entry without a template', async () => {
      const executor = new EslintExecutor(
        {
          ...dummyModulesConfig,
          modules: { lint: { engine: 'eslint' as const, configs: [{ files: ['**/*.md'] }] } },
        },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(writtenConfig()).toContain('const config0 = [{"files":["**/*.md"]}]');
      expect(writtenConfig()).not.toContain('configs0');
    });
  });
});

describe('EslintExecutor with nothing to lint', () => {
  beforeEach(() => {
    setupMocks();
  });

  const runStaged = (files: string[]) =>
    new EslintExecutor(configWithEslint, true).runTool(baseOptions, files);

  it('drops staged paths that no longer exist', async () => {
    await runStaged(['package.json', 'gone.ts']);

    expect(lintFiles).toHaveBeenCalledWith(['package.json']);
  });

  it('skips when every staged path is gone, without linting the whole cwd', async () => {
    await expect(runStaged(['gone.ts'])).resolves.toMatchObject({
      status: 'skipped',
      reason: 'no matching files',
    });
    expect(lintFiles).not.toHaveBeenCalled();
  });

  it('skips when no staged path is one the config lints', async () => {
    lintFiles.mockResolvedValue([]);

    await expect(runStaged(['package.json'])).resolves.toMatchObject({
      status: 'skipped',
      reason: 'no matching files',
    });
    expect(getOptions().errorOnUnmatchedPattern).toBe(false);
  });
});
