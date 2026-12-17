// @todo prompts.prompt is untyped
/* eslint-disable @typescript-eslint/no-unsafe-call */
import prompts from 'prompts';

import { QoqConfig, TPeriodicToolName } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

import { PERIODIC_TOOL_PACKAGES } from './types.ts';

export class PeriodicConfigHandler extends AbstractConfigHandler {
  static readonly DEFAULT_PERIOD_IN_DAYS = 14;

  async getPrompts(): Promise<void> {
    // A cancelled prompt leaves its answer undefined, hence the defaults.
    const { periodicTools = [] }: { periodicTools?: TPeriodicToolName[] } = await prompts.prompt([
      {
        type: 'multiselect',
        name: 'periodicTools',
        message: 'Which tools should run periodically?',
        choices: Object.keys(PERIODIC_TOOL_PACKAGES).map((name) => ({ title: name, value: name })),
        instructions: false,
      },
    ]);

    let every = PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS;

    if (periodicTools.length > 0) {
      const { periodicEvery = every }: { periodicEvery?: number } = await prompts.prompt([
        {
          type: 'number',
          name: 'periodicEvery',
          message: 'How many days between periodic runs?',
          initial: every,
          min: 0,
        },
      ]);

      every = periodicEvery;
    }

    this.modulesConfig.modules.periodic = { every, tools: periodicTools };
  }

  getConfigFromModules(): QoqConfig {
    const { periodic } = this.modulesConfig.modules;

    if (periodic && periodic.tools.length > 0) {
      this.config.periodic = {
        ...(periodic.every === PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS
          ? {}
          : { every: periodic.every }),
        tools: periodic.tools as TPeriodicToolName[],
      };
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    // Raw values: they are validated when a run starts, not here.
    this.modulesConfig.modules.periodic = {
      every: this.config.periodic?.every ?? PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS,
      tools: this.config.periodic?.tools ?? [],
    };

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    // outdated is already a non-optional peer of the CLI.
    this.packages = (this.modulesConfig.modules.periodic?.tools ?? [])
      .filter((tool) => tool !== 'outdated')
      .map((tool) => PERIODIC_TOOL_PACKAGES[tool as TPeriodicToolName]);

    return super.getPackages();
  }
}
