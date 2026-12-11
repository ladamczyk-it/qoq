// node --test skills/qoq/scripts/compact-hook.node-test.mjs
//
// Both hooks fire in every session the plugin is on, so the cases that matter
// most are the silent ones: no plan in progress, no usage, an unknown model.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { compactWindow, run } from './compact-hook.mjs';

const SCRIPT = new URL('compact-hook.mjs', import.meta.url).pathname;

const project = (status = 'in-progress') => {
  const cwd = mkdtempSync(join(tmpdir(), 'compact-'));
  mkdirSync(join(cwd, 'plans', 'p'), { recursive: true });
  writeFileSync(join(cwd, 'plans', 'p', 'index.md'), `# P\n\n**Plan status:** ${status}\n`);
  return cwd;
};

const transcript = (cwd, tokens, model = 'claude-sonnet-4-6') => {
  const path = join(cwd, 't.jsonl');
  const turn = (input) =>
    JSON.stringify({
      message: {
        role: 'assistant',
        model,
        usage: { input_tokens: input, cache_read_input_tokens: 0 },
      },
    });
  writeFileSync(path, `${turn(1)}\n${turn(tokens)}\n{"partial`);
  return path;
};

const commit = (cwd, tokens, model, command = 'git commit --no-verify -m "feat: x"') => ({
  cwd,
  transcript_path: transcript(cwd, tokens, model),
  tool_input: { command },
});

test('after a compaction, an in-progress plan gets a pointer back to the plan on disk', () => {
  const out = run('compact', { cwd: project() });
  assert.match(out, /plans\/p\//);
  assert.match(out, /ticket-brief\.mjs/);
  assert.match(out, /references\/execute\.md/);
});

test('no plan in progress means nothing, for both hooks', () => {
  const cwd = project('approved');
  assert.equal(run('compact', { cwd }), '');
  assert.equal(run('commit', commit(cwd, 190_000)), '');
});

test('a commit at 70% of a 200K window offers the compact', () => {
  const out = JSON.parse(run('commit', commit(project(), 140_000)));
  assert.equal(out.hookSpecificOutput.hookEventName, 'PostToolUse');
  assert.match(out.hookSpecificOutput.additionalContext, /70% of the auto-compact window/);
});

test('below 70% stays silent', () => {
  assert.equal(run('commit', commit(project(), 139_000)), '');
});

test('a native 1M model is measured against 400K, not its full window', () => {
  assert.equal(run('commit', commit(project(), 200_000, 'claude-opus-5-5')), '');
  assert.match(run('commit', commit(project(), 290_000, 'claude-opus-5-5')), /72%/);
});

test('a command that is not a commit stays silent', () => {
  assert.equal(run('commit', commit(project(), 190_000, undefined, 'git status')), '');
});

test('an unknown model stays silent rather than guess a window', () => {
  assert.equal(run('commit', commit(project(), 190_000, 'some-other-model')), '');
});

test('the env override wins over the model', () => {
  assert.equal(
    compactWindow('claude-opus-5-5', { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '150000' }),
    150_000
  );
  assert.equal(compactWindow('claude-sonnet-4-6[1m]', {}), 400_000);
  assert.equal(compactWindow('claude-sonnet-4-6', {}), 200_000);
  assert.equal(compactWindow('claude-opus-4-7', {}), 400_000);
  assert.equal(compactWindow('claude-haiku-4-5-20251001', {}), 200_000);
  assert.equal(compactWindow('claude-fable-5-2', {}), 400_000);
});

test('run as a hook, it reads stdin and never fails the session', () => {
  const ok = spawnSync(process.execPath, [SCRIPT, 'compact'], {
    input: JSON.stringify({ cwd: project() }),
    encoding: 'utf8',
  });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /plans\/p\//);
  const bad = spawnSync(process.execPath, [SCRIPT, 'commit'], {
    input: 'not json',
    encoding: 'utf8',
  });
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
});
