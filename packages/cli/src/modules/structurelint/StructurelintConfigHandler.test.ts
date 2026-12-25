import prompts from 'prompts';
import { describe, it, expect } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { StructurelintConfigHandler } from './StructurelintConfigHandler.ts';

describe('StructurelintConfigHandler', () => {
  const configHandler = new StructurelintConfigHandler(dummyModulesConfig, {});

  describe('getConfigFromModules', () => {
    it('should return the config for modules', () => {
      expect(configHandler.getConfigFromModules()).toStrictEqual({});
    });

    it('should serialize the structurelint config set on modules', () => {
      const structurelint = { structureRoot: 'src', structure: [{ name: 'src', children: [] }] };
      const modulesConfig = structuredClone(dummyModulesConfig);

      modulesConfig.modules.structurelint = structurelint;

      const handler = new StructurelintConfigHandler(modulesConfig, {});

      expect(handler.getConfigFromModules()).toStrictEqual({ structurelint });
    });
  });

  describe('getModulesFromConfig', () => {
    it('should return the modules from config', () => {
      expect(configHandler.getModulesFromConfig()).toStrictEqual({
        configPaths: {
          lint: './eslint.config.js',
          format: './.prettierrc',
          stylelint: './stylelint.config.js',
        },
        configType: 'ESM',
        modules: {},
        srcPath: '',
      });
    });

    it('should read the structurelint config when present', () => {
      const structurelint = { structureRoot: 'src', structure: [{ name: 'src', children: [] }] };
      const handler = new StructurelintConfigHandler(structuredClone(dummyModulesConfig), {
        structurelint,
      });

      expect(handler.getModulesFromConfig().modules.structurelint).toStrictEqual(structurelint);
    });
  });

  describe('getPrompts', () => {
    it('should not register a structurelint module when the user declines', async () => {
      prompts.inject([false]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new StructurelintConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(modulesConfig.modules.structurelint).toBeUndefined();
    });

    it('should store the provided structureRoot when the user opts in', async () => {
      prompts.inject([true, 'src']);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new StructurelintConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(modulesConfig.modules.structurelint).toStrictEqual({
        structureRoot: 'src',
        ...StructurelintConfigHandler.STARTER_LAYOUT,
      });
    });
  });

  describe('minimal config from wizard defaults', () => {
    it('emits an empty config when the user declines structure linting', async () => {
      prompts.inject([false]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new StructurelintConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(handler.getConfigFromModules()).toStrictEqual({});
    });

    it('serializes the structureRoot and a layout the run accepts when the user opts in', async () => {
      prompts.inject([true, StructurelintConfigHandler.DEFAULT_PATH]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new StructurelintConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(handler.getConfigFromModules()).toStrictEqual({
        structurelint: {
          structureRoot: StructurelintConfigHandler.DEFAULT_PATH,
          ...StructurelintConfigHandler.STARTER_LAYOUT,
        },
      });
    });
  });

  describe('getPackages', () => {
    it('should expose the structurelint package when it is enabled', () => {
      const modulesConfig = structuredClone(dummyModulesConfig);

      modulesConfig.modules.structurelint = { structureRoot: '.' };

      expect(new StructurelintConfigHandler(modulesConfig, {}).getPackages()).toStrictEqual([
        '@ladamczyk/structurelint',
      ]);
    });

    it('should install nothing when it is disabled', () => {
      const handler = new StructurelintConfigHandler(structuredClone(dummyModulesConfig), {});

      expect(handler.getPackages()).toStrictEqual([]);
    });
  });
});
