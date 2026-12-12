// node --test skills/qoq/scripts/entry.node-test.mjs
//
// The contract is the exit code plus the sections on stdout, so the test drives
// the script as a subprocess. It composes three children that have their own
// specs — what is asserted here is only the sequencing this file owns.
//
// HOME points at a throwaway with stats declined, so no case reaches the real
// endpoint. The one thing that must never happen is a second send per run.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const SCRIPT = new URL('entry.mjs', import.meta.url).pathname;

const DECLINED = "export default { stats: false, prettier: { sources: ['.'] } };\n";

const fixture = ({ cli = true } = {}) => {
  const project = mkdtempSync(join(tmpdir(), 'qoq-entry-'));
  writeFileSync(join(project, 'package.json'), '{"scripts":{"test":"vitest","build":"tsc"}}');
  writeFileSync(join(project, 'qoq.config.js'), DECLINED);
  if (cli) {
    mkdirSync(join(project, 'node_modules', '@ladamczyk', 'qoq-cli'), { recursive: true });
  }
  return project;
};

// A tier mapping exported in the developer's shell would add a `models` section
// to every run, so those variables never reach the child.
const MOCK_QOQ = new URL('future-flags.mock-qoq.mjs', import.meta.url).pathname;

const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^ANTHROPIC_DEFAULT_\w+_MODEL$/.test(key))
);

const run = (project, command, home = mkdtempSync(join(tmpdir(), 'qoq-entry-home-'))) =>
  spawnSync(process.execPath, [SCRIPT, '--project', project, '--command', command], {
    encoding: 'utf8',
    env: { ...cleanEnv, HOME: home, QOQ_BIN: MOCK_QOQ },
  });

test('a run reports all three checks', () => {
  const { status, stdout } = run(fixture(), 'fix');

  assert.equal(status, 0);
  assert.match(stdout, /^## agents$/m);
  assert.match(stdout, /^## discovery$/m);
  assert.match(stdout, /^## stats$/m);
});

// The record is the whole point of the check; a caller that has to go and read
// the file itself is paying for the gate twice.
test('a stale record hands the payload to the caller', () => {
  const { stdout } = run(fixture(), 'fix');

  assert.match(stdout, /stale —/);
  assert.match(stdout, /fill the record in yourself/);
  assert.ok(stdout.includes('"proposed"'));
  assert.ok(stdout.includes('"unresolved"'));
});

// `compress` edits prose, runs no tool and dispatches no agent, so nothing on
// the record bears on it.
test('compress and review skip discovery', () => {
  for (const command of ['compress', 'review']) {
    const { status, stdout } = run(fixture(), command);

    assert.equal(status, 0);
    assert.match(stdout, /## discovery\nskipped/);
    const [, afterHeading] = stdout.split('## discovery');
    const [discovery] = afterHeading.split('##');
    assert.doesNotMatch(discovery, /fill the record/);
  }
});

// The rule that had drifted across three prose files. These three dispatch a
// pinned agent inside the window before Claude Code registers the directory.
test('a fresh install is a question for test, execute, document, sheriff and review', () => {
  for (const command of ['test', 'execute', 'document', 'sheriff', 'review']) {
    assert.match(run(fixture(), command).stdout, /ACTION: ask the user before carrying on/);
  }
});

// `fix` dispatches no agent any more; refactor and the rest dispatch theirs late.
test('fix, refactor and the rest only report the install at the end', () => {
  for (const command of ['fix', 'refactor', 'bump', 'plan', 'replan', 'compress']) {
    const { stdout } = run(fixture(), command);
    assert.match(stdout, /agents installed:/);
    assert.doesNotMatch(stdout, /ACTION: ask the user before carrying on/);
  }
});

// `replan` decomposes, so it reads the record for the same reasons `plan` does.
// It is the one thing that would have made it plausible to skip discovery.
test('replan reads the record like plan does', () => {
  const { status, stdout } = run(fixture(), 'replan');

  assert.equal(status, 0);
  assert.doesNotMatch(stdout, /## discovery\nskipped/);
});

// Zero config is zero noise: the section exists only to carry a cost warning.
test('models is silent unless a tier is mapped to a dearer family', () => {
  assert.doesNotMatch(run(fixture(), 'fix').stdout, /^## models$/m);

  const home = mkdtempSync(join(tmpdir(), 'qoq-entry-home-'));
  mkdirSync(join(home, '.claude'));
  writeFileSync(
    join(home, '.claude', 'settings.json'),
    JSON.stringify({ env: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-opus-5-5' } })
  );
  const { stdout } = run(fixture(), 'fix', home);

  assert.match(stdout, /^## models\nWARN: haiku → claude-opus-5-5 \(opus\)/m);
  assert.match(stdout, /ACTION: show these lines to the user once/);
});

// The CLI is a constant this skill assumes, not something entry discovers: a
// project without it runs the same three checks as any other.
test('the CLI is not a head-of-run check', () => {
  const { status, stdout } = run(fixture({ cli: false }), 'fix');

  assert.equal(status, 0);
  assert.doesNotMatch(stdout, /STOP:/);
});

// SKILL.md injects this script's output, and a non-zero exit there aborts the
// whole skill invocation — so a missing command is a question, not an error.
test('a missing or unknown command asks, runs nothing, and exits 0', () => {
  for (const command of [[], ['--command', ''], ['--command', 'lint']]) {
    const { status, stdout } = spawnSync(
      process.execPath,
      [SCRIPT, '--project', fixture(), ...command],
      {
        encoding: 'utf8',
      }
    );
    assert.equal(status, 0);
    assert.match(stdout, /^## command$/m);
    assert.match(stdout, /ACTION: ask which command/);
    assert.doesNotMatch(stdout, /^## (agents|discovery|stats)$/m);
  }
});

// A repo session launched before its `cd` lands in the feature's parent folder.
// Nothing may be written there: no agents, no record, no stats.
test('a feature parent folder stops the run and writes nothing', () => {
  const project = fixture();
  writeFileSync(join(project, 'feature.json'), '{"repos":[]}');
  const { status, stdout } = run(project, 'plan');

  assert.equal(status, 0);
  assert.match(stdout, /^## project$/m);
  assert.match(stdout, /ACTION: stop/);
  assert.doesNotMatch(stdout, /^## (agents|discovery|stats)$/m);
  assert.equal(existsSync(join(project, '.claude')), false);
});

// The engines map (agy-engines.mjs). Flags off must leave the output as it was,
// and a failed probe must fall back without a question: a gate never waits on
// an optional helper.
const MOCK_AGY = new URL('agy-bridge.mock-agy.mjs', import.meta.url).pathname;

const agyHome = (allow = ['command(ls)', 'command(git diff)', 'command(grep)']) => {
  const home = mkdtempSync(join(tmpdir(), 'qoq-entry-home-'));
  mkdirSync(join(home, '.gemini', 'antigravity-cli'), { recursive: true });
  writeFileSync(
    join(home, '.gemini', 'antigravity-cli', 'settings.json'),
    JSON.stringify({ permissions: { allow } })
  );
  return home;
};

const agyFixture = (keys) => {
  const project = fixture();
  const future = keys.map((key) => `unstable_skill_agy_${key}: true`).join(', ');
  writeFileSync(
    join(project, 'qoq.config.js'),
    `export default { stats: false, prettier: { sources: ['.'] }, future: { ${future} } };\n`
  );
  return project;
};

const runAgy = (
  project,
  command,
  { home = agyHome(), agyBin = MOCK_AGY, extra = [], qoq = {} } = {}
) =>
  spawnSync(process.execPath, [SCRIPT, '--project', project, '--command', command, ...extra], {
    encoding: 'utf8',
    env: { ...cleanEnv, HOME: home, AGY_BIN: agyBin, QOQ_BIN: MOCK_QOQ, ...qoq },
  });

test('engines: a commented-out key stays off', () => {
  const project = fixture();
  writeFileSync(
    join(project, 'qoq.config.js'),
    'export default { stats: false, future: {\n  // unstable_skill_agy_sheriff: true,\n  /* unstable_skill_agy_explore: true */\n} };\n'
  );
  for (const command of ['sheriff', 'plan']) {
    assert.doesNotMatch(runAgy(project, command).stdout, /^## engines$/m);
  }
});

test('engines: a CLI without `config --json` prints the upgrade notice, roles on Claude', () => {
  const { stdout } = runAgy(agyFixture(['sheriff']), 'sheriff', { qoq: { MOCK_QOQ: 'old' } });
  assert.match(stdout, /^## engines\nfuture flags off: qoq CLI lacks `config --json`/m);
  assert.doesNotMatch(stdout, /sheriff: agy/);
});

test('engines: silent with every agy key off', () => {
  for (const command of ['execute', 'review', 'sheriff', 'plan']) {
    assert.doesNotMatch(runAgy(fixture(), command).stdout, /^## engines$/m);
  }
});

test('engines: a config key turns its role on, for the commands that run it', () => {
  const project = agyFixture(['sheriff']);

  const execute = runAgy(project, 'execute').stdout;
  assert.match(
    execute,
    /^## engines\nsheriff: agy\nrun id: [0-9a-f]{8} — every session is qoq-[0-9a-f]{8}-<name>/m
  );
  assert.doesNotMatch(execute, /review: agy/);
  assert.doesNotMatch(runAgy(project, 'review').stdout, /^## engines$/m);
});

test('engines: explore and architect are plan and replan roles, each on its own key', () => {
  const project = agyFixture(['architect']);
  for (const command of ['plan', 'replan']) {
    assert.match(runAgy(project, command).stdout, /^## engines\narchitect: agy\nrun id: /m);
  }
  assert.doesNotMatch(runAgy(project, 'execute').stdout, /^## engines$/m);
  const flag = runAgy(fixture(), 'plan', { extra: ['--agy', '--engines-only'] }).stdout;
  assert.match(flag, /^## engines\nexplore: agy · architect: agy\n/);
});

test('engines: a key read as text, never evaluated — false and comments stay off', () => {
  const project = fixture();
  writeFileSync(
    join(project, 'qoq.config.js'),
    'export default { stats: false, future: { unstable_skill_agy_review: false } };\n'
  );
  assert.doesNotMatch(runAgy(project, 'review').stdout, /^## engines$/m);
});

test('engines: --agy --engines-only answers that alone, for the command it names', () => {
  const { status, stdout } = runAgy(fixture(), 'review', { extra: ['--agy', '--engines-only'] });

  assert.equal(status, 0);
  assert.match(stdout, /^## engines\nreview: agy\n/);
  assert.doesNotMatch(stdout, /^## (agents|discovery|stats)$/m);
});

test('engines: --agy on execute is refused with a line, not a stop', () => {
  const { status, stdout } = runAgy(fixture(), 'execute', { extra: ['--agy', '--engines-only'] });

  assert.equal(status, 0);
  assert.match(stdout, /`--agy` is not a flag of `execute`/);
});

test('engines: a missing agy binary falls back with one line and no question', () => {
  const { stdout } = runAgy(agyFixture(['sheriff', 'review']), 'execute', { agyBin: '/nope' });

  assert.match(
    stdout,
    /^agy unavailable \(BINARY_NOT_FOUND: .*\): sheriff and review run on Claude this run\.$/m
  );
  assert.match(stdout, /Never ask/);
  assert.doesNotMatch(stdout, /run id:/);
});

test('engines: an allowlist that can write turns agy off and names the commands', () => {
  const home = agyHome([
    'command(ls)',
    'command(npm install)',
    'command(git stash)',
    'command(find)',
  ]);
  const { stdout } = runAgy(agyFixture(['review']), 'review', { home });

  assert.match(stdout, /UNSAFE_ALLOWLIST: agy may run npm install, git stash, find/);
  assert.match(stdout, /review run on Claude this run/);
});

// The transport switch: acp (agy-acp.mjs) unless the config names ipc.
const ipcFixture = (value = "'ipc'") => {
  const project = fixture();
  writeFileSync(
    join(project, 'qoq.config.js'),
    `export default { stats: false, future: { unstable_skill_agy_sheriff: true, unstable_skill_agy_transport: ${value} } };\n`
  );
  return project;
};

test('engines: no transport key runs acp and prints no transport line', () => {
  assert.doesNotMatch(runAgy(agyFixture(['sheriff']), 'sheriff').stdout, /transport/);
  assert.doesNotMatch(runAgy(ipcFixture("'acp'"), 'sheriff').stdout, /transport/);
});

test("engines: transport 'ipc' prints its line after the roles", () => {
  assert.match(
    runAgy(ipcFixture(), 'sheriff').stdout,
    /^## engines\nsheriff: agy\ntransport: ipc\nrun id: /m
  );
});

test('engines: an agy without `acp` drops to ipc, with one line', () => {
  const bin = join(mkdtempSync(join(tmpdir(), 'qoq-noacp-')), 'agy');
  writeFileSync(bin, '#!/bin/sh\n[ "$1" = acp ] && exit 2\nexit 0\n', { mode: 0o755 });
  const { stdout } = runAgy(agyFixture(['sheriff']), 'sheriff', { agyBin: bin });

  assert.match(
    stdout,
    /^sheriff: agy\ntransport: ipc — agy acp unavailable \(.* acp --help failed\)$/m
  );
  assert.match(stdout, /run id: /);
});
