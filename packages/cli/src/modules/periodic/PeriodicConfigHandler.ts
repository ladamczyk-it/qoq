import { QoqConfig, TPeriodicToolName } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

export class PeriodicConfigHandler extends AbstractConfigHandler {
  static readonly DEFAULT_PERIOD_IN_DAYS = 14;

  // The wizard question arrives with the second periodic tool (M2).
  getPrompts(): Promise<void> {
    return Promise.resolve();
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
}
