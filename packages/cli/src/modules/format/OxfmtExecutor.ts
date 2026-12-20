import { spawnSync, SpawnSyncReturns } from 'child_process';
import { createRequire } from 'module';
import { dirname, join } from 'path';
import { stripVTControlCharacters } from 'util';

import { EExitCode, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { toPosix } from '../../helpers/paths.ts';
import { AbstractApiExecutor } from '../abstract/AbstractApiExecutor.ts';
import { IExecutorOptions } from '../types.ts';

import { logPrefix } from './logPrefix.ts';
import { metricOf } from './metric.ts';
import { dropGitIgnored, narrowStaged, resolvePaths } from './targets.ts';

const NO_TARGET = 'Expected at least one target file';

// The `[path:line:column]` frame of a diagnostic, drawn in unicode or ascii, coloured or not.
const DIAGNOSTIC_PATH = /(?:╭─|,-)\[(.+):\d+:\d+\]/g;

const toLines = (stdout: string): string[] => stdout.split('\n').filter(Boolean).map(toPosix);

export class OxfmtExecutor extends AbstractApiExecutor<string[]> {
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
      files.length === 0
        ? await resolvePaths(sources)
        : dropGitIgnored(await narrowStaged(sources, files));

    // oxfmt given no path formats the whole working directory.
    if (paths.length === 0) {
      throw new TerminateExecutorGracefully('no matching files');
    }

    return paths;
  }

  protected execute(
    _args: string[],
    options: IExecutorOptions,
    paths: string[]
  ): Promise<EExitCode> {
    const listed = this.oxfmt('--list-different', paths);

    // A signal, a maxBuffer overflow or a failed spawn: the list is missing or cut short.
    if (listed.error || ![0, 1, 2].includes(listed.status!)) {
      this.crash(listed);
    }

    if (listed.status === 2 && listed.stderr.includes(NO_TARGET)) {
      throw new TerminateExecutorGracefully('no matching files');
    }

    const unformatted = toLines(listed.stdout);
    const unparsable = [
      ...new Set(
        [...stripVTControlCharacters(listed.stderr).matchAll(DIAGNOSTIC_PATH)].map(([, path]) =>
          toPosix(path!)
        )
      ),
    ];

    // 0 is clean, 1 lists files, 2 is also how a syntax error ends: without a file name it is a crash.
    if (listed.status !== 0 && !unformatted.length && !unparsable.length) {
      this.crash(listed);
    }

    const fix = options.fix && !options.json;

    if (fix && unformatted.length) {
      this.write(unformatted);
    }

    // oxfmt's own diagnostics, which name the unparsable files.
    if (unparsable.length) {
      process.stderr.write(listed.stderr);
    }

    if (!fix) {
      for (const file of unformatted) {
        process.stderr.write(`${logPrefix('warn')} ${file}\n`);
      }
    }

    if (options.json) {
      this.writeReport({ issues: [...unparsable, ...unformatted] }, options.output);
    }

    this.reportMetric(metricOf(unformatted.length, unparsable.length, fix));

    const failed = unparsable.length > 0 || (!fix && unformatted.length > 0);

    return Promise.resolve(failed ? EExitCode.ERROR : EExitCode.OK);
  }

  // Given only the listed files, so an unparsable one cannot fail the write.
  private write(paths: string[]): void {
    const written = this.oxfmt('--write', paths);

    if (written.status !== 0) {
      this.crash(written);
    }
  }

  private crash({ error, stderr, status, signal }: SpawnSyncReturns<string>): never {
    return this.failWithCrash(
      error?.message ?? (stderr.trim() || `oxfmt ended: ${signal ?? status}`)
    );
  }

  private oxfmt(mode: '--list-different' | '--write', paths: string[]): SpawnSyncReturns<string> {
    // Resolved from the consumer's on-demand install (via the @ladamczyk/qoq-oxfmt template).
    const require = createRequire(import.meta.url);
    const bin = join(dirname(require.resolve('oxfmt/package.json')), 'bin', 'oxfmt');

    return spawnSync(
      process.execPath,
      [
        bin,
        '-c',
        resolveCwdRelativePath(this.modulesConfig.configPaths.format),
        '--disable-nested-config',
        mode,
        ...paths.map((path) => `./${path}`),
      ],
      // shortcut: every path goes on one command line (32k characters on Windows), batch if it overflows.
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    );
  }
}
