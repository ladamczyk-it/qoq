import { EExitCode } from '@ladamczyk/qoq-utils';

import { AbstractExecutor } from '../abstract/AbstractExecutor.ts';
import { EModulesEslint, EModulesOxlint, IModuleLintConfig } from '../lint/types.ts';
import { ISelfcheckWarnings } from '../runner/summary.ts';

import { collectRedundancies, IRedundancyWarning, TRulesRecord } from './checks.ts';

const formatWarningLine = (warning: IRedundancyWarning): string => {
  if (warning.reason === 'removed') {
    return `${warning.path} — removed, use periodic.tools: ['outdated']`;
  }

  const reason =
    warning.reason === 'default'
      ? 'matches the tool default'
      : `already set in ${warning.template ?? 'the'} base config`;

  return `${warning.path} = ${warning.value} — ${reason}`;
};

// In-process "self health check": warns about redundant qoq.config.* entries that
// duplicate a tool default or a rule already declared in the selected ESLint base
// config. It spawns no binary and is non-blocking — it only ever reports.
// It hands its warnings over through getWarnings() rather than printing them, so the
// run summary can show them without anything writing to stdout mid-render.
export class BasicExecutor extends AbstractExecutor {
  private warnings: ISelfcheckWarnings = { lines: [], hasRemovedEntries: false };

  protected getCommandName(): string {
    return 'Selfcheck';
  }

  protected getCommandArgs(): string[] {
    return [];
  }

  getWarnings(): ISelfcheckWarnings {
    return this.warnings;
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

    const baseRulesByIndex = await this.loadBaseRules(config.lint?.configs ?? []);
    const warnings = collectRedundancies(config, baseRulesByIndex);

    this.warnings = {
      lines: warnings.map(formatWarningLine),
      // A removed key is not redundant, it is stale: the header has to say the user must act.
      hasRemovedEntries: warnings.some((warning) => warning.reason === 'removed'),
    };

    // Always OK — the config health check never fails a run, it only warns.
    return EExitCode.OK;
  }

  // Resolve the base rules for every entry that extends a qoq-eslint-v9-* or
  // qoq-oxlint-* template by importing the template at runtime (it is a peer
  // dependency installed in the consumer project). Missing/uninstalled templates
  // are skipped silently.
  private async loadBaseRules(
    entries: IModuleLintConfig[]
  ): Promise<Record<number, TRulesRecord | undefined>> {
    const baseRulesByIndex: Record<number, TRulesRecord | undefined> = {};
    const knownTemplates = new Set<string>([
      ...Object.values(EModulesEslint),
      ...Object.values(EModulesOxlint),
    ]);

    await Promise.all(
      entries.map(async (entry, index) => {
        const { template } = entry;

        if (!template || !knownTemplates.has(template)) {
          return;
        }

        try {
          // ESLint presets export an array of layers, oxlint ones a single merged config.
          const { configs } = (await import(`@ladamczyk/${template}`)) as {
            configs?: { base?: { rules?: TRulesRecord } | Array<{ rules?: TRulesRecord }> };
          };

          baseRulesByIndex[index] = [configs?.base ?? []]
            .flat()
            .reduce<TRulesRecord | undefined>(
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
}
