import { writeFileSync } from 'fs';
import { relative } from 'path';
import { pathToFileURL } from 'url';

import { StylelintConfig } from '@ladamczyk/qoq-stylelint-css';
import { EExitCode, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';
import micromatch from 'micromatch';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { formatCode } from '../../helpers/formatCode.ts';
import { QOQ_DIR } from '../../helpers/constants.ts';
import { resolveCliPackagePath } from '../../helpers/paths.ts';
import { suggestSkill } from '../../helpers/skillHint.ts';
import { EConfigType } from '../../helpers/types.ts';
import {
  AbstractApiWithProgressExecutor,
  PROGRESS_RULE_ID,
} from '../abstract/AbstractApiWithProgressExecutor.ts';
import { IExecutorOptions } from '../types.ts';

import { EModulesStylelint, TModuleStylelintConfig } from './types.ts';

import type { Root } from 'postcss';
import type {
  Config as TStylelintApiConfig,
  LinterResult,
  Plugin,
  PostcssResult,
  Rule,
} from 'stylelint';

interface IStylelintReportWarning {
  line: number;
  column: number;
  rule: string;
  severity: string;
  text: string;
  fixable: boolean;
}

type TStylelintReport = { source: string | undefined; warnings: IStylelintReportWarning[] }[];

// What prepare() resolves for execute(): stylelint runs through its JS API
// rather than a spawned binary, so there are no CLI args to carry this.
interface IStylelintContext {
  targets: string[];
  strict: boolean;
  configFile: string;
}

export class StylelintExecutor extends AbstractApiWithProgressExecutor<IStylelintContext> {
  static readonly CACHE_PATH = `${QOQ_DIR}/cache/.stylelintcache`;

  /** Shared with justify-disable so both runs agree on which files count as stylelint's. */
  static getFilesGlob(stylelint: TModuleStylelintConfig, srcPath: string): string {
    if ('pattern' in stylelint && stylelint.pattern) {
      return stylelint.pattern;
    }

    if ('template' in stylelint && stylelint.template) {
      return stylelint.template === String(EModulesStylelint.STYLELINT_SCSS)
        ? `${srcPath}/**/*.{css,scss,sass}`
        : `${srcPath}/**/*.css`;
    }

    throw new Error('Bad config!');
  }

  protected getCommandName(): string {
    return 'stylelint';
  }

  protected getCachePath(): string {
    return StylelintExecutor.CACHE_PATH;
  }

  protected async execute(
    _args: string[],
    options: IExecutorOptions,
    { targets, strict, configFile }: IStylelintContext
  ): Promise<string | EExitCode> {
    const { default: stylelint } = await import('stylelint');

    const showProgress = this.showProgress(options);

    const result = await stylelint.lint({
      files: targets,
      // stylelint's `config` fully replaces `configFile` rather than merging
      // with it, so the progress plugin can only be added by loading the
      // generated config and appending to it — never both together.
      ...(showProgress ? { config: await this.getProgressConfig(configFile) } : { configFile }),
      fix: options.fix,
      cache: !options.disableCache,
      cacheLocation: StylelintExecutor.CACHE_PATH,
      cacheStrategy: 'metadata',
      ignorePattern: [`${QOQ_DIR}/**`],
      formatter: 'string',
      allowEmptyInput: true,
      // Adds `fix` to each autofixable warning, so the skill hint can tell the rest apart.
      computeEditInfo: true,
      ...(strict ? { maxWarnings: 0 } : {}),
    });

    this.reportMetric(
      `${result.results.reduce((count, file) => count + file.warnings.length, 0)} problems`
    );

    if (showProgress) {
      this.finishProgress(!result.errored && !result.maxWarningsExceeded);
    }

    if (result.results.some(({ warnings }) => warnings.some(({ fix }) => !fix))) {
      suggestSkill('fix');
    }

    if (options.json) {
      this.writeReport(this.buildReport(result), options.output);
    }

    process.stdout.write(result.report);

    return result.errored || result.maxWarningsExceeded ? EExitCode.ERROR : EExitCode.OK;
  }

  protected prepare(
    _args: string[],
    _options: IExecutorOptions,
    files: string[] = []
  ): Promise<IStylelintContext> {
    const {
      srcPath,
      configType,
      modules: { stylelint },
      configPaths: { stylelint: configPath },
    } = this.modulesConfig;

    if (!stylelint) {
      throw new TerminateExecutorGracefully('not configured');
    }

    const { strict } = stylelint;

    let rest: StylelintConfig;

    if ('pattern' in stylelint && stylelint.pattern) {
      // @todo the destructured key is only there to drop it from the rest
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { pattern, ...other } = stylelint;

      rest = other;
    } else if ('template' in stylelint && stylelint.template) {
      // @todo the destructured key is only there to drop it from the rest
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { template, ...other } = stylelint;

      rest = other;
    } else {
      throw new Error('Bad config!');
    }

    const glob = StylelintExecutor.getFilesGlob(stylelint, srcPath);

    // Staged files arrive unfiltered (lint-staged may hand over every staged
    // path), so keep only what the configured glob covers; stylelint would
    // otherwise parse a .ts file as CSS.
    const targets = files.length > 0 ? micromatch(files, glob) : [glob];

    if (targets.length === 0) {
      throw new TerminateExecutorGracefully('no matching files');
    }

    try {
      const configFilePath = resolveCliPackagePath(
        `/bin/stylelint.config.${configType === EConfigType.ESM ? 'm' : 'c'}js`
      );

      // The template is pulled in through stylelint's own `extends` rather
      // than merged here: stylelint concatenates plugins/overrides and lets
      // the consumer's rules win, and resolving it by name keeps the
      // template's own extends/plugins rooted in the template package.
      const config =
        'template' in stylelint && stylelint.template
          ? {
              ...rest,
              extends: [`@ladamczyk/${stylelint.template}`, ...[rest.extends ?? []].flat()],
            }
          : rest;

      writeFileSync(
        configFilePath,
        formatCode(configType, {}, [`const config = ${JSON.stringify(config)}`], 'config')
      );

      return Promise.resolve({
        strict: !!strict,
        configFile: resolveCwdRelativePath(configPath),
        targets,
      });
    } catch (e) {
      return this.handlePrepareError(e);
    }
  }

  // Stylelint's JS API exposes no per-file callback on `lint()`; a plugin
  // rule's `rule()` (invoked once per linted file, regardless of whether it
  // reports anything) is the only hook available. Loads the generated config
  // (rather than passing `configFile`, which `config` would otherwise
  // override wholesale) and appends the progress plugin to it.
  private async getProgressConfig(configFile: string): Promise<TStylelintApiConfig> {
    const { default: baseConfig } = (await import(pathToFileURL(configFile).toString())) as {
      default: TStylelintApiConfig;
    };

    const existingPlugins = baseConfig.plugins ? [baseConfig.plugins].flat() : [];

    // Never calls `result.warn()`, so it can't contribute to warning/error
    // counts. `ruleName`/`messages` are only required to satisfy stylelint's
    // `Rule` type; they're not read for a plugin rule that reports nothing.
    const progressRule: Rule = Object.assign(
      () => (_root: Root, result: PostcssResult) => {
        const file = result.opts.from;

        if (file) {
          this.printProgress(relative(process.cwd(), file));
        }
      },
      { ruleName: PROGRESS_RULE_ID, messages: {} }
    );

    const progressPlugin: Plugin = { ruleName: PROGRESS_RULE_ID, rule: progressRule };

    return {
      ...baseConfig,
      plugins: [...existingPlugins, progressPlugin],
      rules: { ...baseConfig.rules, [PROGRESS_RULE_ID]: true },
    };
  }

  // Lean JSON report for `--json`: drop stylelint's internal `_postcssResult`
  // blobs and keep only what summarize.mjs needs — per-file warnings, plus a
  // `fixable` flag derived from rule metadata (the json formatter omits it).
  private buildReport(result: LinterResult): TStylelintReport {
    const meta = result.ruleMetadata ?? {};

    return result.results.map((file) => ({
      source: file.source,
      warnings: file.warnings.map((warning) => ({
        line: warning.line,
        column: warning.column,
        rule: warning.rule,
        severity: warning.severity,
        text: warning.text,
        fixable: Boolean(meta[warning.rule]?.fixable),
      })),
    }));
  }
}
