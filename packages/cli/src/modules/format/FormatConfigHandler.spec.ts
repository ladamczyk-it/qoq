import { existsSync, readFileSync, writeFileSync } from 'fs';

import prompts from 'prompts';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { FormatConfigHandler } from './FormatConfigHandler.ts';
import { EModulesPrettier } from './types.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  existsSync: vi.fn(() => false),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  rmSync: vi.fn(),
}));

describe('FormatConfigHandler', () => {
  const configHandler = new FormatConfigHandler(dummyModulesConfig, {});

  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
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

    it('should serialize custom sources that differ from the source path', () => {
      const handler = new FormatConfigHandler(
        { ...structuredClone(dummyModulesConfig), modules: { format: { sources: ['lib'] } } },
        {}
      );

      expect(handler.getConfigFromModules()).toStrictEqual({
        format: { engine: 'prettier', sources: ['lib'] },
      });
    });
  });

  describe('getModulesFromConfig', () => {
    it('should return the modules from config', () => {
      expect(configHandler.getModulesFromConfig()).toStrictEqual({
        configPaths: {
          eslint: './eslint.config.js',
          format: './.prettierrc',
          stylelint: './stylelint.config.js',
        },
        configType: 'ESM',
        modules: {
          format: {
            sources: [''],
          },
        },
        srcPath: '',
      });
    });
  });

  describe('getPrompts', () => {
    it('should default sources to the source path when no extra paths are requested', async () => {
      prompts.inject([EModulesPrettier.PRETTIER, false]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(writeFileSync).toHaveBeenCalledWith('./.prettierrc', `"${EModulesPrettier.PRETTIER}"`);
      expect(modulesConfig.modules.format).toStrictEqual({ sources: [''] });
    });

    it('should keep the requested extra paths as sources', async () => {
      prompts.inject([EModulesPrettier.PRETTIER_WITH_JSON_SORT, true, ['lib', 'docs']]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(modulesConfig.modules.format).toStrictEqual({ sources: ['lib', 'docs'] });
    });
  });

  describe('minimal config from wizard defaults', () => {
    it('writes only the engine when the user keeps the default sources', async () => {
      prompts.inject([EModulesPrettier.PRETTIER, false]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(handler.getConfigFromModules()).toStrictEqual({ format: { engine: 'prettier' } });
    });

    it('serializes the engine and sources when the user adds extra paths', async () => {
      prompts.inject([EModulesPrettier.PRETTIER, true, ['lib']]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(handler.getConfigFromModules()).toStrictEqual({
        format: { engine: 'prettier', sources: ['lib'] },
      });
    });
  });

  describe('getPackages', () => {
    it('should default to the basic prettier package when no config file exists', () => {
      expect(configHandler.getPackages()).toStrictEqual([
        `@ladamczyk/${EModulesPrettier.PRETTIER}`,
      ]);
    });

    it('should return the package the cwd .prettierrc names', () => {
      vi.mocked(existsSync).mockImplementation((path) => path === './.prettierrc');
      vi.mocked(readFileSync).mockImplementation((path) => {
        if (path !== './.prettierrc') {
          throw new Error(`ENOENT: ${String(path)}`);
        }

        return '"@ladamczyk/qoq-prettier-with-json-sort"';
      });

      expect(configHandler.getPackages()).toStrictEqual(['@ladamczyk/qoq-prettier-with-json-sort']);
    });
  });
});
