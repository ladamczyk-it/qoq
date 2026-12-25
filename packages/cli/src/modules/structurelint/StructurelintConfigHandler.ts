import c from 'picocolors';

import { ask } from '../../helpers/wizard.ts';
import { QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

import { TModuleStructurelintConfig } from './types.ts';

export class StructurelintConfigHandler extends AbstractConfigHandler {
  static readonly DEFAULT_PATH = '.';
  // A block without `structure` crashes the run. This one accepts any tree, so the
  // wizard's config works as written and the user tightens it from there.
  static readonly STARTER_LAYOUT: Pick<TModuleStructurelintConfig, 'rules' | 'structure'> = {
    rules: { anyFolder: { name: '*', children: [{ name: '*' }, { ruleId: 'anyFolder' }] } },
    structure: [{ name: '*' }, { ruleId: 'anyFolder' }],
  };

  async getPrompts(): Promise<void> {
    const {
      structurelint,
    }: {
      structurelint: boolean;
    } = await ask([
      {
        type: 'toggle',
        name: 'structurelint',
        message: 'Should we include project file/folder structure linting?',
        initial: false,
        active: c.green('yes'),
        inactive: c.red('no'),
      },
    ]);

    if (!structurelint) {
      return;
    }

    const {
      structurelintRoot,
    }: {
      structurelintRoot: string;
    } = await ask([
      {
        type: 'text',
        name: 'structurelintRoot',
        message: c.reset(`Which folder should ${c.green('Structurelint')} validate?`),
        initial: StructurelintConfigHandler.DEFAULT_PATH,
      },
    ]);

    this.modulesConfig.modules.structurelint = {
      structureRoot: structurelintRoot,
      ...structuredClone(StructurelintConfigHandler.STARTER_LAYOUT),
    };
  }

  getConfigFromModules(): QoqConfig {
    const {
      modules: { structurelint },
    } = this.modulesConfig;

    if (structurelint) {
      this.config.structurelint = structurelint;
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    const { modules } = this.modulesConfig;
    const { structurelint } = this.config;

    if (structurelint) {
      modules.structurelint = structurelint;
    }

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    if (this.modulesConfig.modules.structurelint) {
      this.packages = ['@ladamczyk/structurelint'];
    }

    return super.getPackages();
  }
}
