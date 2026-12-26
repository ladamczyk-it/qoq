import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { EExitCode, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';
import { resolveCliPackagePath } from '../../helpers/paths.ts';
import { suggestSkill } from '../../helpers/skillHint.ts';
import { EConfigType } from '../../helpers/types.ts';
import { AbstractApiWithProgressExecutor } from '../abstract/AbstractApiWithProgressExecutor.ts';
import { IExecutorOptions } from '../types.ts';

import { buildOxlintConfigSource } from './oxlintConfig.ts';
import { lintTargets } from './targets.ts';

import type { TLintReport } from './EslintExecutor.ts';

interface IOxlintDiagnosticLabel {
  span?: { line?: number; column?: number };
}

interface IOxlintDiagnostic {
  message?: string;
  help?: string;
  code?: string;
  severity?: string;
  filename?: string;
  labels?: IOxlintDiagnosticLabel[];
}

interface IOxlintJsonOutput {
  diagnostics?: IOxlintDiagnostic[];
  number_of_files?: number;
  number_of_rules?: number;
}

interface IOxlintContext {
  targets: string[];
  configFile: string;
  isStaged: boolean;
}

// Normalizes oxlint's `plugin(rule)` diagnostic code to ESLint's `plugin/rule`
// (and `eslint(rule)` to bare `rule`) so summarize.mjs sees one consistent shape.
export const normalizeOxlintRuleId = (code: string | undefined): string | null => {
  if (!code) {
    return null;
  }

  const match = /^([^(]+)\(([^)]+)\)$/.exec(code);

  if (!match) {
    return code;
  }

  const [, scope, rule] = match;

  return scope === 'eslint' ? (rule ?? null) : `${scope}/${rule}`;
};

export const buildLintReportFromOxlint = (diagnostics: IOxlintDiagnostic[]): TLintReport => {
  const byFile = new Map<string, TLintReport[number]>();

  for (const diagnostic of diagnostics) {
    const filePath = diagnostic.filename ?? '<unknown>';
    const entry = byFile.get(filePath) ?? { filePath, messages: [] };
    const span = diagnostic.labels?.[0]?.span;

    entry.messages.push({
      ruleId: normalizeOxlintRuleId(diagnostic.code),
      severity: diagnostic.severity === 'error' ? 2 : 1,
      message: diagnostic.help
        ? `${diagnostic.message ?? ''} (${diagnostic.help})`
        : (diagnostic.message ?? ''),
      line: span?.line ?? 0,
      column: span?.column ?? 0,
      fix: false,
    });

    byFile.set(filePath, entry);
  }

  return [...byFile.values()];
};

const formatStylishOutput = (report: TLintReport): string =>
  report
    .map(({ filePath, messages }) => {
      const lines = messages.map((m) => {
        const level = m.severity === 2 ? 'error' : 'warning';
        const suffix = m.ruleId ? `  ${m.ruleId}` : '';

        return `  ${m.line}:${m.column}  ${level}  ${m.message}${suffix}`;
      });

      return `${filePath}\n${lines.join('\n')}`;
    })
    .join('\n\n');

const resolveOxlintBin = (): string => {
  let req: NodeJS.Require;
  let pkgJsonPath: string;

  try {
    req = createRequire(join(process.cwd(), 'package.json'));
    pkgJsonPath = req.resolve('oxlint/package.json');
  } catch {
    req = createRequire(import.meta.url);
    pkgJsonPath = req.resolve('oxlint/package.json');
  }

  const pkg = req(pkgJsonPath) as { bin: { oxlint: string } };

  return join(dirname(pkgJsonPath), pkg.bin.oxlint);
};

export class OxlintExecutor extends AbstractApiWithProgressExecutor<IOxlintContext> {
  protected getCommandName(): string {
    return 'lint';
  }

  protected getCachePath(): string | undefined {
    return undefined;
  }

  protected prepare(
    _args: string[],
    _options: IExecutorOptions,
    files: string[] = []
  ): Promise<IOxlintContext> {
    try {
      const {
        configType,
        configPaths: { lint: configPath },
      } = this.modulesConfig;
      const targets = lintTargets(files);
      const generatedPath = resolveCliPackagePath(
        `/bin/oxlint.config.${configType === EConfigType.ESM ? 'm' : 'c'}js`
      );

      writeFileSync(generatedPath, buildOxlintConfigSource(this.modulesConfig));

      return Promise.resolve({
        configFile: resolveCwdRelativePath(configPath),
        targets,
        isStaged: files.length > 0,
      });
    } catch (e) {
      return this.handlePrepareError(e);
    }
  }

  protected async execute(
    _args: string[],
    options: IExecutorOptions,
    { targets, configFile, isStaged }: IOxlintContext
  ): Promise<EExitCode> {
    let oxlintBin: string;

    try {
      oxlintBin = resolveOxlintBin();
    } catch (e) {
      return this.failWithCrash(
        `Could not resolve oxlint binary: ${e instanceof Error ? e.message : String(e)}`
      );
    }

    const cliArgs = [
      oxlintBin,
      '-c',
      configFile,
      '--format',
      'json',
      ...(options.fix && !options.json ? ['--fix'] : []),
      ...targets,
    ];

    const { stdout, stderr, exitCode } = await this.runOxlintProcess(cliArgs);

    // Printed ahead of the JSON when every file passed is ignored or of another language.
    if (isStaged && stdout.startsWith('No files found to lint')) {
      throw new TerminateExecutorGracefully('no matching files');
    }

    const parsed = this.parseOutput(stdout, stderr, exitCode);
    const diagnostics = parsed.diagnostics ?? [];
    const report = buildLintReportFromOxlint(diagnostics);

    const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
    const warningCount = diagnostics.length - errorCount;

    this.reportMetric(`${errorCount} errors, ${warningCount} warnings`);

    if (errorCount > 0 || warningCount > 0) {
      suggestSkill('fix');
    }

    if (options.json) {
      this.writeReport(report, options.output);
    }

    if (report.length > 0) {
      process.stdout.write(`${formatStylishOutput(report)}\n`);
    } else if (errorCount === 0 && warningCount === 0) {
      process.stdout.write('Oxlint found no errors or warnings.\n');
    }

    if (stderr.trim().length > 0) {
      process.stderr.write(stderr);
    }

    return errorCount > 0 || warningCount > 0 ? EExitCode.ERROR : EExitCode.OK;
  }

  private parseOutput(stdout: string, stderr: string, exitCode: number): IOxlintJsonOutput {
    try {
      return JSON.parse(stdout) as IOxlintJsonOutput;
    } catch {
      const detail = (stderr || stdout).trim() || `oxlint exited with code ${exitCode}`;

      return this.failWithCrash(`Oxlint failed to run: ${detail}`);
    }
  }

  private runOxlintProcess(
    cliArgs: string[]
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, cliArgs, {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', reject);
      child.on('close', (code) => {
        resolve({ stdout, stderr, exitCode: code ?? 1 });
      });
    });
  }
}
