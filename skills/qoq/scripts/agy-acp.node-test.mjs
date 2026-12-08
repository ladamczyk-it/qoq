// node --test skills/qoq/scripts/agy-acp.node-test.mjs
//
// The ACP transport against the fake agy's `acp` mode. Each scenario must give
// the envelope agy-bridge.node-test.mjs pins for the IPC bridge: agy.md's
// verdict table routes on it without knowing which transport ran.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { classify } from './agy-validate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ACP = path.join(here, 'agy-acp.mjs');
const MOCK = path.join(here, 'agy-bridge.mock-agy.mjs');
fs.chmodSync(MOCK, 0o755);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-acp-test-'));
const realSkill = path.join(tmp, 'plugins', 'qoq');
fs.mkdirSync(realSkill, { recursive: true });
fs.mkdirSync(path.join(tmp, 'skills'));
fs.symlinkSync(realSkill, path.join(tmp, 'skills', 'qoq'));

// agy's allowlist, as the probe would have let through.
fs.mkdirSync(path.join(tmp, 'home', '.gemini', 'antigravity-cli'), { recursive: true });
fs.writeFileSync(
  path.join(tmp, 'home', '.gemini', 'antigravity-cli', 'settings.json'),
  JSON.stringify({ permissions: { allow: ['command(ls)', 'command(git diff)'] } })
);

const sessions = new Set();
const env = (extra = {}) => ({
  ...process.env,
  AGY_BIN: MOCK,
  AGY_SKILLS_DIR: path.join(tmp, 'skills'),
  CLAUDE_CONFIG_DIR: path.join(tmp, 'claude'),
  HOME: path.join(tmp, 'home'),
  ...extra,
});
const run = (session, command, input, extra) => {
  let out;
  try {
    out = execFileSync('node', [ACP, '--session', session, command, '--stdin'], {
      input,
      env: env(extra),
      stdio: ['pipe', 'pipe', 'ignore'],
    });
  } catch (err) {
    out = err.stdout; // send exits 1 on a job error but still prints the envelope
  }
  return JSON.parse(out.toString());
};
const send = (
  scenario,
  payload,
  { session = `acp-${scenario}-${process.pid}`, env: extra } = {}
) => {
  sessions.add(session);
  return run(session, 'send', JSON.stringify({ cwd: tmp, ...payload }), {
    MOCK_SCENARIO: scenario,
    ...extra,
  });
};

after(() => {
  for (const s of sessions) {
    execFileSync('node', [ACP, '--session', s, 'close']);
  }
  for (const f of fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('agy-mock-acp-'))) {
    fs.rmSync(path.join(os.tmpdir(), f), { force: true });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('valid: a done envelope carrying the agent-shaped YAML, marked acp', () => {
  const r = send('valid', { prompt: 'You are `qoq-sheriff`. mode: milestone' });
  assert.equal(r.status, 'done');
  assert.equal(r.transport, 'acp');
  assert.match(r.rawResponse, /```yaml\nstatus: clean\nmode: milestone/);
  assert.equal(r.usage.total_tokens, 42);
});

test('valid: the architect and explore returns pass the validator', () => {
  for (const [role, prompt] of [
    ['architect', 'You are `qoq-architect`. Read it.'],
    ['explore', 'Find the token code. You only read.'],
  ]) {
    const cwd = new URL('../../../evals/fixtures/repo', import.meta.url).pathname;
    const verdict = classify(JSON.stringify(send('valid', { prompt })), { role, cwd });
    assert.match(verdict, /^verdict: use/, role);
  }
});

test('denied: every permission request is rejected, and the empty answer is ACTION_DENIED', () => {
  const r = send('denied', { prompt: 'x' });
  assert.equal(r.ok, false);
  assert.equal(r.errorInfo.code, 'ACTION_DENIED');
  assert.deepEqual(
    r.deniedActions.map((d) => d.action),
    ['read_file']
  );
});

test('empty response without denial is EMPTY_RESPONSE', () => {
  assert.equal(send('empty', { prompt: 'x' }).errorInfo.code, 'EMPTY_RESPONSE');
});

test('auth-error is AUTH_ERROR', () => {
  assert.equal(send('auth-error', { prompt: 'x' }).errorInfo.code, 'AUTH_ERROR');
});

test('permission is needs_permission with the requested paths', () => {
  const r = send('permission', { prompt: 'x' });
  assert.equal(r.status, 'needs_permission');
  assert.deepEqual(r.permissionRequest.requestedPaths, ['/etc/hosts']);
});

test('garbage-stdout and crash end in an error envelope, never done', () => {
  for (const scenario of ['garbage-stdout', 'crash']) {
    const r = send(scenario, { prompt: 'x' });
    assert.equal(r.status, 'error', scenario);
  }
});

test('hang past AGY_TIMEOUT_MS is TIMEOUT', () => {
  const r = send('hang', { prompt: 'x' }, { env: { AGY_TIMEOUT_MS: '500' } });
  assert.equal(r.errorInfo.code, 'TIMEOUT');
});

test('a missing agy binary is BINARY_NOT_FOUND', () => {
  const r = send('valid', { prompt: 'x' }, { env: { AGY_BIN: path.join(tmp, 'nope') } });
  assert.equal(r.errorInfo.code, 'BINARY_NOT_FOUND');
});

test('skills: slash trigger leads the prompt, real skill dir is added, unknown skill reported', () => {
  const r = send('echo-args', { prompt: 'x', skills: ['qoq', 'nope'] });
  assert.equal(r.output.promptHead, '/qoq /nope');
  assert.deepEqual(r.output.addDirs, [fs.realpathSync(realSkill)]);
  assert.deepEqual(r.skillsMissing, ['nope']);
});

test('question: the follow-up loads the same session, and replayed history stays out', () => {
  const session = `acp-question-resume-${process.pid}`;
  const first = send('question', { prompt: 'axis: spec' }, { session });
  assert.match(first.rawResponse, /status: question/);
  const resumed = send('question', { prompt: 'The answer: 404.' }, { session });
  assert.equal(resumed.agyConversationId, first.agyConversationId);
  assert.match(resumed.rawResponse, /status: clean/);
  assert.doesNotMatch(resumed.rawResponse, /REPLAYED HISTORY/);
});

test('reset: the next send starts a new session, so a recheck is cold', () => {
  const session = `acp-question-reset-${process.pid}`;
  const first = send('question', { prompt: 'axis: spec' }, { session });
  execFileSync('node', [ACP, '--session', session, 'reset']);
  const cold = send('question', { prompt: 'axis: spec' }, { session });
  assert.notEqual(cold.agyConversationId, first.agyConversationId);
  assert.match(cold.rawResponse, /status: question/);
});

test('an allowlisted command is allowed once, as headless agy -p would run it', () => {
  for (const command of ['ls -la', 'ls', 'git diff HEAD~1']) {
    const r = send('run-command', { prompt: 'x' }, { env: { MOCK_COMMAND: command } });
    assert.equal(r.status, 'done', command);
    assert.deepEqual(r.deniedActions, [], command);
  }
});

test('anything else is rejected and ends ACTION_DENIED', () => {
  for (const command of ['lsof', 'ls; rm -rf x', 'ls | sh', 'git push', 'ls > out', 'ls $(id)']) {
    const r = send('run-command', { prompt: 'x' }, { env: { MOCK_COMMAND: command } });
    assert.equal(r.errorInfo?.code, 'ACTION_DENIED', command);
  }
});
