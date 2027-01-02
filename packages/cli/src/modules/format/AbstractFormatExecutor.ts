import { resolveCwdRelativePath } from '@ladamczyk/qoq-utils';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { AbstractApiWithProgressExecutor } from '../abstract/AbstractApiWithProgressExecutor.ts';

import { logPrefix } from './logPrefix.ts';
import { metricOf } from './metric.ts';

// Shared scaffolding for the CLI's API-driven format executors (Oxfmt, Prettier).
export abstract class AbstractFormatExecutor<
  TContext = void,
> extends AbstractApiWithProgressExecutor<TContext> {
  protected getCommandName(): string {
    return 'format';
  }

  protected getFormatSources(): string[] {
    return this.modulesConfig.modules?.format?.sources ?? [this.modulesConfig.srcPath];
  }

  protected getFormatConfigPath(): string {
    return resolveCwdRelativePath(this.modulesConfig.configPaths.format);
  }

  protected noMatchingFiles(): never {
    throw new TerminateExecutorGracefully('no matching files');
  }

  // Clear the in-place progress line first so the persistent line doesn't get
  // appended to it mid-overwrite.
  protected reportFormatLine(
    level: 'warn' | 'error',
    message: string,
    showProgress: boolean
  ): void {
    if (showProgress) {
      this.clearProgress();
    }

    process.stderr.write(`${logPrefix(level)} ${message}\n`);
  }

  protected reportFormatMetric(unformatted: number, unparsable: number, fix: boolean): void {
    this.reportMetric(metricOf(unformatted, unparsable, fix));
  }
}
