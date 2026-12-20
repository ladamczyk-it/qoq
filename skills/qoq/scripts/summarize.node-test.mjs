// node --test skills/qoq/scripts/summarize.node-test.mjs
//
// The contract is what reaches the digest, so the test drives the script the way
// check.mjs does: as a subprocess over a report dir, reading stdout.
//
// It exists because of one bug: knip emits unused files per-issue in the array
// shape, the summarizer read them only from the top-level `files` key, and every
// unused file was dropped silently. A digest that omits a finding is worse than
// one that never ran — the caller reads PASS and nothing says otherwise.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const SCRIPT = new URL('summarize.mjs', import.meta.url).pathname;

const digestOf = (reports) => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  for (const [name, body] of Object.entries(reports)) {
    writeFileSync(join(dir, name), JSON.stringify(body));
  }
  return spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).stdout;
};

// The shape knip actually emitted here: one issue object carrying its own `files`.
test('reports unused files from the per-issue array shape', () => {
  const out = digestOf({
    'knip-report.json': {
      issues: [{ file: 'scripts/oracle.js', files: [{ name: 'scripts/oracle.js' }] }],
    },
  });
  assert.match(out, /KNIP/);
  assert.match(out, /unused files/);
  assert.match(out, /scripts\/oracle\.js/);
});

// The other shape the summarizer claims to normalize. Both must reach the digest.
test('reports unused files from the flat top-level shape', () => {
  const out = digestOf({ 'knip-report.json': { files: ['scripts/oracle.js'], issues: {} } });
  assert.match(out, /unused files/);
  assert.match(out, /scripts\/oracle\.js/);
});

// The guard against the failure being invisible: no findings must not look like
// findings, or the test above would pass on a summarizer that prints everything.
test('says nothing about knip when knip found nothing', () => {
  const out = digestOf({ 'knip-report.json': { issues: [] } });
  assert.doesNotMatch(out, /unused files/);
});

// @ladamczyk/outdated's schema v1 lists ok packages too; they must not reach the
// digest, and flags the old npm-outdated report never carried must.
test('reports outdated, deprecated, stale and blocked packages, skipping ok ones', () => {
  const pkg = (name, flags, extra = {}) => ({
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
  assert.match(out, /OUTDATED {2}3 package\(s\)/);
  assert.match(out, /major\s+x1\s+big 1\.0\.0->2\.0\.0/);
  assert.match(out, /minor\/patch\s+x1\s+small 1\.0\.0->1\.1\.0/);
  assert.match(out, /deprecated\s+x1\s+old: use new/);
  assert.match(out, /stale\s+x1\s+old \(last release 2020-01-02\)/);
  assert.match(out, /blocked\s+x1\s+held \(latest needs node >=26\)/);
  assert.doesNotMatch(out, /fine/);
});

test('says nothing about outdated when every package is ok', () => {
  const out = digestOf({
    'outdated-report.json': { schemaVersion: 1, packages: [{ name: 'fine', flags: ['ok'] }] },
  });
  assert.doesNotMatch(out, /OUTDATED/);
});

const violation = (path, line, rule, severity) => ({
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

test('groups justify-disable violations by rule, most frequent first, and counts each as a finding', () => {
  const out = digestOf({ 'justify-disable-report.json': SAMPLE });
  assert.match(out, /JUSTIFY-DISABLE {2}3 violation\(s\) \/ 2 rule\(s\) {2}\(2 error, 1 warn\)/);
  assert.match(out, /missingReason\s+x2\s+err\+warn\s+src\/a\.ts:3, src\/b\.ts:7/);
  assert.ok(out.indexOf('missingReason') < out.indexOf('expired'));
  assert.match(out, /TOTAL: 3 finding\(s\)/);
});

test('says nothing about justify-disable when it found nothing', () => {
  const out = digestOf({
    'justify-disable-report.json': { passed: true, scanned: 4, violations: [] },
  });
  assert.doesNotMatch(out, /JUSTIFY-DISABLE/);
  assert.doesNotMatch(out, /TOTAL/);
});

test('flags an unparsable justify-disable report instead of dropping it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  writeFileSync(join(dir, 'justify-disable-report.json'), '{not json');
  const out = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).stdout;
  assert.match(out, /JUSTIFY-DISABLE {2}⚠ could not parse report: /);
});

// The drill-down exists so nobody opens a report for the locations a capped
// group hid. A group of eight capped at six is the case it has to win.
const drillOf = (reports, ...flags) => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  for (const [name, body] of Object.entries(reports)) {
    writeFileSync(join(dir, name), JSON.stringify(body));
  }
  return spawnSync(process.execPath, [SCRIPT, dir, ...flags], { encoding: 'utf8' });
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

test('the default digest still caps a group, so the drill-down is what lists the rest', () => {
  const out = digestOf({ 'eslint-report.json': eslintReport });
  assert.match(out, /\(\+2 more\)/);
  assert.doesNotMatch(out, /src\/a\.ts:8/);
});

test('--only <tool>:<rule> lists every finding of that rule, one per line, uncapped', () => {
  const { stdout, status } = drillOf(
    { 'eslint-report.json': eslintReport },
    '--only',
    'eslint:no-unused-vars'
  );
  assert.equal(status, 1);
  assert.match(stdout, /^eslint no-unused-vars src\/a\.ts:8 error v7 unused$/m);
  assert.doesNotMatch(stdout, /eqeqeq/);
  assert.match(stdout, /^8 finding\(s\)$/m);
});

test('--file keeps only the findings in that file, across tools', () => {
  const { stdout } = drillOf(
    {
      'eslint-report.json': eslintReport,
      'prettier-report.json': { issues: ['src/b.ts', 'src/c.ts'] },
    },
    '--file',
    'src/b.ts'
  );
  assert.match(stdout, /^eslint eqeqeq src\/b\.ts:3 warn use ===$/m);
  assert.match(stdout, /^format format src\/b\.ts$/m);
  assert.doesNotMatch(stdout, /src\/a\.ts|src\/c\.ts/);
});

test('a filter that matches nothing exits 0 with a zero count', () => {
  const { stdout, status } = drillOf({ 'eslint-report.json': eslintReport }, '--only', 'knip');
  assert.equal(status, 0);
  assert.match(stdout, /^0 finding\(s\)$/m);
});

test('--only outdated gives bump the version fields of every package that is not ok', () => {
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
  assert.match(
    stdout,
    /^outdated outdated react majorBump current=18\.2\.0 wanted=18\.2\.0 latestInMajor=18\.3\.1 latest=19\.1\.0 repository=https:\/\/github\.com\/facebook\/react$/m
  );
  assert.doesNotMatch(stdout, /left/);
});

test('--only scan reads scan-report.json, with its status, fix floor and install path', () => {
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
  assert.equal(status, 1);
  assert.match(stdout, /^scan status=findings$/m);
  assert.match(
    stdout,
    /^scan critical minimist@1\.2\.0 GHSA-xxxx fix=1\.2\.6 dev via=package\.json:mkdirp>mkdirp https:\/\/osv\.dev\/GHSA-xxxx$/m
  );
});

test('the default digest ignores scan-report.json', () => {
  const out = digestOf({
    'outdated-report.json': { packages: [] },
    'scan-report.json': {
      status: 'findings',
      findings: [{ package: 'x', version: '1', id: 'A', severity: 'high' }],
    },
  });
  assert.doesNotMatch(out, /scan|GHSA|\bA\b/i);
});

test('an ok package is never a finding, but --file shows its versions for a transitive fix', () => {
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
  assert.equal(all.status, 0);
  assert.doesNotMatch(all.stdout, /mkdirp/);
  const one = drillOf(reports, '--only', 'outdated', '--file', 'mkdirp');
  assert.equal(one.status, 0);
  assert.match(
    one.stdout,
    /^outdated ok mkdirp current=0\.5\.6 latestInMajor=0\.5\.6 latest=3\.0\.1$/m
  );
});

const flagged = {
  'outdated-report.json': {
    packages: [
      { name: 'mkdirp', flags: ['outdated'], current: '0.5.6', latest: '3.0.1', majorBump: true },
    ],
  },
};

test('outdated is advisory in the digest', () => {
  const { stdout, status } = drillOf(flagged);
  assert.equal(status, 0);
  assert.match(stdout, /OUTDATED {2}1 package\(s\) need attention/);
  assert.match(stdout, /advisory — never a gate finding/);
});

test('outdated stays out of --flat', () => {
  const { stdout } = drillOf(flagged, '--flat');
  assert.doesNotMatch(stdout, /^outdated /m);
});

test('bump drills outdated by package', () => {
  const { stdout } = drillOf(flagged, '--only', 'outdated', '--file', 'mkdirp');
  assert.match(stdout, /^outdated outdated mkdirp .*current=0\.5\.6 .*latest=3\.0\.1/m);
});

test('ignores the old npm report', () => {
  const out = digestOf({ [`${'npm'}-report.json`]: flagged['outdated-report.json'] });
  assert.doesNotMatch(out, /NPM|OUTDATED/);
});

const failingEngines = {
  'check-engine-report.json': {
    ok: false,
    workspaces: [{ path: 'packages/a', status: 'fail', reason: 'incompatible', conflicts: [] }],
  },
};

test('check-engine is advisory in the digest', () => {
  const { stdout, status } = drillOf(failingEngines);
  assert.equal(status, 0);
  assert.match(stdout, /CHECK-ENGINE/);
  assert.match(stdout, /packages\/a {2}incompatible/);
  assert.match(stdout, /advisory — never a gate finding/);
});

const laggingTarget = {
  'check-target-report.json': {
    checkStatus: { status: 'lagging', message: 'm' },
    suggestedTarget: 'ES2022',
  },
};

test('check-target is advisory in the digest', () => {
  const { stdout, status } = drillOf(laggingTarget);
  assert.equal(status, 0);
  assert.match(stdout, /CHECK-TARGET/);
  assert.match(stdout, /lagging {2}m/);
  assert.match(stdout, /suggested ES2022/);
  assert.match(stdout, /advisory — never a gate finding/);
});

test('a passing check-engine report prints nothing', () => {
  const { stdout } = drillOf({
    'check-engine-report.json': { ok: true, workspaces: [{ path: '.', status: 'pass' }] },
  });
  assert.match(stdout, /No findings/);
  assert.doesNotMatch(stdout, /CHECK-ENGINE/);
});

test('periodic tools stay out of --flat', () => {
  const { stdout, status } = drillOf({ ...failingEngines, ...laggingTarget }, '--flat');
  assert.equal(status, 0);
  assert.doesNotMatch(stdout, /^check-(engine|target) /m);
});

test('a check-target report with nothing to fix prints nothing', () => {
  for (const status of ['ok', 'no-tsconfig', 'no-browserslist']) {
    const { stdout } = drillOf({
      'check-target-report.json': { checkStatus: { status, message: 'm' } },
    });
    assert.doesNotMatch(stdout, /CHECK-TARGET/, status);
  }
});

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

test('drills every failing check-engine workspace', () => {
  const { stdout, status } = drillOf(eightFailingEngines, '--only', 'check-engine');
  assert.equal(status, 0);
  for (let i = 0; i < 8; i++) {
    assert.match(stdout, new RegExp(`^check-engine fail packages/w${i} incompatible$`, 'm'));
  }
});

test('drill rows stay advisory', () => {
  const digest = drillOf(eightFailingEngines);
  assert.equal(digest.status, 0);
  assert.match(digest.stdout, /\(\+2 more workspaces\)/);
  assert.match(digest.stdout, /^TOTAL: 0 finding\(s\)$/m);
  assert.doesNotMatch(drillOf(eightFailingEngines, '--flat').stdout, /^check-engine /m);
});

// CLI 8 writes format-report.json; CLI 7 wrote prettier-report.json. Both name the
// same tool to the digest, so a caller never sees which CLI ran.
test('lists format-report.json issues under format', () => {
  const { stdout, status } = drillOf(
    { 'format-report.json': { issues: ['src/a.ts'] } },
    '--only',
    'format'
  );
  assert.equal(status, 1);
  assert.match(stdout, /^format format src\/a\.ts$/m);
  assert.match(
    digestOf({ 'format-report.json': { issues: ['src/a.ts'] } }),
    /^FORMAT {2}1 file\(s\) need formatting.*\n {2}src\/a\.ts$/m
  );
});

test('lists prettier-report.json issues under format too', () => {
  const { stdout, status } = drillOf(
    { 'prettier-report.json': { issues: ['src/b.ts'] } },
    '--only',
    'format'
  );
  assert.equal(status, 1);
  assert.match(stdout, /^format format src\/b\.ts$/m);
  assert.match(
    digestOf({ 'prettier-report.json': { issues: ['src/b.ts'] } }),
    /^FORMAT {2}1 file\(s\) need formatting.*\n {2}src\/b\.ts$/m
  );
});

const corruptRunOf = (reports, ...flags) => {
  const dir = mkdtempSync(join(tmpdir(), 'summarize-'));
  for (const [name, raw] of Object.entries(reports)) {
    writeFileSync(join(dir, name), raw);
  }
  return spawnSync(process.execPath, [SCRIPT, dir, ...flags], { encoding: 'utf8' });
};

test('names a corrupt Stylelint report as unparsable', () => {
  const { stdout } = corruptRunOf({ 'stylelint-report.json': '{not json' });
  assert.match(stdout, /^STYLELINT {2}⚠ could not parse report: /m);
  assert.doesNotMatch(stdout, /all tools clean/);
});

// Exit 2 is "no verdict"; 1 would read as findings and 0 as clean.
for (const name of [
  'format',
  'prettier',
  'eslint',
  'knip',
  'jscpd',
  'outdated',
  'check-engine',
  'check-target',
  'stylelint',
  'structurelint',
  'skillslint',
  'justify-disable',
]) {
  test(`a corrupt ${name} report exits 2`, () => {
    assert.equal(corruptRunOf({ [`${name}-report.json`]: '{not json' }).status, 2);
  });
}

test('a corrupt report exits 2 even beside findings', () => {
  const { status, stdout } = corruptRunOf({
    'format-report.json': JSON.stringify({ issues: ['src/a.ts'] }),
    'stylelint-report.json': '{not json',
  });
  assert.equal(status, 2);
  assert.match(stdout, /^FORMAT {2}1 file\(s\)/m);
});

test('an empty report file is corrupt, not clean', () => {
  const { status, stdout } = corruptRunOf({ 'eslint-report.json': '' });
  assert.equal(status, 2);
  assert.match(stdout, /^ESLINT {2}⚠ could not parse report: /m);
});

test('the drill-down over a corrupt report exits 2 and names it', () => {
  for (const flags of [['--flat'], ['--only', 'stylelint']]) {
    const { status, stderr } = corruptRunOf({ 'stylelint-report.json': '{not json' }, ...flags);
    assert.equal(status, 2);
    assert.match(stderr, /could not parse stylelint-report\.json/);
  }
});
