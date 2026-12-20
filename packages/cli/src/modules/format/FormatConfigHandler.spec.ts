import { existsSync, readFileSync, writeFileSync } from 'fs';

import { getPackageInfo } from '@ladamczyk/qoq-utils';
import prompts from 'prompts';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import oxfmtTemplate from '../../../../oxfmt/package.json' with { type: 'json' };
import { WizardCancelledError } from '../../helpers/exceptions/WizardCancelledError.ts';
import { IModulesConfig } from '../types.ts';

import { FormatConfigHandler } from './FormatConfigHandler.ts';
import { EModulesPrettier } from './types.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  existsSync: vi.fn(() => false),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  rmSync: vi.fn(),
}));

vi.mock('@ladamczyk/qoq-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ladamczyk/qoq-utils')>()),
  getPackageInfo: vi.fn(),
}));

const pinnedOxfmtVersion = oxfmtTemplate.dependencies.oxfmt;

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

  describe('modules type', () => {
    it('should reject a format module without an engine', () => {
      // @ts-expect-error `engine` is mandatory
      const format: IModulesConfig['modules']['format'] = { sources: ['lib'] };

      expect(format).not.toHaveProperty('engine');
    });
  });

  describe('getConfigFromModules', () => {
    it('should return the config for modules', () => {
      expect(configHandler.getConfigFromModules()).toStrictEqual({});
    });

    it('should serialize custom sources that differ from the source path', () => {
      const handler = new FormatConfigHandler(
        {
          ...structuredClone(dummyModulesConfig),
          modules: { format: { engine: 'prettier', sources: ['lib'] } },
        },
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
            engine: 'prettier',
            sources: [''],
          },
        },
        srcPath: '',
      });
    });
  });

  describe('getPrompts', () => {
    it('should default sources to the source path when no extra paths are requested', async () => {
      prompts.inject(['prettier', false]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(writeFileSync).toHaveBeenCalledWith('./.prettierrc', '"@ladamczyk/qoq-prettier"');
      expect(modulesConfig.modules.format).toStrictEqual({ engine: 'prettier', sources: [''] });
    });

    it('should keep the requested extra paths as sources', async () => {
      prompts.inject(['prettier', true, ['lib', 'docs']]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(modulesConfig.modules.format).toStrictEqual({
        engine: 'prettier',
        sources: ['lib', 'docs'],
      });
    });
  });

  describe('cancelled questions', () => {
    it.each([
      ['formatter', [new Error()]],
      ['other paths toggle', ['oxfmt', new Error()]],
      ['paths list', ['prettier', true, new Error()]],
    ])('should write no format config when the %s question is cancelled', async (_, injected) => {
      prompts.inject(injected);
      const modulesConfig = structuredClone(dummyModulesConfig);
      modulesConfig.modules = {};

      await expect(new FormatConfigHandler(modulesConfig, {}).getPrompts()).rejects.toThrow(
        WizardCancelledError
      );
      expect(writeFileSync).not.toHaveBeenCalled();
      expect(modulesConfig.modules.format).toBeUndefined();
    });
  });

  describe('minimal config from wizard defaults', () => {
    it('writes only the engine when the user keeps the default sources', async () => {
      prompts.inject(['prettier', false]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(handler.getConfigFromModules()).toStrictEqual({ format: { engine: 'prettier' } });
    });

    it('serializes the engine and sources when the user adds extra paths', async () => {
      prompts.inject(['prettier', true, ['lib']]);
      const modulesConfig = structuredClone(dummyModulesConfig);
      const handler = new FormatConfigHandler(modulesConfig, {});

      await handler.getPrompts();

      expect(handler.getConfigFromModules()).toStrictEqual({
        format: { engine: 'prettier', sources: ['lib'] },
      });
    });
  });

  describe('formatter prompt', () => {
    const formatterQuestion = async (): Promise<unknown> => {
      const prompt = vi
        .spyOn(prompts, 'prompt')
        .mockResolvedValue({ formatEngine: 'prettier', otherSources: false });

      await new FormatConfigHandler(structuredClone(dummyModulesConfig), {}).getPrompts();

      return [prompt.mock.calls[0]?.[0]].flat()[0];
    };

    it('should disable the first choice', async () => {
      expect(await formatterQuestion()).toHaveProperty('choices.0', {
        title: 'Select a formatter',
        disabled: true,
      });
    });

    it('should offer no JSON sort choice', async () => {
      expect(await formatterQuestion()).toHaveProperty('choices', [
        { title: 'Select a formatter', disabled: true },
        { title: 'Prettier', value: 'prettier' },
        { title: 'Oxfmt', value: 'oxfmt' },
      ]);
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

      const modulesConfig = structuredClone(dummyModulesConfig);
      modulesConfig.configPaths.format = '/.prettierrc';

      expect(new FormatConfigHandler(modulesConfig, {}).getPackages()).toStrictEqual([
        '@ladamczyk/qoq-prettier-with-json-sort',
      ]);
    });
  });

  describe('getPackages with a configured path', () => {
    it('should return the package the file at configPaths.format names', () => {
      vi.mocked(existsSync).mockImplementation((path) => path === './config/.prettierrc');
      vi.mocked(readFileSync).mockImplementation((path) => {
        if (path !== './config/.prettierrc') {
          throw new Error(`ENOENT: ${String(path)}`);
        }

        return '"@ladamczyk/qoq-prettier-with-json-sort"';
      });
      const modulesConfig = structuredClone(dummyModulesConfig);
      modulesConfig.configPaths.format = '/config/.prettierrc';

      expect(new FormatConfigHandler(modulesConfig, {}).getPackages()).toStrictEqual([
        '@ladamczyk/qoq-prettier-with-json-sort',
      ]);
    });
  });
});

describe('FormatConfigHandler getPackages for oxfmt', () => {
  const oxfmtHandler = (): FormatConfigHandler =>
    new FormatConfigHandler(
      {
        ...structuredClone(dummyModulesConfig),
        modules: { format: { engine: 'oxfmt', sources: [''] } },
      },
      {}
    );

  const installedOxfmt = (version: string): void => {
    vi.mocked(getPackageInfo).mockReturnValue({ version } as ReturnType<typeof getPackageInfo>);
  };

  beforeEach(() => {
    vi.mocked(getPackageInfo).mockImplementation(() => {
      throw new Error('Package oxfmt not installed!');
    });
  });

  it('should pin oxfmt to the version the oxfmt template depends on', () => {
    expect(oxfmtHandler().getPackages()).toStrictEqual([
      '@ladamczyk/qoq-oxfmt',
      `oxfmt@${pinnedOxfmtVersion}`,
    ]);
  });

  it('should not reinstall oxfmt already installed at the pinned version', () => {
    installedOxfmt(pinnedOxfmtVersion);

    expect(oxfmtHandler().getPackages()).toStrictEqual(['@ladamczyk/qoq-oxfmt']);
  });

  it('should install the pin over another installed oxfmt version', () => {
    installedOxfmt('0.0.1');

    expect(oxfmtHandler().getPackages()).toContain(`oxfmt@${pinnedOxfmtVersion}`);
  });

  it('should name the pinned version in the documented manual command', async () => {
    const fs = await vi.importActual<typeof import('fs')>('fs');
    const docs = fs.readFileSync(new URL('../../../docs/CONFIG.md', import.meta.url), 'utf-8');

    expect(docs).toContain(`npm i -D @ladamczyk/qoq-oxfmt oxfmt@${pinnedOxfmtVersion}`);
  });
});
