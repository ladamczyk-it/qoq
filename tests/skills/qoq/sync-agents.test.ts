// The contract is the line on stdout plus what ends up in .claude/agents, so
// the test drives the script as a subprocess and then looks at the directory.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/sync-agents.mjs', import.meta.url)
);
const SOURCE = fileURLToPath(new URL('../../../skills/qoq/agents/', import.meta.url));

const run = (projectDir: string): { status: number | null; stdout: string } => {
  const { status, stdout } = spawnSync(process.execPath, [SCRIPT, '--project', projectDir], {
    encoding: 'utf8',
  });
  return { status, stdout: stdout.trim() };
};

const project = (): string => mkdtempSync(join(tmpdir(), 'sync-agents-'));
const agentsIn = (dir: string): string[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort();

const firstAgent = (): string => {
  const [agent] = agentsIn(SOURCE);
  if (!agent) {
    throw new Error(`No agent files found in ${SOURCE}`);
  }
  return agent;
};

describe('sync-agents', () => {
  it('installs every skill agent on a project with none, then reports nothing to do', () => {
    const dir = project();

    const first = run(dir);
    expect(first.status).toBe(0);
    expect(first.stdout).toMatch(/^agents installed: .*registered a moment later$/m);
    // The fallback procedure rides on the `installed` line: it is only actionable
    // on the run that installs, so SKILL.md doesn't carry it on every other one.
    expect(first.stdout).toMatch(/dispatch any of them as `general-purpose`/);
    expect(agentsIn(join(dir, '.claude', 'agents'))).toStrictEqual(agentsIn(SOURCE));

    // Idempotent, because this runs at the tail of every discovery.
    expect(run(dir)).toStrictEqual({ status: 0, stdout: 'agents current' });
  });

  // An install predating the manifest is every existing project's first run after
  // the upgrade that shipped it. Protecting those would freeze them all on the
  // bodies they already had.
  it('refreshes a copy left over from an older skill version', () => {
    const dir = project();
    const agent = firstAgent();
    mkdirSync(join(dir, '.claude', 'agents'), { recursive: true });
    writeFileSync(join(dir, '.claude', 'agents', agent), 'stale\n');

    expect(run(dir).stdout).toMatch(new RegExp(agent.replace('.md', '')));
    expect(readFileSync(join(dir, '.claude', 'agents', agent), 'utf8')).toBe(
      readFileSync(join(SOURCE, agent), 'utf8')
    );
  });

  // This writes into the user's own repo, usually into a tracked directory.
  // Reverting somebody's customisation on a routine run is the one thing it must
  // never do, so once a file is tracked, a body that isn't the one we wrote is
  // theirs.
  it('keeps an agent edited after being installed instead of overwriting it', () => {
    const dir = project();
    const agent = firstAgent();
    run(dir);

    const edited = `${readFileSync(join(SOURCE, agent), 'utf8')}\n<!-- local tweak -->\n`;
    writeFileSync(join(dir, '.claude', 'agents', agent), edited);

    const { stdout } = run(dir);
    expect(stdout).toMatch(
      new RegExp(`agents kept \\(edited here[^\\n]*${agent.replace('.md', '')}`)
    );
    expect(readFileSync(join(dir, '.claude', 'agents', agent), 'utf8')).toBe(edited);

    // And it stays kept — a report every run, never a one-time notice that scrolls
    // past and then silently reverts on the next one.
    expect(run(dir).stdout).toMatch(/agents kept \(edited here/);
  });

  // A checkout that symlinks the agents is working on them; a copy would freeze
  // the next edit out of every dispatch.
  it('leaves a symlinked agent as a symlink', () => {
    const dir = project();
    const agent = firstAgent();
    mkdirSync(join(dir, '.claude', 'agents'), { recursive: true });
    symlinkSync(join(SOURCE, agent), join(dir, '.claude', 'agents', agent));

    const { stdout } = run(dir);
    expect(lstatSync(join(dir, '.claude', 'agents', agent)).isSymbolicLink()).toBe(true);
    expect(stdout).not.toMatch(new RegExp(`\\b${agent.replace('.md', '')}\\b`));
  });

  // An agent the skill drops stays registered and dispatchable otherwise, with a
  // contract that exists nowhere any more.
  it('removes an agent the skill no longer ships', () => {
    const dir = project();
    run(dir);

    const gone = join(dir, '.claude', 'agents', 'qoq-retired.md');
    const manifestPath = join(dir, '.claude', 'agents', '.qoq-agents.json');
    const body = '---\nname: qoq-retired\n---\n';
    writeFileSync(gone, body);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, string>;
    manifest['qoq-retired.md'] = createHash('sha256').update(body).digest('hex').slice(0, 16);
    writeFileSync(manifestPath, JSON.stringify(manifest));

    const { stdout } = run(dir);

    expect(stdout).toMatch(/agents removed: qoq-retired/);
    expect(existsSync(gone)).toBe(false);
    expect(
      'qoq-retired.md' in (JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, string>)
    ).toBe(false);
  });

  // Same proof as everywhere else here: a body that isn't the one we wrote is the
  // user's, and deleting it would be the one thing this script must never do.
  it('keeps an edited copy of a dropped agent instead of deleting it', () => {
    const dir = project();
    run(dir);

    const gone = join(dir, '.claude', 'agents', 'qoq-retired.md');
    const manifestPath = join(dir, '.claude', 'agents', '.qoq-agents.json');
    writeFileSync(gone, '---\nname: qoq-retired\n---\nedited by hand\n');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, string>;
    manifest['qoq-retired.md'] = 'notthedigest00';
    writeFileSync(manifestPath, JSON.stringify(manifest));

    const { stdout } = run(dir);

    expect(stdout).toMatch(/agents kept \(edited here[^\n]*qoq-retired/);
    expect(existsSync(gone)).toBe(true);
  });

  // A checkout that symlinks its agents never appears in the manifest, so the
  // removal above can't see it — and a link with nothing behind it is a file
  // Claude Code still tries to parse as an agent.
  it('removes a symlink to a dropped agent', () => {
    const dir = project();
    run(dir);

    const dangling = join(dir, '.claude', 'agents', 'qoq-retired.md');
    symlinkSync(join(SOURCE, 'qoq-retired.md'), dangling);

    const { stdout } = run(dir);

    expect(stdout).toMatch(/agents removed: qoq-retired/);
    expect(lstatSync(dangling, { throwIfNoEntry: false })).toBeUndefined();
  });

  it('treats an unknown flag as a usage error', () => {
    expect(run(project()).status).toBe(0);
    const { status } = spawnSync(process.execPath, [SCRIPT, '--force'], { encoding: 'utf8' });
    expect(status).toBe(2);
  });

  it("points a copied agent's guard hook at this skill's real path and existing script", () => {
    const dir = project();
    run(dir);

    const sheriff = readFileSync(join(dir, '.claude', 'agents', 'qoq-sheriff.md'), 'utf8');
    expect(sheriff).not.toMatch(/\$CLAUDE_PROJECT_DIR\/\.claude\/skills\/qoq/);
    const script = /command: node "([^"]+)" qoq-sheriff \|\| exit 2/.exec(sheriff)?.[1];
    expect(script, 'qoq-sheriff carries the agent-guard hook').toBeTruthy();
    expect(existsSync(script as string), `${String(script)} exists`).toBe(true);
  });
});
