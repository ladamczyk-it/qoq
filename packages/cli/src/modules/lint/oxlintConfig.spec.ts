import { Script } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';
import { EConfigType } from '../../helpers/types.ts';

import { buildOxlintConfigSource } from './oxlintConfig.ts';
import { EModulesOxlint } from './types.ts';

const assertParsesAsScript = (source: string): void => {
  const withoutEsmSyntax = source
    .replaceAll(/import\s[^;]*;/g, '')
    .replaceAll('export default config;', 'config;');
  expect(() => new Script(withoutEsmSyntax)).not.toThrow();
};

describe('buildOxlintConfigSource', () => {
  it('hoists options.typeAware and settings.vitest.typecheck when TS + Vitest are used', () => {
    const source = buildOxlintConfigSource({
      ...dummyModulesConfig,
      configType: EConfigType.ESM,
      modules: {
        lint: {
          engine: 'oxlint',
          configs: [
            {
              template: EModulesOxlint.OXLINT_JS,
              files: ['src/**/*.js'],
              ignores: ['**/*.spec.js'],
            },
            { template: EModulesOxlint.OXLINT_TS, files: ['src/**/*.ts'], ignores: [] },
            { template: EModulesOxlint.OXLINT_VITEST, files: ['src/**/*.spec.ts'], ignores: [] },
          ],
        },
      },
    });

    expect(source).toContain("import { layer as layer0 } from '@ladamczyk/qoq-oxlint-js';");
    expect(source).toContain("import { layer as layer1 } from '@ladamczyk/qoq-oxlint-ts';");
    expect(source).toContain("import { layer as layer2 } from '@ladamczyk/qoq-oxlint-vitest';");
    expect(source).toContain('"typeAware":true');
    expect(source).toContain('"typeCheck":false');
    expect(source).toContain('"denyWarnings":true');
    expect(source).toContain('"vitest":{"typecheck":true}');
    expect(source).toContain('"typescript/no-unsafe-member-access":"off"');
    expect(source).toContain('"typescript/no-unsafe-argument":"off"');
    expect(source).toContain('excludeFiles: ["**/*.spec.js"]');
    expect(source).toContain('jsPlugins: [...new Set([');
    assertParsesAsScript(source);
  });

  it('omits typeAware and vitest settings for pure JS configs in CJS mode', () => {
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

    expect(source).toContain("const { layer: layer0 } = require('@ladamczyk/qoq-oxlint-js');");
    expect(source).not.toContain('"typeAware":true');
    expect(source).not.toContain('"vitest"');
    expect(source).toContain('module.exports = config;');
    assertParsesAsScript(source);
  });
});
