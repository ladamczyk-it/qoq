import { readFileSync, writeFileSync } from 'fs';

import { EExitCode, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { toPosix } from '../../helpers/paths.ts';
import { AbstractApiWithProgressExecutor } from '../abstract/AbstractApiWithProgressExecutor.ts';
import { IExecutorOptions } from '../types.ts';

import { logPrefix } from './logPrefix.ts';
import { metricOf } from './metric.ts';
import {
  createIgnoreFilter,
  isSupportedOxfmtFile,
  loadOxfmtConfig,
  resolveOxfmtOptions,
  type ILoadedOxfmtConfig,
} from './oxfmtConfig.ts';
import { expandPatterns, narrowStaged } from './targets.ts';

import type { FormatConfig } from 'oxfmt';

interface ITarget {
  display: string;
  options: FormatConfig;
}

export class OxfmtExecutor extends AbstractApiWithProgressExecutor<string[]> {
  protected getCommandName(): string {
    return 'format';
  }

  protected async prepare(
    _args: string[],
    _options: IExecutorOptions,
    files: string[] = []
  ): Promise<string[]> {
    const { srcPath, modules } = this.modulesConfig;
    const sources = modules.format?.sources ?? [srcPath];
    const paths =
      files.length === 0 ? await expandPatterns(sources) : await narrowStaged(sources, files);

    if (paths.length === 0) {
      throw new TerminateExecutorGracefully('no matching files');
    }

    return paths;
  }

  protected async execute(
    _args: string[],
    options: IExecutorOptions,
    paths: string[]
  ): Promise<EExitCode> {
    const config = await this.readConfig();
    const targets = this.resolveTargets(config, paths);

    if (targets.length === 0) {
      throw new TerminateExecutorGracefully('no matching files');
    }

    // Resolved from the consumer's on-demand install (via @ladamczyk/qoq-oxfmt);
    // kept external in rolldown.config.js.
    const { format } = await import('oxfmt');

    const fix = options.fix && !options.json;
    const showProgress = this.showProgress(options);
    const unformatted: string[] = [];
    const unparsable: string[] = [];
    const diagnostics: string[] = [];

    for (const target of targets) {
      if (showProgress) {
        this.printProgress(target.display);
      }

      const outcome = await this.formatFile(format, target, fix, showProgress);

      if (outcome.status === 'unparsable') {
        unparsable.push(target.display);
        diagnostics.push(...outcome.diagnostics);
      } else if (outcome.status === 'unformatted') {
        unformatted.push(target.display);
      }
    }

    if (showProgress) {
      this.clearProgress();
    }

    if (diagnostics.length > 0) {
      process.stderr.write(diagnostics.join(''));
    }

    if (options.json) {
      this.writeReport({ issues: [...unparsable, ...unformatted] }, options.output);
    }

    this.reportMetric(metricOf(unformatted.length, unparsable.length, fix));

    return unparsable.length > 0 || (!fix && unformatted.length > 0)
      ? EExitCode.ERROR
      : EExitCode.OK;
  }

  private async formatFile(
    format: typeof import('oxfmt').format,
    { display, options }: ITarget,
    fix: boolean,
    showProgress: boolean
  ): Promise<{ status: 'ok' | 'unformatted' } | { status: 'unparsable'; diagnostics: string[] }> {
    const input = readFileSync(display, 'utf8');
    const result = await format(display, input, options);

    if (result.errors.length > 0) {
      const configError = result.errors.find((error) =>
        error.message.startsWith('Failed to parse configuration')
      );

      if (configError) {
        this.failWithCrash(configError.message);
      }

      if (result.errors.every((error) => error.message.startsWith('Unsupported file type:'))) {
        return { status: 'ok' };
      }

      return {
        status: 'unparsable',
        diagnostics: result.errors.map(
          (error) => error.codeframe ?? `${display}: ${error.message}\n`
        ),
      };
    }

    if (result.code === input) {
      return { status: 'ok' };
    }

    if (fix) {
      writeFileSync(display, result.code);
    } else {
      if (showProgress) {
        this.clearProgress();
      }

      process.stderr.write(`${logPrefix('warn')} ${display}\n`);
    }

    return { status: 'unformatted' };
  }

  private async readConfig(): Promise<ILoadedOxfmtConfig> {
    try {
      return await loadOxfmtConfig(resolveCwdRelativePath(this.modulesConfig.configPaths.format));
    } catch (error) {
      return this.failWithCrash(error instanceof Error ? error.message : String(error));
    }
  }

  private resolveTargets(config: ILoadedOxfmtConfig, paths: string[]): ITarget[] {
    const isIgnored = createIgnoreFilter(config.configDir, config.ignorePatterns);
    const targets: ITarget[] = [];

    for (const file of paths) {
      if (!isSupportedOxfmtFile(file) || isIgnored(file)) {
        continue;
      }

      const display = toPosix(file);
      const options = resolveOxfmtOptions(config, file);

      // oxfmt skips .svelte files unless the svelte plugin is enabled for that file.
      if (display.endsWith('.svelte') && !options.svelte) {
        continue;
      }

      targets.push({ display, options });
    }

    return targets;
  }
}
