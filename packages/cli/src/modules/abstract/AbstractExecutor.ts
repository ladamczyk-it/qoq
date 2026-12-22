import { existsSync, rmSync, writeFileSync } from 'fs';

import { EExitCode } from '@ladamczyk/qoq-utils';
import c from 'picocolors';

import { capitalizeFirstLetter, formatExecutionTime } from '../../helpers/common.ts';
import { ExecutorCrashError } from '../../helpers/exceptions/ExecutorCrashError.ts';
import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { drainSuggestedSkills } from '../../helpers/skillHint.ts';
import { IExecutorReporter, IToolOutcome } from '../runner/types.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

interface IExecutor {
  getName: () => string;
  run: (options: IExecutorOptions, files?: string[]) => Promise<EExitCode>;
}

// Shared base for every executor: owns construction, the run() orchestration
// (timing, messaging, cache args → prepare → warmup → execute, error handling)
// and the prepare-error handler. The actual execute() is left to the subclasses:
// every tool drives its JS API, so AbstractApiExecutor is the one mid-level base.
//
// `TContext` is whatever prepare() resolves for execute() to consume; run()
// carries the value between them. It defaults to `void` for the executors that
// need nothing — a tool whose whole input is modulesConfig.
export abstract class AbstractExecutor<TContext = void> implements IExecutor {
  protected modulesConfig: IModulesConfig;
  protected silent: boolean;
  protected hideTimer: boolean;
  protected reporter: IExecutorReporter | undefined;
  private metric: string | undefined;
  private isAdvisory = false;

  constructor(modulesConfig: IModulesConfig, silent: boolean = false, hideTimer: boolean = false) {
    this.modulesConfig = modulesConfig;
    this.silent = silent;
    this.hideTimer = hideTimer;
  }

  getName(): string {
    return capitalizeFirstLetter(this.getCommandName());
  }

  async run(options: IExecutorOptions, files?: string[]): Promise<EExitCode> {
    const { status } = await this.runTool(options, files);

    if (status === 'findings') {
      return EExitCode.ERROR;
    }

    return status === 'crashed' ? EExitCode.EXCEPTION : EExitCode.OK;
  }

  // Never exits the process: a crash or a skip comes back as the outcome, so one
  // tool ending doesn't end the others.
  async runTool(
    options: IExecutorOptions,
    files?: string[],
    reporter?: IExecutorReporter
  ): Promise<IToolOutcome> {
    const consoleTimeName = `${this.getName()} execution time:`;
    const startTime = performance.now();
    const framed = !reporter && !this.silent;
    const outcome = (
      status: IToolOutcome['status'],
      extra: Pick<IToolOutcome, 'metric' | 'reason' | 'isAdvisory'> = {}
    ): IToolOutcome => ({
      status,
      durationMs: performance.now() - startTime,
      ...extra,
      suggestedSkills: status === 'done' || status === 'findings' ? drainSuggestedSkills() : [],
    });

    this.metric = undefined;
    this.isAdvisory = false;
    this.reporter = reporter;
    drainSuggestedSkills();

    if (framed) {
      process.stdout.write(c.green(`\nRunning ${this.getName()}:\n`));
    }

    const args = [...this.getCommandArgs()];

    try {
      this.applyCacheArgs(args, options);

      const context = await this.prepare(args, options, files);

      if (options.warmup) {
        return outcome('done');
      }

      const code = await this.execute(args, options, context);
      const extra = {
        ...(this.metric !== undefined && { metric: this.metric }),
        ...(this.isAdvisory ? { isAdvisory: true } : {}),
      };

      return outcome(code === EExitCode.OK ? 'done' : 'findings', extra);
    } catch (error) {
      if (error instanceof TerminateExecutorGracefully) {
        return outcome('skipped', { reason: error.message || 'skipped' });
      }

      if (error instanceof ExecutorCrashError) {
        return outcome('crashed', { reason: error.message });
      }

      const reason = describeValue(error);

      process.stderr.write(`${reason}\n`);

      return outcome('crashed', { reason });
    } finally {
      this.reporter = undefined;

      if (framed && !this.hideTimer) {
        process.stdout.write(
          `${c.italic(c.gray(consoleTimeName))} ${formatExecutionTime(performance.now() - startTime)}\n`
        );
      }
    }
  }

  protected reportMetric(metric: string, isAdvisory = false): void {
    this.metric = metric;
    this.isAdvisory = isAdvisory;
  }

  protected failWithCrash(message: string): never {
    process.stderr.write(c.red(`${message}\n`));

    throw new ExecutorCrashError(message);
  }

  // Writes the tool's lean `--json` report to <output>/<tool>-report.json. Lives
  // here rather than on AbstractApiExecutor because `--json` is every executor's
  // concern — the filename convention is what skills/qoq/scripts/summarize.mjs
  // parses, so it is owned in one place.
  protected writeReport(report: unknown, output: string): void {
    writeFileSync(`${output}/${this.getCommandName()}-report.json`, JSON.stringify(report));
  }

  // Where this executor's cache file lives, or undefined for a tool that has no
  // cache of its own (outdated, Prettier, the self-check). Declaring the absence is
  // what lets those executors keep the shared prepare() step instead of
  // overriding it wholesale to dodge a cache they never had.
  protected getCachePath(): string | undefined {
    return undefined;
  }

  // Invariant part of run(), not a subclass hook: appends `--cache --cache-location`
  // to args and, on warmup, clears the cache file. Executors drive JS APIs and
  // take their cache options directly, so the args are not consumed as CLI flags;
  // the warmup clear is the effective part. Runs before prepare() so a
  // warmed-up executor regenerates its config against an already-cleared cache.
  private applyCacheArgs(args: string[], options: IExecutorOptions): void {
    const cachePath = this.getCachePath();

    if (options.disableCache || !cachePath) {
      return;
    }

    args.push('--cache', '--cache-location', cachePath);

    if (options.warmup && existsSync(cachePath)) {
      rmSync(cachePath, { recursive: true, force: true });
    }
  }

  // Resolves whatever execute() needs. Its return value is handed to execute() by run() —
  // state shared through an instance field instead would make an executor
  // single-use by convention with nothing enforcing it.
  protected abstract prepare(
    args: string[],
    options: IExecutorOptions,
    files?: string[]
  ): Promise<TContext>;

  protected handlePrepareError(error: unknown): never {
    if (error instanceof TerminateExecutorGracefully) {
      throw error;
    }

    const message = error instanceof Error ? error.message : describeValue(error);
    const cause =
      error instanceof Error && error.cause !== undefined
        ? ` Caused by: ${describeValue(error.cause)}`
        : '';

    return this.failWithCrash(`Can't load ${this.getName()} package config! ${message}${cause}`);
  }

  protected abstract execute(
    args: string[],
    options: IExecutorOptions,
    context: TContext
  ): Promise<string | EExitCode>;

  protected abstract getCommandName(): string;
  protected abstract getCommandArgs(): string[];
}

// An error and its `cause` are both `unknown`, so neither can be interpolated
// directly — a plain object would render as "[object Object]", which is the
// uninformative output handlePrepareError's reporting exists to replace.
const describeValue = (value: unknown): string => {
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }

  try {
    // JSON.stringify gives undefined for undefined and throws on a circular value
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};
