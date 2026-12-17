import { CommonSpawnOptions } from 'child_process';
import { existsSync, rmSync, statSync, writeFileSync } from 'fs';

import { EExitCode, isPackageInstalled } from '@ladamczyk/qoq-utils';
import c from 'picocolors';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { resolveCliPackagePath } from '../../helpers/paths.ts';
import { TPeriodicToolName } from '../../helpers/types.ts';
import { PeriodicConfigHandler } from '../periodic/PeriodicConfigHandler.ts';
import { PERIODIC_TOOL_PACKAGES } from '../periodic/types.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { AbstractApiExecutor } from './AbstractApiExecutor.ts';

const ONE_DAY_IN_MILLISECONDS = 86_400_000;

export abstract class AbstractPeriodicExecutor extends AbstractApiExecutor {
  constructor(
    modulesConfig: IModulesConfig,
    silent: boolean = false,
    hideTimer: boolean = false,
    private readonly ignoreLock: boolean = false
  ) {
    super(modulesConfig, silent, hideTimer);
  }

  async run(
    options: IExecutorOptions,
    files?: string[],
    stdio?: CommonSpawnOptions['stdio']
  ): Promise<EExitCode>;
  async run(
    options: IExecutorOptions,
    files?: string[],
    stdio?: CommonSpawnOptions['stdio'],
    captureOutput?: boolean
  ): Promise<string>;
  // The due check sits here rather than in prepare(): super.run() prints its
  // "Running" header and timer, and a run that isn't due must print nothing.
  async run(
    options: IExecutorOptions,
    files?: string[],
    stdio: CommonSpawnOptions['stdio'] = 'inherit',
    captureOutput: boolean = false
  ): Promise<string | EExitCode> {
    if (!options.warmup) {
      this.exitUnlessInstalled();

      if (!this.ignoreLock && !this.isDue()) {
        return EExitCode.OK;
      }
    }

    return super.run(options, files, stdio, captureOutput);
  }

  protected abstract getCommandName(): TPeriodicToolName;

  protected abstract runPeriodicTool(options: IExecutorOptions): Promise<void>;

  protected prepare(): Promise<void> {
    return Promise.resolve();
  }

  protected async execute(_args: string[], options: IExecutorOptions): Promise<EExitCode> {
    try {
      await this.runPeriodicTool(options);

      // Inside the try: under npx the lock path falls back to the cwd, whose
      // missing bin/ would otherwise surface as "Unknown error!" and exit 2.
      if (!this.ignoreLock) {
        writeFileSync(this.getLockPath(), '');
      }
    } catch (error) {
      if (!this.silent) {
        process.stderr.write(
          c.yellow(
            `${this.getName()} skipped: ${error instanceof Error ? error.message : String(error)}\n`
          )
        );
      }

      // Otherwise the qoq skill's digest reads a half-written or previous report.
      if (options.json) {
        rmSync(`${options.output}/${this.getCommandName()}-report.json`, { force: true });
      }
    }

    return EExitCode.OK;
  }

  // Unlike a failed run, a missing package is the user's to fix, so it fails the
  // run whether or not the tool is due.
  private exitUnlessInstalled(): void {
    const packageName = PERIODIC_TOOL_PACKAGES[this.getCommandName()];

    if (isPackageInstalled(packageName)) {
      return;
    }

    process.stderr.write(
      c.red(`${this.getName()} needs ${packageName}: run \`npm i -D ${packageName}\`.\n`)
    );
    process.exit(EExitCode.EXCEPTION);

    throw new TerminateExecutorGracefully();
  }

  // mtimeMs, not birthtime: rewriting an existing file doesn't move birthtime,
  // and some filesystems report it as 0.
  private isDue(): boolean {
    const lockPath = this.getLockPath();

    if (!existsSync(lockPath)) {
      return true;
    }

    const every =
      this.modulesConfig.modules.periodic?.every ?? PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS;

    return (
      every === 0 || Date.now() - statSync(lockPath).mtimeMs >= every * ONE_DAY_IN_MILLISECONDS
    );
  }

  private getLockPath(): string {
    return resolveCliPackagePath(`/bin/.${this.getCommandName()}-lock`);
  }
}
