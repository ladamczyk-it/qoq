import { EExitCode } from '@ladamczyk/qoq-utils';
import c from 'picocolors';

import { AbstractExecutor } from '../abstract/AbstractExecutor.ts';
import { EModulesEslint, IModuleEslintConfig } from '../eslint/types.ts';

import { collectRedundancies, IRedundancyWarning, TRulesRecord } from './checks.ts';

// In-process "self health check": warns about redundant qoq.config.* entries that
// duplicate a tool default or a rule already declared in the selected ESLint base
// config. It spawns no binary and is non-blocking — it only ever reports.
export class BasicExecutor extends AbstractExecutor {
  protected getCommandName(): string {
    return 'Selfcheck';
  }

  protected getCommandArgs(): string[] {
    return [];
  }

  // Nothing to resolve: the self-check reads modulesConfig directly.
  protected prepare(): Promise<void> {
    return Promise.resolve();
  }

  protected async execute(): Promise<string | EExitCode> {
    const config = this.modulesConfig.rawConfig;

    if (!config) {
      return EExitCode.OK;
    }

    const baseRulesByIndex = await this.loadBaseRules(config.eslint ?? []);
    const warnings = collectRedundancies(config, baseRulesByIndex);

    if (warnings.length > 0 && !this.silent) {
      this.printWarnings(warnings);
    }

    // Always OK — the config health check never fails a run, it only warns.
    return EExitCode.OK;
  }

  // Resolve the base rules for every entry that extends a qoq-eslint-v9-* template
  // by importing the template at runtime (it is a peer dependency installed in the
  // consumer project). Missing/uninstalled templates are skipped silently.
  private async loadBaseRules(
    entries: IModuleEslintConfig[]
  ): Promise<Record<number, TRulesRecord | undefined>> {
    const baseRulesByIndex: Record<number, TRulesRecord | undefined> = {};

    await Promise.all(
      entries.map(async (entry, index) => {
        const { template } = entry;

        if (!template || !(Object.values(EModulesEslint) as string[]).includes(template)) {
          return;
        }

        try {
          const { configs } = (await import(`@ladamczyk/${template}`)) as {
            configs?: { base?: Array<{ rules?: TRulesRecord }> };
          };

          baseRulesByIndex[index] = configs?.base?.reduce<TRulesRecord | undefined>(
            (merged, layer) => (layer.rules ? { ...merged, ...layer.rules } : merged),
            undefined
          );
        } catch {
          // Template not installed — nothing to compare against.
        }
      })
    );

    return baseRulesByIndex;
  }

  private printWarnings(warnings: IRedundancyWarning[]): void {
    const label = warnings.length === 1 ? 'entry' : 'entries';
    // A removed key is not redundant, it is stale: the header has to say the user must act.
    const hasRemoved = warnings.some((warning) => warning.reason === 'removed');

    process.stdout.write(
      c.yellow(
        hasRemoved
          ? `\nConfig health check found ${warnings.length} entries to update:\n`
          : `\nConfig health check found ${warnings.length} redundant ${label}:\n`
      )
    );

    warnings.forEach((warning) => {
      if (warning.reason === 'removed') {
        process.stdout.write(
          c.yellow(`  • ${warning.path} — removed, use periodic.tools: ['outdated']\n`)
        );

        return;
      }

      const reason =
        warning.reason === 'default'
          ? 'matches the tool default'
          : `already set in ${warning.template ?? 'the'} base config`;

      process.stdout.write(c.yellow(`  • ${warning.path} = ${warning.value} — ${reason}\n`));
    });
  }
}
