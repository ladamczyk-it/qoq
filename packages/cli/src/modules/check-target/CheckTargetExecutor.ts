import { TPeriodicToolName } from '../../helpers/types.ts';
import { AbstractPeriodicExecutor } from '../abstract/AbstractPeriodicExecutor.ts';
import { IExecutorOptions } from '../types.ts';

export class CheckTargetExecutor extends AbstractPeriodicExecutor {
  getName(): string {
    return 'Check-target';
  }

  protected getCommandName(): TPeriodicToolName {
    return 'check-target';
  }

  // `--json` writes @ladamczyk/check-target's result verbatim; a failing or skipped
  // result stays advisory, so its status is never read.
  protected async runPeriodicTool(options: IExecutorOptions): Promise<void> {
    const { analyzeTarget, formatHumanReport } = await import('@ladamczyk/check-target');
    const result = await analyzeTarget({});

    const hasSuggestion = !result.skipped && result.suggestedTarget !== null;

    this.reportMetric(
      hasSuggestion ? `suggests ${result.suggestedTarget}` : 'no suggestion',
      hasSuggestion
    );

    if (options.json) {
      this.writeReport(result, options.output);
    }

    if (!this.silent) {
      process.stdout.write(formatHumanReport(result));
    }
  }
}
