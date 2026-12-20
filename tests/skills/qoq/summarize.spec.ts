// The contract is what reaches the digest, so the test drives the script the way
// check.mjs does: as a subprocess over a report dir, reading stdout.
//
// It exists because of one bug: knip emits unused files per-issue in the array
// shape, the summarizer read them only from the top-level `files` key, and every
// unused file was dropped silently. A digest that omits a finding is worse than
// one that never ran — the caller reads PASS and nothing says otherwise.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../skills/qoq/scripts/summarize.mjs', import.meta.url));

type TReports = Record<string, unknown>;
type TRawReports = Record<string, string>;

const digestOf = (reports: TReports): string => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  for (const [name, body] of Object.entries(reports)) {
    writeFileSync(join(dir, name), JSON.stringify(body));
  }
  return spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).stdout;
};

// The drill-down exists so nobody opens a report for the locations a capped
// group hid. A group of eight capped at six is the case it has to win.
const drillOf = (reports: TReports, ...flags: string[]): SpawnSyncReturns<string> => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  for (const [name, body] of Object.entries(reports)) {
    writeFileSync(join(dir, name), JSON.stringify(body));
  }
  return spawnSync(process.execPath, [SCRIPT, dir, ...flags], { encoding: 'utf8' });
};

const corruptRunOf = (reports: TRawReports, ...flags: string[]): SpawnSyncReturns<string> => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  for (const [name, raw] of Object.entries(reports)) {
    writeFileSync(join(dir, name), raw);
  }
  return spawnSync(process.execPath, [SCRIPT, dir, ...flags], { encoding: 'utf8' });
};

const violation = (path: string, line: number, rule: string, severity: string) => ({
  path,
  line,
  column: 1,
  directive: 'eslint-disable-next-line',
  tool: 'eslint',
  rule,
  severity,
  message: 'm',
});

const SAMPLE = {
  passed: false,
  scanned: 3,
  violations: [
    violation('src/a.ts', 3, 'missingReason', 'error'),
    violation('src/b.ts', 7, 'missingReason', 'warn'),
    violation('src/c.ts', 1, 'expired', 'error'),
  ],
};

const eslintReport = [
  {
    filePath: 'src/a.ts',
    messages: Array.from({ length: 8 }, (_, i) => ({
      ruleId: 'no-unused-vars',
      severity: 2,
      line: i + 1,
      message: `v${i} unused`,
    })),
  },
  {
    filePath: 'src/b.ts',
    messages: [{ ruleId: 'eqeqeq', severity: 1, line: 3, message: 'use ===' }],
  },
];

const flagged = {
  'outdated-report.json': {
    packages: [
      { name: 'mkdirp', flags: ['outdated'], current: '0.5.6', latest: '3.0.1', majorBump: true },
    ],
  },
};

const failingEngines = {
  'check-engine-report.json': {
    ok: false,
    workspaces: [{ path: 'packages/a', status: 'fail', reason: 'incompatible', conflicts: [] }],
  },
};

const laggingTarget = {
  'check-target-report.json': {
    checkStatus: { status: 'lagging', message: 'm' },
    suggestedTarget: 'ES2022',
  },
};

const eightFailingEngines = {
  'check-engine-report.json': {
    ok: false,
    workspaces: Array.from({ length: 8 }, (_, i) => ({
      path: `packages/w${i}`,
      status: 'fail',
      reason: 'incompatible',
      conflicts: [],
    })),
  },
};

describe('summarize', () => {
  // The shape knip actually emitted here: one issue object carrying its own `files`.
  it('reports unused files from the per-issue array shape', () => {
    const out = digestOf({
      'knip-report.json': {
        issues: [{ file: 'scripts/oracle.js', files: [{ name: 'scripts/oracle.js' }] }],
      },
    });
    expect(out).toMatch(/KNIP/);
    expect(out).toMatch(/unused files/);
    expect(out).toMatch(/scripts\/oracle\.js/);
  });

  // The other shape the summarizer claims to normalize. Both must reach the digest.
  it('reports unused files from the flat top-level shape', () => {
    const out = digestOf({ 'knip-report.json': { files: ['scripts/oracle.js'], issues: {} } });
    expect(out).toMatch(/unused files/);
    expect(out).toMatch(/scripts\/oracle\.js/);
  });

  // The guard against the failure being invisible: no findings must not look like
  // findings, or the test above would pass on a summarizer that prints everything.
  it('says nothing about knip when knip found nothing', () => {
    const out = digestOf({ 'knip-report.json': { issues: [] } });
    expect(out).not.toMatch(/unused files/);
  });

  // @ladamczyk/outdated's schema v1 lists ok packages too; they must not reach the
  // digest, and flags the old npm-outdated report never carried must.
  it('reports outdated, deprecated, stale and blocked packages, skipping ok ones', () => {
    const pkg = (name: string, flags: string[], extra: Record<string, unknown> = {}) => ({
      name,
      flags,
      current: '1.0.0',
      latest: '2.0.0',
      ...extra,
    });
    const out = digestOf({
      'outdated-report.json': {
        schemaVersion: 1,
        packages: [
          pkg('fine', ['ok']),
          pkg('big', ['outdated'], { majorBump: true }),
          pkg('small', ['outdated'], { majorBump: false, latest: '1.1.0' }),
          pkg('old', ['deprecated', 'stale'], {
            deprecated: 'use new',
            lastPublish: '2020-01-02T00:00:00Z',
          }),
          pkg('held', ['blocked'], { latestNode: '>=26' }),
        ],
      },
    });
    expect(out).toMatch(/OUTDATED {2}3 package\(s\)/);
    expect(out).toMatch(/major\s+x1\s+big 1\.0\.0->2\.0\.0/);
    expect(out).toMatch(/minor\/patch\s+x1\s+small 1\.0\.0->1\.1\.0/);
    expect(out).toMatch(/deprecated\s+x1\s+old: use new/);
    expect(out).toMatch(/stale\s+x1\s+old \(last release 2020-01-02\)/);
    expect(out).toMatch(/blocked\s+x1\s+held \(latest needs node >=26\)/);
    expect(out).not.toMatch(/fine/);
  });

  it('says nothing about outdated when every package is ok', () => {
    const out = digestOf({
      'outdated-report.json': { schemaVersion: 1, packages: [{ name: 'fine', flags: ['ok'] }] },
    });
    expect(out).not.toMatch(/OUTDATED/);
  });

  it('groups justify-disable violations by rule, most frequent first, and counts each as a finding', () => {
    const out = digestOf({ 'justify-disable-report.json': SAMPLE });
    expect(out).toMatch(
      /JUSTIFY-DISABLE {2}3 violation\(s\) \/ 2 rule\(s\) {2}\(2 error, 1 warn\)/
    );
    expect(out).toMatch(/missingReason\s+x2\s+err\+warn\s+src\/a\.ts:3, src\/b\.ts:7/);
    expect(out.indexOf('missingReason')).toBeLessThan(out.indexOf('expired'));
    expect(out).toMatch(/TOTAL: 3 finding\(s\)/);
  });

  it('says nothing about justify-disable when it found nothing', () => {
    const out = digestOf({
      'justify-disable-report.json': { passed: true, scanned: 4, violations: [] },
    });
    expect(out).not.toMatch(/JUSTIFY-DISABLE/);
    expect(out).not.toMatch(/TOTAL/);
  });

  it('flags an unparsable justify-disable report instead of dropping it', () => {
    const { stdout } = corruptRunOf({ 'justify-disable-report.json': '{not json' });
    expect(stdout).toMatch(/JUSTIFY-DISABLE {2}⚠ could not parse report: /);
  });

  it('still caps a group in the default digest, so the drill-down is what lists the rest', () => {
    const out = digestOf({ 'lint-report.json': eslintReport });
    expect(out).toMatch(/\(\+2 more\)/);
    expect(out).not.toMatch(/src\/a\.ts:8/);
  });

  it('lists every finding of a rule uncapped with --only <tool>:<rule>', () => {
    const { stdout, status } = drillOf(
      { 'lint-report.json': eslintReport },
      '--only',
      'lint:no-unused-vars'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/^lint no-unused-vars src\/a\.ts:8 error v7 unused$/m);
    expect(stdout).not.toMatch(/eqeqeq/);
    expect(stdout).toMatch(/^8 finding\(s\)$/m);
  });

  it('keeps only the findings in a file across tools with --file', () => {
    const { stdout } = drillOf(
      {
        'lint-report.json': eslintReport,
        'prettier-report.json': { issues: ['src/b.ts', 'src/c.ts'] },
      },
      '--file',
      'src/b.ts'
    );
    expect(stdout).toMatch(/^lint eqeqeq src\/b\.ts:3 warn use ===$/m);
    expect(stdout).toMatch(/^format format src\/b\.ts$/m);
    expect(stdout).not.toMatch(/src\/a\.ts|src\/c\.ts/);
  });

  it('exits 0 with a zero count when a filter matches nothing', () => {
    const { stdout, status } = drillOf({ 'lint-report.json': eslintReport }, '--only', 'knip');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^0 finding\(s\)$/m);
  });

  it('gives bump the version fields of every package that is not ok with --only outdated', () => {
    const { stdout } = drillOf(
      {
        'outdated-report.json': {
          packages: [
            { name: 'left', flags: ['ok'], current: '1.0.0', latest: '1.0.0' },
            {
              name: 'react',
              flags: ['outdated'],
              current: '18.2.0',
              wanted: '18.2.0',
              latestInMajor: '18.3.1',
              latest: '19.1.0',
              majorBump: true,
              repository: 'https://github.com/facebook/react',
            },
          ],
        },
      },
      '--only',
      'outdated'
    );
    expect(stdout).toMatch(
      /^outdated outdated react majorBump current=18\.2\.0 wanted=18\.2\.0 latestInMajor=18\.3\.1 latest=19\.1\.0 repository=https:\/\/github\.com\/facebook\/react$/m
    );
    expect(stdout).not.toMatch(/left/);
  });

  it('reads scan-report.json with its status, fix floor and install path with --only scan', () => {
    const { stdout, status } = drillOf(
      {
        'outdated-report.json': { packages: [] },
        'scan-report.json': {
          status: 'findings',
          adapter: 'osv',
          findings: [
            {
              package: 'minimist',
              version: '1.2.0',
              id: 'GHSA-xxxx',
              severity: 'critical',
              fixVersion: '1.2.6',
              dev: true,
              via: [{ manifest: 'package.json', direct: 'mkdirp', parent: 'mkdirp' }],
              url: 'https://osv.dev/GHSA-xxxx',
            },
          ],
        },
      },
      '--only',
      'scan'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/^scan status=findings$/m);
    expect(stdout).toMatch(
      /^scan critical minimist@1\.2\.0 GHSA-xxxx fix=1\.2\.6 dev via=package\.json:mkdirp>mkdirp https:\/\/osv\.dev\/GHSA-xxxx$/m
    );
  });

  it('ignores scan-report.json in the default digest', () => {
    const out = digestOf({
      'outdated-report.json': { packages: [] },
      'scan-report.json': {
        status: 'findings',
        findings: [{ package: 'x', version: '1', id: 'A', severity: 'high' }],
      },
    });
    expect(out).not.toMatch(/scan|GHSA|\bA\b/i);
  });
});

describe('summarize advisory and corrupt reports', () => {
  it('never counts an ok package as a finding, but --file shows its versions for a transitive fix', () => {
    const reports = {
      'outdated-report.json': {
        packages: [
          {
            name: 'mkdirp',
            flags: ['ok'],
            current: '0.5.6',
            latestInMajor: '0.5.6',
            latest: '3.0.1',
          },
        ],
      },
    };
    const all = drillOf(reports, '--flat');
    expect(all.status).toBe(0);
    expect(all.stdout).not.toMatch(/mkdirp/);
    const one = drillOf(reports, '--only', 'outdated', '--file', 'mkdirp');
    expect(one.status).toBe(0);
    expect(one.stdout).toMatch(
      /^outdated ok mkdirp current=0\.5\.6 latestInMajor=0\.5\.6 latest=3\.0\.1$/m
    );
  });

  it('keeps outdated advisory in the digest', () => {
    const { stdout, status } = drillOf(flagged);
    expect(status).toBe(0);
    expect(stdout).toMatch(/OUTDATED {2}1 package\(s\) need attention/);
    expect(stdout).toMatch(/advisory — never a gate finding/);
  });

  it('keeps outdated out of --flat', () => {
    const { stdout } = drillOf(flagged, '--flat');
    expect(stdout).not.toMatch(/^outdated /m);
  });

  it('drills outdated by package for bump', () => {
    const { stdout } = drillOf(flagged, '--only', 'outdated', '--file', 'mkdirp');
    expect(stdout).toMatch(/^outdated outdated mkdirp .*current=0\.5\.6 .*latest=3\.0\.1/m);
  });

  it('ignores the old npm report', () => {
    const out = digestOf({ [`${'npm'}-report.json`]: flagged['outdated-report.json'] });
    expect(out).not.toMatch(/NPM|OUTDATED/);
  });

  it('keeps check-engine advisory in the digest', () => {
    const { stdout, status } = drillOf(failingEngines);
    expect(status).toBe(0);
    expect(stdout).toMatch(/CHECK-ENGINE/);
    expect(stdout).toMatch(/packages\/a {2}incompatible/);
    expect(stdout).toMatch(/advisory — never a gate finding/);
  });

  it('keeps check-target advisory in the digest', () => {
    const { stdout, status } = drillOf(laggingTarget);
    expect(status).toBe(0);
    expect(stdout).toMatch(/CHECK-TARGET/);
    expect(stdout).toMatch(/lagging {2}m/);
    expect(stdout).toMatch(/suggested ES2022/);
    expect(stdout).toMatch(/advisory — never a gate finding/);
  });

  it('prints nothing for a passing check-engine report', () => {
    const { stdout } = drillOf({
      'check-engine-report.json': { ok: true, workspaces: [{ path: '.', status: 'pass' }] },
    });
    expect(stdout).toMatch(/No findings/);
    expect(stdout).not.toMatch(/CHECK-ENGINE/);
  });

  it('keeps periodic tools out of --flat', () => {
    const { stdout, status } = drillOf({ ...failingEngines, ...laggingTarget }, '--flat');
    expect(status).toBe(0);
    expect(stdout).not.toMatch(/^check-(engine|target) /m);
  });

  it.each(['ok', 'no-tsconfig', 'no-browserslist'])(
    'prints nothing for a check-target report with status %s',
    (status) => {
      const { stdout } = drillOf({
        'check-target-report.json': { checkStatus: { status, message: 'm' } },
      });
      expect(stdout).not.toMatch(/CHECK-TARGET/);
    }
  );

  it('drills every failing check-engine workspace', () => {
    const { stdout, status } = drillOf(eightFailingEngines, '--only', 'check-engine');
    expect(status).toBe(0);
    const lines = stdout.trim().split('\n');
    expect(lines.slice(0, 8)).toStrictEqual(
      Array.from({ length: 8 }, (_, i) => `check-engine fail packages/w${i} incompatible`)
    );
  });

  it('keeps drill rows advisory', () => {
    const digest = drillOf(eightFailingEngines);
    expect(digest.status).toBe(0);
    expect(digest.stdout).toMatch(/\(\+2 more workspaces\)/);
    expect(digest.stdout).toMatch(/^TOTAL: 0 finding\(s\)$/m);
    expect(drillOf(eightFailingEngines, '--flat').stdout).not.toMatch(/^check-engine /m);
  });

  // CLI 8 writes format-report.json; CLI 7 wrote prettier-report.json. Both name the
  // same tool to the digest, so a caller never sees which CLI ran.
  it('lists format-report.json issues under format', () => {
    const { stdout, status } = drillOf(
      { 'format-report.json': { issues: ['src/a.ts'] } },
      '--only',
      'format'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/^format format src\/a\.ts$/m);
    expect(digestOf({ 'format-report.json': { issues: ['src/a.ts'] } })).toMatch(
      /^FORMAT {2}1 file\(s\) need formatting.*\n {2}src\/a\.ts$/m
    );
  });

  it('lists prettier-report.json issues under format too', () => {
    const { stdout, status } = drillOf(
      { 'prettier-report.json': { issues: ['src/b.ts'] } },
      '--only',
      'format'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/^format format src\/b\.ts$/m);
    expect(digestOf({ 'prettier-report.json': { issues: ['src/b.ts'] } })).toMatch(
      /^FORMAT {2}1 file\(s\) need formatting.*\n {2}src\/b\.ts$/m
    );
  });

  it('names a corrupt Stylelint report as unparsable', () => {
    const { stdout } = corruptRunOf({ 'stylelint-report.json': '{not json' });
    expect(stdout).toMatch(/^STYLELINT {2}⚠ could not parse report: /m);
    expect(stdout).not.toMatch(/all tools clean/);
  });

  // Exit 2 is "no verdict"; 1 would read as findings and 0 as clean.
  it.each([
    'format',
    'prettier',
    'lint',
    'knip',
    'jscpd',
    'outdated',
    'check-engine',
    'check-target',
    'stylelint',
    'structurelint',
    'skillslint',
    'justify-disable',
  ])('exits 2 for a corrupt %s report', (name) => {
    expect(corruptRunOf({ [`${name}-report.json`]: '{not json' }).status).toBe(2);
  });

  it('exits 2 for a corrupt report even beside findings', () => {
    const { status, stdout } = corruptRunOf({
      'format-report.json': JSON.stringify({ issues: ['src/a.ts'] }),
      'stylelint-report.json': '{not json',
    });
    expect(status).toBe(2);
    expect(stdout).toMatch(/^FORMAT {2}1 file\(s\)/m);
  });

  it('treats an empty report file as corrupt, not clean', () => {
    const { status, stdout } = corruptRunOf({ 'lint-report.json': '' });
    expect(status).toBe(2);
    expect(stdout).toMatch(/^LINT {2}⚠ could not parse report: /m);
  });

  it('does not fall back to legacy reports when the new report exists and is corrupt', () => {
    const { status, stdout } = corruptRunOf({
      'format-report.json': '{not json',
      'prettier-report.json': JSON.stringify({ issues: ['src/legacy.ts'] }),
      'lint-report.json': '{not json',
      'eslint-report.json': JSON.stringify([
        { filePath: 'src/legacy.ts', messages: [{ ruleId: 'no-var', severity: 2, line: 1 }] },
      ]),
    });
    expect(status).toBe(2);
    expect(stdout).toMatch(/^FORMAT {2}⚠ could not parse report: /m);
    expect(stdout).toMatch(/^LINT {2}⚠ could not parse report: /m);
    expect(stdout).not.toContain('src/legacy.ts');
  });

  it.each([[['--flat']], [['--only', 'stylelint']]])(
    'exits 2 and names a corrupt report during drill-down (%j)',
    (flags) => {
      const { status, stderr } = corruptRunOf({ 'stylelint-report.json': '{not json' }, ...flags);
      expect(status).toBe(2);
      expect(stderr).toMatch(/could not parse stylelint-report\.json/);
    }
  );
});
