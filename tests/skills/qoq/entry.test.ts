// The contract is the exit code plus the sections on stdout, so the test drives
// the script as a subprocess. It composes three children that have their own
// specs — what is asserted here is only the sequencing this file owns.
//
// HOME points at a throwaway with stats declined, so no case reaches the real
// endpoint. The one thing that must never happen is a second send per run.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../skills/qoq/scripts/entry.mjs', import.meta.url));
const MOCK_QOQ = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mock-qoq.mjs', import.meta.url)
);
const MOCK_AGY = fileURLToPath(new URL('agy-bridge.mock-agy.mjs', import.meta.url));

const DECLINED = "export default { stats: false, prettier: { sources: ['.'] } };\n";

interface IFixtureOptions {
  cli?: boolean;
}

interface IAgyRunOptions {
  home?: string;
  agyBin?: string;
  extra?: string[];
  qoq?: Record<string, string>;
}

const fixture = ({ cli = true }: IFixtureOptions = {}): string => {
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
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^ANTHROPIC_DEFAULT_\w+_MODEL$/.test(key))
);

const run = (
  project: string,
  command: string,
  home = mkdtempSync(join(tmpdir(), 'qoq-entry-home-'))
): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [SCRIPT, '--project', project, '--command', command], {
    encoding: 'utf8',
    env: { ...cleanEnv, HOME: home, QOQ_BIN: MOCK_QOQ },
  });

const agyHome = (
  allow: string[] = ['command(ls)', 'command(git diff)', 'command(grep)']
): string => {
  const home = mkdtempSync(join(tmpdir(), 'qoq-entry-home-'));
  mkdirSync(join(home, '.gemini', 'antigravity-cli'), { recursive: true });
  writeFileSync(
    join(home, '.gemini', 'antigravity-cli', 'settings.json'),
    JSON.stringify({ permissions: { allow } })
  );
  return home;
};

const agyFixture = (keys: string[]): string => {
  const project = fixture();
  const future = keys.map((key) => `unstable_skill_agy_${key}: true`).join(', ');
  writeFileSync(
    join(project, 'qoq.config.js'),
    `export default { stats: false, prettier: { sources: ['.'] }, future: { ${future} } };\n`
  );
  return project;
};

const ipcFixture = (value = "'ipc'"): string => {
  const project = fixture();
  writeFileSync(
    join(project, 'qoq.config.js'),
    `export default { stats: false, future: { unstable_skill_agy_sheriff: true, unstable_skill_agy_transport: ${value} } };\n`
  );
  return project;
};

const runAgy = (
  project: string,
  command: string,
  { home = agyHome(), agyBin = MOCK_AGY, extra = [], qoq = {} }: IAgyRunOptions = {}
): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [SCRIPT, '--project', project, '--command', command, ...extra], {
    encoding: 'utf8',
    env: { ...cleanEnv, HOME: home, AGY_BIN: agyBin, QOQ_BIN: MOCK_QOQ, ...qoq },
  });

describe('entry', () => {
  it('reports all three checks', () => {
    const { status, stdout } = run(fixture(), 'fix');

    expect(status).toBe(0);
    expect(stdout).toMatch(/^## agents$/m);
    expect(stdout).toMatch(/^## discovery$/m);
    expect(stdout).toMatch(/^## stats$/m);
  });

  // The record is the whole point of the check; a caller that has to go and read
  // the file itself is paying for the gate twice.
  it('hands the stale payload to the caller', () => {
    const { stdout } = run(fixture(), 'fix');

    expect(stdout).toMatch(/stale —/);
    expect(stdout).toMatch(/fill the record in yourself/);
    expect(stdout).toContain('"proposed"');
    expect(stdout).toContain('"unresolved"');
  });

  // `compress` edits prose, runs no tool and dispatches no agent, so nothing on
  // the record bears on it.
  it.each(['compress', 'review'])('skips discovery for %s', (command) => {
    const { status, stdout } = run(fixture(), command);

    expect(status).toBe(0);
    expect(stdout).toMatch(/## discovery\nskipped/);
    const [, afterHeading = ''] = stdout.split('## discovery');
    const [discovery = ''] = afterHeading.split('##');
    expect(discovery).not.toMatch(/fill the record/);
  });

  // The rule that had drifted across three prose files. These dispatch a pinned
  // agent inside the window before Claude Code registers the directory.
  it.each(['test', 'execute', 'document', 'sheriff', 'review'])(
    'treats a fresh install as a question for %s',
    (command) => {
      expect(run(fixture(), command).stdout).toMatch(/ACTION: ask the user before carrying on/);
    }
  );

  // `fix` dispatches no agent any more; refactor and the rest dispatch theirs late.
  it.each(['fix', 'refactor', 'bump', 'plan', 'replan', 'compress'])(
    'only reports the install at the end for %s',
    (command) => {
      const { stdout } = run(fixture(), command);
      expect(stdout).toMatch(/agents installed:/);
      expect(stdout).not.toMatch(/ACTION: ask the user before carrying on/);
    }
  );

  // `replan` decomposes, so it reads the record for the same reasons `plan` does.
  // It is the one thing that would have made it plausible to skip discovery.
  it('reads the record for replan like plan does', () => {
    const { status, stdout } = run(fixture(), 'replan');

    expect(status).toBe(0);
    expect(stdout).not.toMatch(/## discovery\nskipped/);
  });

  // Zero config is zero noise: the section exists only to carry a cost warning.
  it('keeps models silent unless a tier is mapped to a dearer family', () => {
    expect(run(fixture(), 'fix').stdout).not.toMatch(/^## models$/m);

    const home = mkdtempSync(join(tmpdir(), 'qoq-entry-home-'));
    mkdirSync(join(home, '.claude'));
    writeFileSync(
      join(home, '.claude', 'settings.json'),
      JSON.stringify({ env: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-opus-5-5' } })
    );
    const { stdout } = run(fixture(), 'fix', home);

    expect(stdout).toMatch(/^## models\nWARN: haiku → claude-opus-5-5 \(opus\)/m);
    expect(stdout).toMatch(/ACTION: show these lines to the user once/);
  });

  // The CLI is a constant this skill assumes, not something entry discovers: a
  // project without it runs the same three checks as any other.
  it('does not treat the CLI as a head-of-run check', () => {
    const { status, stdout } = run(fixture({ cli: false }), 'fix');

    expect(status).toBe(0);
    expect(stdout).not.toMatch(/STOP:/);
  });

  // SKILL.md injects this script's output, and a non-zero exit there aborts the
  // whole skill invocation — so a missing command is a question, not an error.
  it.each([
    ['missing flag', [] as string[]],
    ['empty value', ['--command', '']],
    ['unknown value', ['--command', 'lint']],
  ])('asks, runs nothing, and exits 0 for %s', (_label, command) => {
    const { status, stdout } = spawnSync(
      process.execPath,
      [SCRIPT, '--project', fixture(), ...command],
      { encoding: 'utf8' }
    );
    expect(status).toBe(0);
    expect(stdout).toMatch(/^## command$/m);
    expect(stdout).toMatch(/ACTION: ask which command/);
    expect(stdout).not.toMatch(/^## (agents|discovery|stats)$/m);
  });

  // A repo session launched before its `cd` lands in the feature's parent folder.
  // Nothing may be written there: no agents, no record, no stats.
  it('stops the run and writes nothing in a feature parent folder', () => {
    const project = fixture();
    writeFileSync(join(project, 'feature.json'), '{"repos":[]}');
    const { status, stdout } = run(project, 'plan');

    expect(status).toBe(0);
    expect(stdout).toMatch(/^## project$/m);
    expect(stdout).toMatch(/ACTION: stop/);
    expect(stdout).not.toMatch(/^## (agents|discovery|stats)$/m);
    expect(existsSync(join(project, '.claude'))).toBe(false);
  });

  describe('engines', () => {
    it.each(['sheriff', 'plan'])('keeps commented-out keys off for %s', (command) => {
      const project = fixture();
      writeFileSync(
        join(project, 'qoq.config.js'),
        'export default { stats: false, future: {\n  // unstable_skill_agy_sheriff: true,\n  /* unstable_skill_agy_explore: true */\n} };\n'
      );
      expect(runAgy(project, command).stdout).not.toMatch(/^## engines$/m);
    });

    it('prints the upgrade notice and keeps roles on Claude when the CLI lacks config --json', () => {
      const { stdout } = runAgy(agyFixture(['sheriff']), 'sheriff', { qoq: { MOCK_QOQ: 'old' } });
      expect(stdout).toMatch(/^## engines\nfuture flags off: qoq CLI lacks `config --json`/m);
      expect(stdout).not.toMatch(/sheriff: agy/);
    });

    it.each(['execute', 'review', 'sheriff', 'plan'])(
      'is silent with every agy key off for %s',
      (command) => {
        expect(runAgy(fixture(), command).stdout).not.toMatch(/^## engines$/m);
      }
    );

    it('turns a role on for the commands that run it', () => {
      const project = agyFixture(['sheriff']);

      const execute = runAgy(project, 'execute').stdout;
      expect(execute).toMatch(
        /^## engines\nsheriff: agy\nrun id: [0-9a-f]{8} — every session is qoq-[0-9a-f]{8}-<name>/m
      );
      expect(execute).not.toMatch(/review: agy/);
      expect(runAgy(project, 'review').stdout).not.toMatch(/^## engines$/m);
    });

    it('treats explore and architect as plan and replan roles on their own keys', () => {
      const project = agyFixture(['architect']);
      expect(runAgy(project, 'plan').stdout).toMatch(/^## engines\narchitect: agy\nrun id: /m);
      expect(runAgy(project, 'replan').stdout).toMatch(/^## engines\narchitect: agy\nrun id: /m);
      expect(runAgy(project, 'execute').stdout).not.toMatch(/^## engines$/m);
      const flag = runAgy(fixture(), 'plan', { extra: ['--agy', '--engines-only'] }).stdout;
      expect(flag).toMatch(/^## engines\nexplore: agy · architect: agy\n/);
    });

    it('reads keys as text so false stays off', () => {
      const project = fixture();
      writeFileSync(
        join(project, 'qoq.config.js'),
        'export default { stats: false, future: { unstable_skill_agy_review: false } };\n'
      );
      expect(runAgy(project, 'review').stdout).not.toMatch(/^## engines$/m);
    });

    it('answers --agy --engines-only alone for the command it names', () => {
      const { status, stdout } = runAgy(fixture(), 'review', {
        extra: ['--agy', '--engines-only'],
      });

      expect(status).toBe(0);
      expect(stdout).toMatch(/^## engines\nreview: agy\n/);
      expect(stdout).not.toMatch(/^## (agents|discovery|stats)$/m);
    });

    it('refuses --agy on execute with a line, not a stop', () => {
      const { status, stdout } = runAgy(fixture(), 'execute', {
        extra: ['--agy', '--engines-only'],
      });

      expect(status).toBe(0);
      expect(stdout).toMatch(/`--agy` is not a flag of `execute`/);
    });

    it('falls back with one line and no question when the agy binary is missing', () => {
      const { stdout } = runAgy(agyFixture(['sheriff', 'review']), 'execute', { agyBin: '/nope' });

      expect(stdout).toMatch(
        /^agy unavailable \(BINARY_NOT_FOUND: .*\): sheriff and review run on Claude this run\.$/m
      );
      expect(stdout).toMatch(/Never ask/);
      expect(stdout).not.toMatch(/run id:/);
    });

    it('turns agy off and names the commands when the allowlist can write', () => {
      const home = agyHome([
        'command(ls)',
        'command(npm install)',
        'command(git stash)',
        'command(find)',
      ]);
      const { stdout } = runAgy(agyFixture(['review']), 'review', { home });

      expect(stdout).toMatch(/UNSAFE_ALLOWLIST: agy may run npm install, git stash, find/);
      expect(stdout).toMatch(/review run on Claude this run/);
    });

    // The transport switch: acp (agy-acp.mjs) unless the config names ipc.
    it('runs acp and prints no transport line when no transport key selects ipc', () => {
      expect(runAgy(agyFixture(['sheriff']), 'sheriff').stdout).not.toMatch(/transport/);
      expect(runAgy(ipcFixture("'acp'"), 'sheriff').stdout).not.toMatch(/transport/);
    });

    it("prints the transport line after the roles for transport 'ipc'", () => {
      expect(runAgy(ipcFixture(), 'sheriff').stdout).toMatch(
        /^## engines\nsheriff: agy\ntransport: ipc\nrun id: /m
      );
    });

    it('drops to ipc with one line when agy lacks acp', () => {
      const bin = join(mkdtempSync(join(tmpdir(), 'qoq-noacp-')), 'agy');
      writeFileSync(bin, '#!/bin/sh\n[ "$1" = acp ] && exit 2\nexit 0\n', { mode: 0o755 });
      const { stdout } = runAgy(agyFixture(['sheriff']), 'sheriff', { agyBin: bin });

      expect(stdout).toMatch(
        /^sheriff: agy\ntransport: ipc — agy acp unavailable \(.* acp --help failed\)$/m
      );
      expect(stdout).toMatch(/run id: /);
    });
  });
});
