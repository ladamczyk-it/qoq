// Drives check.mjs as the fix thread does: a subprocess at the project root. The
// project is a temp dir whose `qoq` bin is a fake that logs its argv and writes
// whatever reports `fake.json` asks for, so every branch runs in milliseconds.

import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

interface IProjectOptions {
  qoqCheck?: string | null;
  fake?: Record<string, unknown>;
  scripts?: Record<string, string>;
  cliVersion?: string | null;
}

type TEslintFinding = [filePath: string, ruleId: string, line: number];

const SCRIPT = fileURLToPath(new URL('../../../skills/qoq/scripts/check.mjs', import.meta.url));
const REPORTS = 'reports';

const FAKE_QOQ = `#!/usr/bin/env node
const fs = require('node:fs');
const cfg = JSON.parse(fs.readFileSync('fake.json', 'utf8'));
fs.appendFileSync('calls.log', process.argv.slice(2).join(' ') + '\\n');
fs.mkdirSync('${REPORTS}', { recursive: true });
for (const [name, body] of Object.entries(cfg.write ?? {})) {
  fs.writeFileSync('${REPORTS}/' + name, JSON.stringify(body));
}
for (const [name, body] of Object.entries(cfg.raw ?? {})) {
  fs.writeFileSync('${REPORTS}/' + name, body);
}
if (cfg.stderr) process.stderr.write(cfg.stderr + '\\n');
process.exit(cfg.exit ?? 0);
`;

const CLEAN = { 'prettier-report.json': [] };
const ESLINT_FINDING = {
  'lint-report.json': [
    { filePath: 'src/a.ts', messages: [{ ruleId: 'no-var', severity: 2, line: 1 }] },
  ],
};

const project = ({
  qoqCheck = 'qoq --check',
  fake = { write: CLEAN },
  scripts = {},
  cliVersion = '7.0.0',
}: IProjectOptions = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), 'check-'));
  const pkgScripts: Record<string, string> = { ...scripts };
  if (qoqCheck) {
    pkgScripts['qoq:check'] = qoqCheck;
  }
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: pkgScripts }));
  writeFileSync(join(dir, 'fake.json'), JSON.stringify(fake));
  mkdirSync(join(dir, 'node_modules', '.bin'), { recursive: true });
  writeFileSync(join(dir, 'node_modules', '.bin', 'qoq'), FAKE_QOQ);
  chmodSync(join(dir, 'node_modules', '.bin', 'qoq'), 0o755);
  if (cliVersion) {
    const cli = join(dir, 'node_modules', '@ladamczyk', 'qoq-cli');
    mkdirSync(cli, { recursive: true });
    writeFileSync(join(cli, 'package.json'), JSON.stringify({ version: cliVersion }));
  }
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'a.ts'), 'export const a = 1;\n');
  // Source older than any report written from here on.
  utimesSync(join(dir, 'src', 'a.ts'), new Date(2000, 0, 1), new Date(2000, 0, 1));
  return dir;
};

const check = (dir: string, ...extra: string[]) =>
  spawnSync(process.execPath, [SCRIPT, REPORTS, ...extra, 'src'], { cwd: dir, encoding: 'utf8' });

const calls = (dir: string): string[] =>
  existsSync(join(dir, 'calls.log'))
    ? readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n')
    : [];

// bump's "no worse than the baseline": the script does the comparison, so the
// model never diffs two digests in its head.
const eslintAt = (...findings: TEslintFinding[]) => ({
  'lint-report.json': findings.map(([filePath, ruleId, line]) => ({
    filePath,
    messages: [{ ruleId, severity: 2, line, message: ruleId }],
  })),
});
const rerunWith = (dir: string, fake: Record<string, unknown>): void => {
  writeFileSync(join(dir, 'fake.json'), JSON.stringify(fake));
  utimesSync(join(dir, 'src', 'a.ts'), new Date(), new Date());
};

describe('check over a ticket', () => {
  it('ticket reports are reused only for files they were written over', () => {
    const dir = project();
    writeFileSync(join(dir, 'src', 'b.ts'), 'export const b = 1;\n');
    utimesSync(join(dir, 'src', 'b.ts'), new Date(2000, 0, 1), new Date(2000, 0, 1));
    const ticket = (...files: string[]) =>
      spawnSync(process.execPath, [SCRIPT, REPORTS, '--skip-knip', ...files], {
        cwd: dir,
        encoding: 'utf8',
      });
    ticket('src/a.ts');
    ticket('src/b.ts');
    expect(calls(dir), "another ticket's files").toHaveLength(2);
    ticket('src/a.ts', 'src/b.ts');
    expect(calls(dir), 'a wider scope').toHaveLength(3);
    expect(ticket('./src/b.ts').stdout, 'a narrower one').toMatch(/reports reused/);
    expect(calls(dir)).toHaveLength(3);
  });

  it('a ticket marker that names no files is stale', () => {
    const dir = project();
    check(dir, '--skip-knip');
    writeFileSync(
      join(dir, REPORTS, '.qoq-check.json'),
      JSON.stringify({ mode: 'ticket', script: 'qoq --check' })
    );
    check(dir, '--skip-knip');
    expect(calls(dir)).toHaveLength(2);
  });

  it('a ticket that only deleted files passes, saying so, without a run', () => {
    const dir = project();
    const { status, stdout } = spawnSync(
      process.execPath,
      [SCRIPT, REPORTS, '--skip-knip', 'src/gone.ts'],
      { cwd: dir, encoding: 'utf8' }
    );
    expect(status).toBe(0);
    expect(stdout).toMatch(/none of the files exist.*src\/gone\.ts/);
    expect(calls(dir)).toStrictEqual([]);
  });

  it('a ticket run where every tool skipped passes, saying so; a full one is no verdict', () => {
    const dir = project({ fake: {} });
    const { status, stdout } = check(dir, '--skip-knip');
    expect(status).toBe(0);
    expect(stdout).toMatch(/every tool skipped/);
    expect(check(project({ fake: {} })).status).toBe(2);
    expect(check(project({ fake: { exit: 1 } }), '--skip-knip').status).toBe(2);
  });
});

describe('check', () => {
  it('no qoq:check script is no verdict, and says what to add', () => {
    const dir = project({ qoqCheck: null, scripts: { lint: 'qoq --check' } });
    const { status, stderr } = check(dir);
    expect(status).toBe(2);
    expect(stderr).toMatch(/"qoq:check": "qoq --check"/);
    expect(calls(dir), 'another script that runs qoq is never used').toStrictEqual([]);
  });

  it('stale reports run the project script with --json appended', () => {
    const dir = project({ qoqCheck: 'qoq --check --skip-outdated' });
    const { status, stdout } = check(dir);
    expect(status).toBe(0);
    expect(calls(dir)).toStrictEqual(['--check --skip-outdated --json --output reports']);
    expect(stdout).toMatch(/gate: qoq:check → qoq --check --skip-outdated\n/);
    expect(stdout).toMatch(/No findings/);
  });

  it('findings exit 3 with the digest, never the 1 a node startup failure gives', () => {
    const dir = project({ fake: { exit: 1, write: ESLINT_FINDING } });
    const { status, stdout } = check(dir);
    expect(status).toBe(3);
    expect(stdout).toMatch(/LINT/);
  });

  it('fresh reports written by the same mode and script are reused', () => {
    const dir = project();
    check(dir);
    const { status, stdout } = check(dir);
    expect(status).toBe(0);
    expect(calls(dir)).toHaveLength(1);
    expect(stdout).toMatch(/reports reused/);
  });

  it('a changed script body or mode re-runs', () => {
    const dir = project();
    check(dir);
    check(dir, '--skip-knip');
    expect(calls(dir), 'ticket after full').toHaveLength(2);
    expect(calls(dir)[1]).toBe('staged --json --skip-knip --output reports src');

    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    pkg.scripts['qoq:check'] = 'qoq --check --skip-outdated';
    writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
    check(dir, '--skip-knip');
    expect(calls(dir), 'new script body').toHaveLength(3);
  });

  it('a report from an earlier run is gone after a run that skipped its tool', () => {
    const dir = project({ fake: { exit: 1, write: ESLINT_FINDING } });
    check(dir);
    writeFileSync(join(dir, 'fake.json'), JSON.stringify({ write: CLEAN }));
    writeFileSync(join(dir, 'src', 'a.ts'), 'export const a = 2;\n');
    const { status, stdout } = check(dir);
    expect(status).toBe(0);
    expect(stdout).not.toMatch(/LINT/);
  });

  it('ticket header names only knip', () => {
    const { stdout } = check(project(), '--skip-knip');
    expect(stdout).toMatch(/\(ticket: knip skipped\)/);
  });

  it('ticket form forces only --json and --skip-knip', () => {
    const dir = project();
    check(dir, '--skip-knip');
    expect(calls(dir)).toStrictEqual(['staged --json --skip-knip --output reports src']);
  });

  it('forwards --skip-outdated', () => {
    const dir = project({ qoqCheck: 'qoq --check --skip-outdated' });
    check(dir, '--skip-knip');
    expect(calls(dir)).toStrictEqual([
      'staged --json --skip-knip --skip-outdated --output reports src',
    ]);
  });

  it('relays the CLI stderr when it exits 2', () => {
    const msg = 'Missing package: npm i -D @ladamczyk/check-target';
    const dir = project({ fake: { exit: 2, stderr: msg } });
    const { status, stdout } = check(dir, '--skip-knip');
    expect(status).toBe(2);
    expect(stdout).toMatch(/stderr: Missing package: npm i -D @ladamczyk\/check-target/);
  });

  it('the ticket form runs staged over its files with the script flags forwarded', () => {
    const dir = project({ qoqCheck: 'qoq --check --skip-jscpd --concurrency auto' });
    const { status } = check(dir, '--skip-knip');
    expect(status).toBe(0);
    expect(calls(dir)).toStrictEqual([
      'staged --json --skip-knip --skip-jscpd --concurrency=auto --output reports src',
    ]);
  });

  it('a qoq:check flag staged has no equivalent is no verdict in the ticket form', () => {
    const dir = project({ qoqCheck: 'qoq --check --fix' });
    const { status, stderr } = check(dir, '--skip-knip');
    expect(status).toBe(2);
    expect(stderr).toMatch(/--fix has no `qoq staged` equivalent/);
    expect(calls(dir)).toStrictEqual([]);
  });

  it('a CLI older than staged --json is no verdict in the ticket form, with the upgrade', () => {
    const dir = project({ cliVersion: '6.4.0' });
    const { status, stderr } = check(dir, '--skip-knip');
    expect(status).toBe(2);
    expect(stderr).toMatch(/>= 6\.4\.1 .*installed: 6\.4\.0/);
    expect(calls(dir)).toStrictEqual([]);
    expect(check(project({ cliVersion: '6.10.0' }), '--skip-knip').status, '6.10 > 6.4').toBe(0);
  });

  it('the ticket form without files is no verdict, never a repo-wide staged run', () => {
    const dir = project();
    const bare = spawnSync(process.execPath, [SCRIPT, REPORTS, '--skip-knip'], {
      cwd: dir,
      encoding: 'utf8',
    });
    expect(bare.status).toBe(2);
    expect(bare.stderr).toMatch(/needs the ticket's files/);
    expect(calls(dir)).toStrictEqual([]);
  });

  it('a CLI crash is no verdict, with the partial digest under a crash header', () => {
    const dir = project({ fake: { exit: 2, write: ESLINT_FINDING } });
    const { status, stdout } = check(dir);
    expect(status).toBe(2);
    expect(stdout).toMatch(/qoq CLI crashed \(exit 2\)/);
    expect(stdout).toMatch(/LINT/);
    // Nothing written by a crashed run may be reused.
    writeFileSync(join(dir, 'fake.json'), JSON.stringify({ write: CLEAN }));
    check(dir);
    expect(calls(dir)).toHaveLength(2);
  });

  it('a symlinked CLI is built before the gate runs', () => {
    const dir = project({
      cliVersion: null,
      scripts: { build: "node -e \"require('fs').writeFileSync('built','')\"" },
    });
    mkdirSync(join(dir, 'node_modules', '@ladamczyk'), { recursive: true });
    symlinkSync(join(dir, 'src'), join(dir, 'node_modules', '@ladamczyk', 'qoq-cli'));
    expect(check(dir).status).toBe(0);
    expect(existsSync(join(dir, 'built'))).toBe(true);
  });

  it('a failed build is no verdict', () => {
    const dir = project({ cliVersion: null, scripts: { build: 'exit 1' } });
    mkdirSync(join(dir, 'node_modules', '@ladamczyk'), { recursive: true });
    symlinkSync(join(dir, 'src'), join(dir, 'node_modules', '@ladamczyk', 'qoq-cli'));
    const { status, stderr } = check(dir);
    expect(status).toBe(2);
    expect(stderr).toMatch(/npm run build/);
    expect(calls(dir)).toStrictEqual([]);
  });

  it('no scope means the whole project, not a usage error', () => {
    const dir = project();
    const bare = spawnSync(process.execPath, [SCRIPT, REPORTS], { cwd: dir, encoding: 'utf8' });
    expect(bare.status).toBe(0);
    expect(calls(dir)).toStrictEqual(['--check --json --output reports']);
  });

  it('--baseline-init records the findings, and --baseline then shows only new ones', () => {
    const dir = project({ fake: { exit: 1, write: eslintAt(['src/a.ts', 'no-var', 1]) } });
    expect(check(dir, '--baseline-init', 'base.tsv').status).toBe(3);
    expect(readFileSync(join(dir, 'base.tsv'), 'utf8')).toBe('lint\tno-var\tsrc/a.ts\n');

    rerunWith(dir, {
      exit: 1,
      write: eslintAt(['src/a.ts', 'no-var', 7], ['src/a.ts', 'eqeqeq', 2]),
    });
    const { status, stdout } = check(dir, '--baseline', 'base.tsv');
    expect(status).toBe(3);
    expect(stdout).toMatch(/^baseline: 1 finding\(s\) hidden/m);
    expect(stdout).toMatch(/^lint eqeqeq src\/a\.ts:2 error eqeqeq$/m);
    expect(stdout, 'a baseline finding that moved lines is still the baseline').not.toMatch(
      /no-var/
    );
  });

  it('--baseline with nothing new passes', () => {
    const dir = project({ fake: { exit: 1, write: eslintAt(['src/a.ts', 'no-var', 1]) } });
    check(dir, '--baseline-init', 'base.tsv');
    rerunWith(dir, { exit: 1, write: eslintAt(['src/a.ts', 'no-var', 1]) });
    const { status, stdout } = check(dir, '--baseline', 'base.tsv');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^0 new finding\(s\)$/m);
  });

  it('a baseline that disappeared is no verdict, never a fresh baseline', () => {
    const dir = project();
    const { status, stderr } = check(dir, '--baseline', 'gone.tsv');
    expect(status).toBe(2);
    expect(stderr).toMatch(/no baseline at gone\.tsv/);
    expect(existsSync(join(dir, 'gone.tsv'))).toBe(false);
    expect(calls(dir), 'nothing runs without a baseline to compare with').toStrictEqual([]);
  });

  // The gate's verdict comes from the digest, so a format report the digest skips
  // would pass a file the formatter still wants changed.
  it('a non-empty format-report.json alone is a FAIL', () => {
    const dir = project({
      fake: { exit: 1, write: { 'format-report.json': { issues: ['src/a.ts'] } } },
    });
    const { status, stdout } = check(dir);
    expect(status).toBe(3);
    expect(stdout).toMatch(/src\/a\.ts/);
  });

  it('an unparsable report is no verdict and is regenerated on the next run', () => {
    const dir = project({ fake: { raw: { 'stylelint-report.json': '{not json' } } });
    expect(check(dir).status).toBe(2);
    expect(check(dir).status).toBe(2);
    expect(calls(dir)).toHaveLength(2);
  });
});
