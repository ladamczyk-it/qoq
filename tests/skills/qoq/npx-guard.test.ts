// The guard is SKILL.md's own PreToolUse hook. This runs the command exactly as
// the frontmatter ships it, fed the JSON Claude Code sends, under both values
// Claude Code gives CLAUDE_PLUGIN_ROOT: the plugin root (this repo) for the
// installed plugin, and the skill dir itself for a project skill.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const skill = readFileSync(new URL('../../../skills/qoq/SKILL.md', import.meta.url), 'utf8');
const match = /\n( +)command: \|\n((?:\1 .*\n)+)/.exec(skill);
if (!match?.[1] || !match[2]) {
  throw new Error('Could not find command block in SKILL.md');
}
const [, indent, block] = match;
const hook = block.replaceAll(new RegExp(`^${indent}  `, 'gm'), '');

const SKILL = fileURLToPath(new URL('../../../skills/qoq', import.meta.url));
const LAYOUTS = { plugin: join(SKILL, '..', '..'), project: SKILL } as const;

const runHook = (root: string, input: string): SpawnSyncReturns<string> =>
  spawnSync('bash', ['-c', hook], {
    encoding: 'utf8',
    input,
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: root },
  });

// Both layouts must agree; the plugin one is what's returned.
const guard = (command: string): SpawnSyncReturns<string> => {
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command } });
  const pluginResult = runHook(LAYOUTS.plugin, input);
  const projectResult = runHook(LAYOUTS.project, input);
  expect(pluginResult.status).toBe(projectResult.status);
  return pluginResult;
};

describe('npx-guard', () => {
  it.each(Object.entries(LAYOUTS))('finds the script in the %s layout', (_layout, root) => {
    expect(runHook(root, '{"tool_input":{"command":"npm test"}}').status).toBe(0);
  });

  it('fails closed when a root has no script behind it', () => {
    expect(runHook('/nonexistent', '{"tool_input":{"command":"npm test"}}').status).toBe(2);
  });

  it.each([
    'npx qoq',
    'npx qoq eslint prettier',
    'npx --yes qoq staged src/a.ts',
    'cd packages/cli && npx qoq --fix',
    'npm test',
    'npm run test:execute -- src/a.spec.ts',
    'echo npxfoo',
    'npm exec -- qoq staged --json src/a.ts',
    'node /skill/scripts/check.mjs .qoq/reports',
    'npm run qoq:fix',
    'git commit -m "x" && npm run qoq:checker',
    'node /skill/scripts/entry.mjs --project . --command fix',
    'node --version',
    'node -r ./setup.mjs script.mjs --print-only',
  ])('lets qoq and non-npx commands through: %s', (command) => {
    expect(guard(command).status).toBe(0);
  });

  it.each([
    'npx vitest run',
    'npx tsc --noEmit',
    'npm test && npx eslint .',
    'npx -y vitest',
    'npx qoqx',
    '(npx prettier --check .)',
    'npm exec vitest',
    'npm exec -- tsc --noEmit',
    'npm x eslint .',
  ])('blocks npx for anything but qoq, with the reason on stderr: %s', (command) => {
    const { status, stderr } = guard(command);
    expect(status).toBe(2);
    expect(stderr).toMatch(/npx is for qoq and nothing else/);
  });

  it.each([
    "node -e \"require('fs').rmSync('x')\"",
    'node --eval 1',
    'node -p process.env',
    'node -pe 1',
    'node --input-type=module -e "x"',
    'cd src && node -e 1',
  ])("blocks inline node code, so the allowlist can't be stepped around: %s", (command) => {
    const { status, stderr } = guard(command);
    expect(status).toBe(2);
    expect(stderr).toMatch(/never inline code/);
  });

  it.each([
    'npx qoq --check',
    'npx qoq --check --json --skip-knip > out.json',
    'cd cv && npx --yes qoq --skip-npm --check',
    'npm exec -- qoq --check',
    'npm run qoq:check 2>&1 | tail -15',
    'npm run qoq:check -- --json',
  ])('blocks the check run by hand, pointing at check.mjs: %s', (command) => {
    const { status, stderr } = guard(command);
    expect(status).toBe(2);
    expect(stderr).toContain('nothing in this call ran');
    expect(stderr).toContain(`node "${join(SKILL, 'scripts', 'check.mjs')}" .qoq/reports`);
  });

  it.each([
    'git commit -m "docs: say npx vitest is refused"',
    "git commit -m 'fix: npm run qoq:check is refused; node -e too'",
    "git commit -m \"$(cat <<'EOF'\nfix: the guard\n\nnpx vitest is refused, don't run it)\nEOF\n)\"",
    "git commit -F - <<'EOF'\nnpx vitest\nEOF",
    'echo "say \\"npx vitest\\"" && npm test',
    "grep -rn 'x; npx tsc' src",
    "ls # don't run npx vitest",
  ])('lets a command that only mentions npx through: %s', (command) => {
    expect(guard(command).status).toBe(0);
  });

  it.each([
    'npm test && npx vitest',
    'npm test; npx vitest',
    'npm test | npx vitest',
    'npm test & npx vitest',
    'echo $(npx vitest)',
    'echo "$(npx vitest)"',
    'echo `npx vitest`',
    'bash -c "npx vitest"',
    "sh -lc 'cd a && npx vitest'",
    'bash -c "bash -c \'npx vitest\'"',
    "bash <<'EOF'\nnpx vitest\nEOF",
    "cat <<'EOF' | sh\nnpx vitest\nEOF",
    'cat <<EOF\n$(npx vitest)\nEOF',
    'eval "npx vitest"',
    'npx "vitest"',
    "# it's fine\nnpx vitest",
    'echo \\" ; npx vitest',
  ])('still blocks npx that runs: %s', (command) => {
    expect(guard(command).status).toBe(2);
  });

  it.each([
    'ls -R .qoq; cat .qoq/plans/p/*.md; cat package.json',
    'cd /repo && head -50 /repo/.qoq/plans/p/m*.md',
    'cd .qoq/plans/p && cat *.md',
    'grep -n Status .qoq/plans/p/*',
  ])('blocks a glob read of a plan: %s', (command) => {
    const { status, stderr } = guard(command);
    expect(status).toBe(2);
    expect(stderr).toContain("Don't glob a plan directory");
  });

  it.each([
    'cat .qoq/plans/p/index.md',
    "grep -l 'approved' .qoq/plans/*/index.md",
    "grep 'Status.*' .qoq/plans/p/index.md",
    'ls .qoq/plans/*',
    'cat docs/*.md',
  ])('lets other plan reads through: %s', (command) => {
    expect(guard(command).status).toBe(0);
  });

  it('passes a payload with no command', () => {
    expect(runHook(LAYOUTS.plugin, '{"tool_input":{}}').status).toBe(0);
  });
});
