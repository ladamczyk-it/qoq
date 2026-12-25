import { writeFileSync } from 'fs';

import { getKnipConfig } from '@ladamczyk/qoq-knip';
import { EExitCode } from '@ladamczyk/qoq-utils';

import { formatCode } from '../../helpers/formatCode.ts';
import { QOQ_DIR } from '../../helpers/constants.ts';
import { resolveCliPackagePath } from '../../helpers/paths.ts';
import { EConfigType } from '../../helpers/types.ts';
import { AbstractApiExecutor } from '../abstract/AbstractApiExecutor.ts';
import { IExecutorOptions } from '../types.ts';

import {
  buildKnipReport,
  countKnipErrors,
  formatConfigurationHints,
  formatKnipIssues,
} from './knipReport.ts';
import { IModuleKnipConfig } from './types.ts';

interface IKnipContext {
  configFilePath: string;
}

export class KnipExecutor extends AbstractApiExecutor<IKnipContext> {
  static readonly CACHE_PATH = `${QOQ_DIR}/cache/.knipcache`;

  protected getCommandName(): string {
    return 'knip';
  }

  protected getCachePath(): string {
    return KnipExecutor.CACHE_PATH;
  }

  protected async execute(
    _args: string[],
    options: IExecutorOptions,
    { configFilePath }: IKnipContext
  ): Promise<string | EExitCode> {
    // Knip's own CLI installs this guard; `main` doesn't, and an unhandled rejection
    // from a plugin would otherwise kill qoq with a bare stack trace.
    // A throw from an event listener would kill the process, so it rejects a race instead.
    const unhandled: { reject?: (reason: unknown) => void } = {};
    const rejectedOnUnhandled = new Promise<never>((_resolve, reject) => {
      unhandled.reject = reject;
    });
    const onUnhandledRejection = (reason: unknown): void => {
      unhandled.reject?.(reason);
    };
    let knipOptions;
    let results;

    process.on('unhandledRejection', onUnhandledRejection);

    try {
      // Imported inside the try so a qoq-knip without ./api reports a real message.
      const { createOptions, main } = await import('@ladamczyk/qoq-knip/api');

      // Knip's autofix is deliberately never enabled: no fix, fix-type or allow-remove-files.
      knipOptions = await createOptions({
        args: {
          config: configFilePath,
          exclude: ['enumMembers'],
          'no-config-hints': !options.configHints,
          production: options.production,
          cache: !options.disableCache,
          'cache-location': KnipExecutor.CACHE_PATH,
          'no-progress': Boolean(options.json),
        },
      });
      results = await Promise.race([rejectedOnUnhandled, main(knipOptions)]);
    } catch (error) {
      return this.handlePrepareError(error);
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }

    if (options.json) {
      this.writeReport(buildKnipReport(knipOptions, results), options.output);
    }

    const output = [
      formatKnipIssues(knipOptions, results),
      formatConfigurationHints(knipOptions, results),
    ].filter(Boolean);

    if (output.length > 0) {
      process.stdout.write(`${output.join('\n')}\n`);
    } else if (!results.hasConfigLoadErrors) {
      // Knip's own CLI prints this line; `main` doesn't, so a clean run would write nothing.
      process.stdout.write('✂️  Excellent, Knip found no issues.\n');
    }

    // A crash rather than a returned code: a non-OK return reads as "findings".
    if (results.hasConfigLoadErrors) {
      return this.handlePrepareError(new Error('Knip failed to load a configuration file'));
    }

    const errors = countKnipErrors(knipOptions, results);

    this.reportMetric(`${errors} issues`);

    return errors > 0 ? EExitCode.ERROR : EExitCode.OK;
  }

  protected prepare(): Promise<IKnipContext> {
    try {
      const {
        srcPath,
        configType,
        workspaces,
        modules: { knip },
      } = this.modulesConfig;
      const {
        entry,
        project,
        ignore,
        ignoreDependencies,
        ignoreBinaries,
        ignoreFiles,
        ignoreMembers,
        ignoreUnresolved,
        workspaces: extraWorkspaces,
      } = knip as IModuleKnipConfig;
      const configFilePath = resolveCliPackagePath(
        `/bin/knip.config.${configType === EConfigType.ESM ? 'm' : 'c'}js`
      );

      const configForFile = getKnipConfig(
        srcPath,
        entry,
        project,
        ignore,
        ignoreDependencies,
        ignoreBinaries,
        ignoreFiles,
        ignoreMembers,
        ignoreUnresolved
      );

      let configToWrite: unknown = configForFile;

      if (workspaces || extraWorkspaces) {
        // @todo entry and project are destructured only to drop them from `rest`
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { entry: srcEntry, project: srcProject, ...rest } = configForFile;
        // Once Knip sees `workspaces`, top-level entry/project no longer apply to the root,
        // so the root moves to "." unless npm workspaces already name every package.
        const rootWorkspaces = workspaces ?? ['.'];

        configToWrite = {
          ...rest,
          workspaces: {
            ...rootWorkspaces.reduce(
              (acc: Record<string, Record<string, unknown>>, current: string) => {
                acc[current] = {
                  entry,
                  project,
                };
                return acc;
              },
              {}
            ),
            ...extraWorkspaces,
          },
        };
      }

      writeFileSync(
        configFilePath,
        formatCode(this.modulesConfig.configType, {}, [], JSON.stringify(configToWrite))
      );

      return Promise.resolve({ configFilePath });
    } catch (e) {
      return this.handlePrepareError(e);
    }
  }
}
