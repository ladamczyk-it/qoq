import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Script } from 'node:vm';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';
import { EConfigType } from '../../helpers/types.ts';

import { buildOxlintConfigSource } from './oxlintConfig.ts';
import { EModulesOxlint, IModuleLintConfig } from './types.ts';

const assertParsesAsScript = (source: string): void => {
  const withoutEsmSyntax = source
    .replaceAll(/import\s[^;]*;/g, '')
    .replaceAll('export default config;', 'config;');
  expect(() => new Script(withoutEsmSyntax)).not.toThrow();
};

describe('buildOxlintConfigSource', () => {
  it('writes one override per entry from its merged preset', () => {
    const source = buildOxlintConfigSource({
      ...dummyModulesConfig,
      configType: EConfigType.ESM,
      modules: {
        lint: {
          engine: 'oxlint',
          configs: [
            {
              template: EModulesOxlint.OXLINT_TS,
              files: ['src/**/*.ts'],
              ignores: ['**/*.spec.ts'],
            },
            { template: EModulesOxlint.OXLINT_TS_VITEST, files: ['src/**/*.spec.ts'], ignores: [] },
          ],
        },
      },
    });

    expect(source).toContain("import { configs as configs0 } from '@ladamczyk/qoq-oxlint-ts';");
    expect(source).toContain(
      "import { configs as configs1 } from '@ladamczyk/qoq-oxlint-ts-vitest';"
    );
    expect(source.match(/files: /g)).toHaveLength(2);
    expect(source).toContain('"denyWarnings":true');
    expect(source).toContain('excludeFiles: ["**/*.spec.ts"]');
    assertParsesAsScript(source);
  });

  it('requires the preset in CJS mode', () => {
    const source = buildOxlintConfigSource({
      ...dummyModulesConfig,
      configType: EConfigType.CJS,
      modules: {
        lint: {
          engine: 'oxlint',
          configs: [{ template: EModulesOxlint.OXLINT_JS, files: ['src/**/*.js'], ignores: [] }],
        },
      },
    });

    expect(source).toContain("const { configs: configs0 } = require('@ladamczyk/qoq-oxlint-js');");
    expect(source).toContain('module.exports = config;');
    assertParsesAsScript(source);
  });
});

// Each case spawns oxlint with JS plugins, which can pass the 5s default on a busy machine.
describe('generated config run by oxlint', { timeout: 30_000 }, () => {
  const repoRoot = resolve(import.meta.dirname, '../../../../..');
  const oxlintPackage = createRequire(import.meta.url).resolve('oxlint/package.json');
  let cwd: string;

  const lint = (configs: IModuleLintConfig[], file: string): string[] => {
    writeFileSync(
      join(cwd, 'oxlint.config.mjs'),
      buildOxlintConfigSource({
        ...dummyModulesConfig,
        configType: EConfigType.ESM,
        modules: { lint: { engine: 'oxlint', configs } },
      })
    );
    writeFileSync(
      join(cwd, file),
      'var a: any = {};\nalert(a.b);\nif (a == missing) { a.b = 2; }\n'
    );

    const { stdout } = spawnSync(
      process.execPath,
      [
        join(dirname(oxlintPackage), 'bin/oxlint'),
        '-c',
        'oxlint.config.mjs',
        '--format',
        'json',
        file,
      ],
      { cwd, encoding: 'utf8' }
    );

    // Not JSON when oxlint rejects the config, so the failure shows oxlint's own message.
    expect(stdout).toMatch(/^\s*\{/);

    return (JSON.parse(stdout) as { diagnostics: { code: string }[] }).diagnostics.map(
      ({ code }) => code
    );
  };

  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'qoq-oxlint-'));
    symlinkSync(join(repoRoot, 'node_modules'), join(cwd, 'node_modules'));
    writeFileSync(join(cwd, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}');
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });

  it.each(Object.values(EModulesOxlint))(
    'runs %s alone, with the JS rules it includes',
    (template) => {
      expect(lint([{ template, files: ['**/*.ts'] }], 'a.ts')).toContain('eslint(eqeqeq)');
    }
  );

  it('gives a TS preset the TS rules and the test relaxations', () => {
    const codes = lint([{ template: EModulesOxlint.OXLINT_TS_VITEST, files: ['**/*.ts'] }], 'a.ts');

    expect(codes).toContain('typescript(no-explicit-any)');
    expect(codes).not.toContain('eslint(no-undef)');
    expect(codes).not.toContain('typescript(no-unsafe-member-access)');
  });

  it('keeps TS rules and type-aware linting out of a JS entry', () => {
    const codes = lint(
      [
        { template: EModulesOxlint.OXLINT_TS, files: ['other/*.ts'] },
        { template: EModulesOxlint.OXLINT_JS_VITEST, files: ['**/*.ts'] },
      ],
      'a.ts'
    );

    expect(codes).toContain('eslint(no-undef)');
    expect(codes).not.toContain('typescript(no-explicit-any)');
  });

  it("lets an entry's own rules win over its preset", () => {
    const codes = lint(
      [
        {
          template: EModulesOxlint.OXLINT_TS,
          files: ['**/*.ts'],
          rules: { 'eslint/eqeqeq': 'off' },
        },
      ],
      'a.ts'
    );

    expect(codes).toContain('eslint(no-var)');
    expect(codes).not.toContain('eslint(eqeqeq)');
  });
});
