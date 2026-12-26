import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, describe, expect, it } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';
import { EConfigType } from '../../helpers/types.ts';
import { IToolOutcome } from '../runner/types.ts';

import {
  buildLintReportFromOxlint,
  normalizeOxlintRuleId,
  OxlintExecutor,
} from './OxlintExecutor.ts';
import { EModulesOxlint } from './types.ts';

const tempDirs: string[] = [];

const makeTempDir = (): string => {
  const dir = join(
    tmpdir(),
    `qoq-oxlint-test-${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
  mkdirSync(dir, { recursive: true });
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('normalizeOxlintRuleId', () => {
  it('strips eslint() wrapper and converts plugin(rule) to plugin/rule', () => {
    expect(normalizeOxlintRuleId('eslint(no-unused-vars)')).toBe('no-unused-vars');
    expect(normalizeOxlintRuleId('typescript(no-explicit-any)')).toBe('typescript/no-explicit-any');
    expect(normalizeOxlintRuleId('sonarjs(no-all-duplicated-branches)')).toBe(
      'sonarjs/no-all-duplicated-branches'
    );
    expect(normalizeOxlintRuleId(undefined)).toBeNull();
  });
});

describe('buildLintReportFromOxlint', () => {
  it('groups diagnostics by filename and maps severity', () => {
    const report = buildLintReportFromOxlint([
      {
        filename: 'src/a.ts',
        code: 'eslint(no-debugger)',
        severity: 'warning',
        message: 'No debugger',
        labels: [{ span: { line: 2, column: 1 } }],
      },
      {
        filename: 'src/a.ts',
        code: 'sonarjs(no-all-duplicated-branches)',
        severity: 'error',
        message: 'Duplicate branch',
        labels: [{ span: { line: 4, column: 3 } }],
      },
    ]);

    expect(report).toStrictEqual([
      {
        filePath: 'src/a.ts',
        messages: [
          {
            ruleId: 'no-debugger',
            severity: 1,
            message: 'No debugger',
            line: 2,
            column: 1,
            fix: false,
          },
          {
            ruleId: 'sonarjs/no-all-duplicated-branches',
            severity: 2,
            message: 'Duplicate branch',
            line: 4,
            column: 3,
            fix: false,
          },
        ],
      },
    ]);
  });
});

// Spawns oxlint with JS plugins, which can pass the 5s default on a busy machine.
describe('OxlintExecutor (real oxlint binary)', { timeout: 30_000 }, () => {
  it('runs native and jsPlugins rules, writes lint-report.json, and fixes autofixable issues', async () => {
    const dir = makeTempDir();
    const outDir = join(dir, 'out');
    mkdirSync(outDir, { recursive: true });
    mkdirSync(join(dir, 'bin'), { recursive: true });
    const configFile = join(dir, 'oxlint.config.json');
    const targetFile = join(dir, 'sample.js');

    const jsLayer = (await import('@ladamczyk/qoq-oxlint-js')).layer;
    writeFileSync(
      configFile,
      JSON.stringify({
        categories: { correctness: 'off' },
        plugins: [],
        jsPlugins: jsLayer.jsPlugins,
        options: { denyWarnings: true, respectEslintDisableDirectives: true },
        overrides: [{ files: ['**/*.js'], plugins: jsLayer.plugins, rules: jsLayer.rules }],
      })
    );
    writeFileSync(
      targetFile,
      'export function f(x) {\n  var y = x;\n  if (x) {\n    return y;\n  } else {\n    return y;\n  }\n}\n'
    );

    const executor = new OxlintExecutor(
      {
        ...dummyModulesConfig,
        configType: EConfigType.ESM,
        configPaths: { ...dummyModulesConfig.configPaths, lint: '/oxlint.config.json' },
        modules: {
          lint: {
            engine: 'oxlint',
            configs: [{ template: EModulesOxlint.OXLINT_JS, files: ['**/*.js'], ignores: [] }],
          },
        },
      },
      true
    );

    const prevCwd = process.cwd();
    process.chdir(dir);
    try {
      const checkCode = await executor.run(
        { fix: true, disableCache: false, concurrency: 'off', json: '1', output: outDir },
        [targetFile]
      );
      expect(checkCode).toBe(EExitCode.ERROR);
      // --json must never mutate files even if --fix is also passed.
      expect(readFileSync(targetFile, 'utf8')).toContain('var y = x');

      const report = JSON.parse(readFileSync(join(outDir, 'lint-report.json'), 'utf8')) as Array<{
        messages: Array<{ ruleId: string }>;
      }>;
      const ruleIds = report.flatMap((entry) => entry.messages.map((m) => m.ruleId));
      expect(ruleIds).toContain('no-var');
      expect(ruleIds).toContain('sonarjs/no-all-duplicated-branches');

      await executor.run({ fix: true, disableCache: false, concurrency: 'off', output: outDir }, [
        targetFile,
      ]);
      expect(readFileSync(targetFile, 'utf8')).not.toContain('var y = x');
    } finally {
      process.chdir(prevCwd);
    }
  });
});

describe('OxlintExecutor with nothing to lint', { timeout: 30_000 }, () => {
  const runIn = async (files?: string[]): Promise<IToolOutcome> => {
    const dir = makeTempDir();
    mkdirSync(join(dir, 'bin'), { recursive: true });
    writeFileSync(join(dir, 'oxlint.config.json'), '{"ignorePatterns":["**/*"]}');
    writeFileSync(join(dir, 'README.md'), '# x\n');

    const executor = new OxlintExecutor(
      {
        ...dummyModulesConfig,
        configType: EConfigType.ESM,
        configPaths: { ...dummyModulesConfig.configPaths, lint: '/oxlint.config.json' },
        modules: { lint: { engine: 'oxlint', configs: [] } },
      },
      true
    );
    const prevCwd = process.cwd();
    process.chdir(dir);
    try {
      return await executor.runTool(
        { fix: false, disableCache: true, concurrency: 'off', output: dir },
        files,
        { onOutput: () => undefined, onProgress: () => undefined } as never
      );
    } finally {
      process.chdir(prevCwd);
    }
  };

  it.each([['README.md'], ['gone.ts']])('skips a staged run over %s', async (file) => {
    await expect(runIn([file])).resolves.toMatchObject({
      status: 'skipped',
      reason: 'no matching files',
    });
  });

  it('keeps a full run that finds nothing as a crash', async () => {
    await expect(runIn()).resolves.toMatchObject({ status: 'crashed' });
  });
});
