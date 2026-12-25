import c from 'picocolors';

import { ask } from '../../helpers/wizard.ts';
import { QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

export class SkillslintConfigHandler extends AbstractConfigHandler {
  static readonly DEFAULT_SKILLS_PATH = './skills';

  async getPrompts(): Promise<void> {
    const {
      skillslint,
    }: {
      skillslint: boolean;
    } = await ask([
      {
        type: 'toggle',
        name: 'skillslint',
        message: 'Should we include agent skills linting?',
        initial: false,
        active: c.green('yes'),
        inactive: c.red('no'),
      },
    ]);

    if (!skillslint) {
      return;
    }

    const {
      skillslintPath,
    }: {
      skillslintPath: string;
    } = await ask([
      {
        type: 'text',
        name: 'skillslintPath',
        message: c.reset(`Where do You have agent skills?`),
        initial: SkillslintConfigHandler.DEFAULT_SKILLS_PATH,
      },
    ]);

    this.modulesConfig.modules.skillslint = {
      path: skillslintPath,
    };
  }

  getConfigFromModules(): QoqConfig {
    const {
      modules: { skillslint },
    } = this.modulesConfig;

    if (skillslint) {
      this.config.skillslint = { path: skillslint.path };
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    const { modules } = this.modulesConfig;
    const { skillslint } = this.config;

    if (skillslint) {
      const { path } = skillslint;

      modules.skillslint = {
        path,
      };
    }

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    if (this.modulesConfig.modules.skillslint) {
      this.packages = ['@ladamczyk/skillslint'];
    }

    return super.getPackages();
  }
}
