import { TPeriodicToolName } from '../../helpers/types.ts';
import { AbstractPeriodicExecutor } from '../abstract/AbstractPeriodicExecutor.ts';
import { IExecutorOptions } from '../types.ts';

export class CheckEngineExecutor extends AbstractPeriodicExecutor {
  getName(): string {
    return 'Check-engine';
  }

  protected getCommandName(): TPeriodicToolName {
    return 'check-engine';
  }

  // `--json` writes @ladamczyk/check-engine's Report verbatim; a failing report
  // stays advisory, so `ok` is never read.
  protected async runPeriodicTool(options: IExecutorOptions): Promise<void> {
    const { check, formatHuman } = await import('@ladamczyk/check-engine');
    const report = await check();

    const failed = report.workspaces.filter((workspace) => workspace.status === 'fail').length;

    this.reportMetric(`${failed} of ${report.workspaces.length} workspaces fail`, failed > 0);

    if (options.json) {
      this.writeReport(report, options.output);
    }

    if (!this.silent) {
      process.stdout.write(formatHuman(report.workspaces));
    }
  }
}
