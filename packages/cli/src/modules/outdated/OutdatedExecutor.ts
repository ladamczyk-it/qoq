import { suggestSkill } from '../../helpers/skillHint.ts';
import { TPeriodicToolName } from '../../helpers/types.ts';
import { AbstractPeriodicExecutor } from '../abstract/AbstractPeriodicExecutor.ts';
import { IExecutorOptions } from '../types.ts';

export class OutdatedExecutor extends AbstractPeriodicExecutor {
  getName(): string {
    return 'Outdated';
  }

  protected getCommandName(): TPeriodicToolName {
    return 'outdated';
  }

  // `--json` writes @ladamczyk/outdated's schema v3 result verbatim for
  // summarize.mjs; unless silent, the table of problems prints either way.
  protected async runPeriodicTool(options: IExecutorOptions): Promise<void> {
    const { check, formatTable } = await import('@ladamczyk/outdated');
    const result = await check();

    this.reportMetric(
      `${result.packages.filter(({ flags }) => flags.includes('outdated')).length} outdated`,
      result.packages.some(({ flags }) => flags.some((flag) => flag !== 'ok' && flag !== 'blocked'))
    );

    if (
      result.packages.some(
        ({ flags }) => flags.includes('outdated') || flags.includes('deprecated')
      )
    ) {
      suggestSkill('bump');
    }

    if (options.json) {
      this.writeReport(result, options.output);
    }

    if (!this.silent) {
      process.stdout.write(formatTable(result, { now: new Date() }));
    }
  }
}
