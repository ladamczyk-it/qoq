import { existsSync, writeFileSync } from 'fs';

import prompts from 'prompts';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { WizardCancelledError } from '../../helpers/exceptions/WizardCancelledError.ts';

import { LintConfigHandler } from './LintConfigHandler.ts';
import { EModulesEslint, EModulesOxlint, OXLINT_VERSION } from './types.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  existsSync: vi.fn(() => false),
  writeFileSync: vi.fn(),
  rmSync: vi.fn(),
}));

describe('LintConfigHandler', () => {
  const configHandler = new LintConfigHandler(dummyModulesConfig, {});

  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.mocked(existsSync).mockReturnValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(writeFileSync).mockClear();
  });

  describe('getConfigFromModules', () => {
    it('should return the config for modules', () => {
      expect(configHandler.getConfigFromModules()).toStrictEqual({});
    });

    it('should omit engine when default eslint is used and include it for oxlint', () => {
      const configs = [{ template: EModulesOxlint.OXLINT_JS, files: ['src'], ignores: [] }];
      const oxHandler = new LintConfigHandler(
        {
          ...structuredClone(dummyModulesConfig),
          modules: { lint: { engine: 'oxlint', configs } },
        },
        {}
      );
      expect(oxHandler.getConfigFromModules()).toStrictEqual({
        lint: { engine: 'oxlint', configs },
      });

      const esHandler = new LintConfigHandler(
        {
          ...structuredClone(dummyModulesConfig),
          modules: { lint: { engine: 'eslint', configs } },
        },
        {}
      );
      expect(esHandler.getConfigFromModules()).toStrictEqual({
        lint: { configs },
      });
    });
  });

  describe('getModulesFromConfig', () => {
    it('should default engine to eslint', () => {
      expect(configHandler.getModulesFromConfig()).toStrictEqual({
        configPaths: {
          lint: './eslint.config.js',
          format: './.prettierrc',
          stylelint: './stylelint.config.js',
        },
        configType: 'ESM',
        modules: { lint: { engine: 'eslint' } },
        srcPath: '',
      });
    });

    it('should read the lint configs from config', () => {
      const configs = [{ template: EModulesEslint.ESLINT_V9_TS, files: ['src'], ignores: [] }];
      const handler = new LintConfigHandler(structuredClone(dummyModulesConfig), {
        lint: { configs },
      });

      expect(handler.getModulesFromConfig().modules.lint).toStrictEqual({
        engine: 'eslint',
        configs,
      });
    });
  });

  describe('getPrompts', () => {
    it('should collect an eslint typescript template with its files and ignores', async () => {
      prompts.inject(['eslint', true, ['ts'], ['src/**/*.ts'], ['**/*.spec.ts']]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new LintConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(writeFileSync).toHaveBeenCalled();
      expect(modulesConfig.modules.lint).toStrictEqual({
        engine: 'eslint',
        configs: [
          {
            template: EModulesEslint.ESLINT_V9_TS,
            files: ['src/**/*.ts'],
            ignores: ['**/*.spec.ts'],
          },
        ],
      });
    });

    it('should offer the same presets for oxlint and write oxlint.config.ts', async () => {
      prompts.inject(['oxlint', true, ['ts'], ['src/**/*.{js,ts}'], ['**/*.spec.{js,ts}']]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new LintConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining('oxlint.config.ts'),
        expect.stringContaining('oxlint.config.mjs')
      );
      expect(modulesConfig.modules.lint).toStrictEqual({
        engine: 'oxlint',
        configs: [
          {
            template: EModulesOxlint.OXLINT_TS,
            files: ['src/**/*.{js,ts}'],
            ignores: ['**/*.spec.{js,ts}'],
          },
        ],
      });
    });

    it('should abort cleanly when cancelled during follow-up prompts', async () => {
      prompts.inject(['oxlint', new Error('cancelled')]);
      const handler = new LintConfigHandler(structuredClone(dummyModulesConfig), {});

      await expect(handler.getPrompts()).rejects.toThrow(WizardCancelledError);
      expect(writeFileSync).not.toHaveBeenCalled();
    });
  });

  describe('getPackages', () => {
    it('should default to the base js package when nothing is configured', () => {
      const handler = new LintConfigHandler(structuredClone(dummyModulesConfig), {});

      expect(handler.getPackages()).toStrictEqual([`@ladamczyk/${EModulesEslint.ESLINT_V9_JS}`]);
    });

    it('should expose configured non-base eslint templates', () => {
      const handler = new LintConfigHandler(
        {
          ...structuredClone(dummyModulesConfig),
          modules: {
            lint: {
              engine: 'eslint',
              configs: [{ template: EModulesEslint.ESLINT_V9_TS_REACT, files: [], ignores: [] }],
            },
          },
        },
        {}
      );

      expect(handler.getPackages()).toStrictEqual([
        `@ladamczyk/${EModulesEslint.ESLINT_V9_TS_REACT}`,
      ]);
    });

    it('should return oxlint layer packages without the JS base they depend on', () => {
      const handler = new LintConfigHandler(
        {
          ...structuredClone(dummyModulesConfig),
          modules: {
            lint: {
              engine: 'oxlint',
              configs: [
                { template: EModulesOxlint.OXLINT_TS, files: ['src/**/*.ts'], ignores: [] },
              ],
            },
          },
        },
        {}
      );

      const pkgs = handler.getPackages();
      expect(pkgs).not.toContain(`@ladamczyk/${EModulesOxlint.OXLINT_JS}`);
      expect(pkgs).toContain(`@ladamczyk/${EModulesOxlint.OXLINT_TS}`);
      expect(pkgs.some((p) => p.includes('tsgo'))).toBe(false);
      // Either oxlint@OXLINT_VERSION is requested (if not installed) or omitted (if pin matches).
      const allowed = new Set([
        `@ladamczyk/${EModulesOxlint.OXLINT_TS}`,
        `oxlint@${OXLINT_VERSION}`,
      ]);
      expect(pkgs.every((p) => allowed.has(p))).toBe(true);
    });
  });
});
