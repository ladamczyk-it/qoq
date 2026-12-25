// Both hooks fire in every session the plugin is on, so the cases that matter
// most are the silent ones: no plan in progress, no usage, an unknown model.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { compactWindow, run } from '../../../skills/qoq/scripts/compact-hook.mjs';

interface ICommitOutput {
  hookSpecificOutput: {
    hookEventName: string;
    additionalContext: string;
  };
}

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/compact-hook.mjs', import.meta.url)
);

const project = (status = 'in-progress'): string => {
  const cwd = mkdtempSync(join(tmpdir(), 'compact-'));
  mkdirSync(join(cwd, '.qoq', 'plans', 'p'), { recursive: true });
  writeFileSync(join(cwd, '.qoq', 'plans', 'p', 'index.md'), `# P\n\n**Plan status:** ${status}\n`);
  return cwd;
};

const transcript = (cwd: string, tokens: number, model = 'claude-sonnet-4-6'): string => {
  const filePath = join(cwd, 't.jsonl');
  const turn = (input: number): string =>
    JSON.stringify({
      message: {
        role: 'assistant',
        model,
        usage: { input_tokens: input, cache_read_input_tokens: 0 },
      },
    });
  writeFileSync(filePath, `${turn(1)}\n${turn(tokens)}\n{"partial`);
  return filePath;
};

const commit = (
  cwd: string,
  tokens: number,
  model?: string,
  command = 'git commit --no-verify -m "feat: x"'
) => ({
  cwd,
  transcript_path: transcript(cwd, tokens, model),
  tool_input: { command },
});

// Never the developer's own ~/.claude, whose saved window would change the answers.
const EMPTY = { CLAUDE_CONFIG_DIR: mkdtempSync(join(tmpdir(), 'compact-config-')) };
process.env.CLAUDE_CONFIG_DIR = EMPTY.CLAUDE_CONFIG_DIR;
delete process.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW;

describe('compact-hook', () => {
  it('after a compaction, an in-progress plan gets a pointer back to the plan on disk', () => {
    const out = run('compact', { cwd: project() });
    expect(out).toMatch(/plans\/p\//);
    expect(out).toMatch(/ticket-brief\.mjs/);
    expect(out).toMatch(/references\/execute\.md/);
    expect(out).toMatch(/\/SKILL\.md/);
  });

  it('no plan in progress means nothing, for both hooks', () => {
    const cwd = project('approved');
    expect(run('compact', { cwd })).toBe('');
    expect(run('commit', commit(cwd, 190_000))).toBe('');
  });

  it('a commit at 70% of a 200K window offers the compact', () => {
    const out = JSON.parse(run('commit', commit(project(), 140_000))) as ICommitOutput;
    expect(out.hookSpecificOutput.hookEventName).toBe('PostToolUse');
    expect(out.hookSpecificOutput.additionalContext).toMatch(/70% of the auto-compact window/);
  });

  it('below 70% stays silent', () => {
    expect(run('commit', commit(project(), 139_000))).toBe('');
  });

  it('a native 1M model is measured against 400K, not its full window', () => {
    expect(run('commit', commit(project(), 200_000, 'claude-opus-5-5'))).toBe('');
    expect(run('commit', commit(project(), 290_000, 'claude-opus-5-5'))).toMatch(/72%/);
  });

  it('a command that is not a commit stays silent', () => {
    expect(run('commit', commit(project(), 190_000, undefined, 'git status'))).toBe('');
  });

  it('an unknown model stays silent rather than guess a window', () => {
    expect(run('commit', commit(project(), 190_000, 'some-other-model'))).toBe('');
  });

  it('the env override wins over the model', () => {
    expect(compactWindow('claude-opus-5-5', { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '150000' })).toBe(
      150_000
    );
    expect(compactWindow('claude-sonnet-4-6[1m]', EMPTY, tmpdir())).toBe(400_000);
    expect(compactWindow('claude-sonnet-4-6', EMPTY, tmpdir())).toBe(200_000);
    expect(compactWindow('claude-opus-4-7', EMPTY, tmpdir())).toBe(400_000);
    expect(compactWindow('claude-haiku-4-5-20251001', EMPTY, tmpdir())).toBe(200_000);
    expect(compactWindow('claude-fable-5-2', EMPTY, tmpdir())).toBe(400_000);
  });

  it('a window saved in settings wins over the default, nearest file first', () => {
    const cwd = project();
    const home = mkdtempSync(join(tmpdir(), 'compact-home-'));
    const env = { CLAUDE_CONFIG_DIR: home };
    const save = (dir: string, settings: object) =>
      writeFileSync(join(dir, 'settings.json'), JSON.stringify(settings));

    save(home, {
      autoCompactWindow: 150_000,
      modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 500_000 } },
    });
    expect(compactWindow('claude-opus-5-5-20260901', env, cwd)).toBe(500_000);
    expect(compactWindow('claude-sonnet-5', env, cwd)).toBe(150_000);

    mkdirSync(join(cwd, '.claude'));
    save(join(cwd, '.claude'), { autoCompactWindow: 300_000 });
    expect(compactWindow('claude-opus-5-5', env, cwd)).toBe(300_000);
    expect(compactWindow('claude-sonnet-4-6', env, cwd)).toBe(200_000);

    save(join(cwd, '.claude'), { autoCompactWindow: 'auto' });
    expect(compactWindow('claude-opus-5-5', env, cwd)).toBe(400_000);

    writeFileSync(join(cwd, '.claude', 'settings.json'), 'not json');
    expect(compactWindow('claude-sonnet-5', env, cwd)).toBe(150_000);
  });

  it('run as a hook, it reads stdin and never fails the session', () => {
    const ok = spawnSync(process.execPath, [SCRIPT, 'compact'], {
      input: JSON.stringify({ cwd: project() }),
      encoding: 'utf8',
    });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toMatch(/plans\/p\//);
    const bad = spawnSync(process.execPath, [SCRIPT, 'commit'], {
      input: 'not json',
      encoding: 'utf8',
    });
    expect(bad.status).toBe(0);
    expect(bad.stdout).toBe('');
  });
});
