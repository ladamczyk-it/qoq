// node --test skills/qoq/scripts/agy-bridge.node-test.mjs
//
// The bridge against a fake agy (agy-bridge.mock-agy.mjs). agy-bridge.mjs is a
// byte copy of the ipc project's bridge.mjs, so these are that project's tests
// plus one per mock scenario the agy evals lean on: each pins the envelope
// agy.md's fallback table routes on.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { classify } from './agy-validate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE = path.join(here, 'agy-bridge.mjs');
const MOCK = path.join(here, 'agy-bridge.mock-agy.mjs');
fs.chmodSync(MOCK, 0o755);

// Fake skills dir with a symlinked skill, like agy's real one.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bridge-test-'));
const realSkill = path.join(tmp, 'plugins', 'qoq');
fs.mkdirSync(realSkill, { recursive: true });
fs.mkdirSync(path.join(tmp, 'skills'));
fs.symlinkSync(realSkill, path.join(tmp, 'skills', 'qoq'));
// A second skills root, like ~/.gemini/config/skills, holding a plain (non-symlinked) skill.
fs.mkdirSync(path.join(tmp, 'config-skills', 'codebase-design'), { recursive: true });
// Claude Code's config dir: one plugin installed twice, the newer install wins.
const claudeDir = path.join(tmp, 'claude');
const pluginSkill = (version) => {
  const dir = path.join(claudeDir, 'plugins', 'cache', 'mp', version, 'skills', 'engineering', 'domain-modeling'); // prettier-ignore
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), version);
  return path.join(claudeDir, 'plugins', 'cache', 'mp', version);
};
const installs = (...paths) =>
  fs.writeFileSync(
    path.join(claudeDir, 'plugins', 'installed_plugins.json'),
    JSON.stringify({
      version: 2,
      plugins: {
        'mp@x': paths.map(([installPath, lastUpdated]) => ({ installPath, lastUpdated })),
      },
    })
  );

const sessions = new Set();
const send = (
  scenario,
  payload,
  { session = `test-${scenario}-${process.pid}`, env = {} } = {}
) => {
  sessions.add(session);
  let out;
  try {
    out = execFileSync('node', [BRIDGE, '--session', session, 'send', '--stdin'], {
      input: JSON.stringify({ cwd: tmp, ...payload }),
      env: {
        ...process.env,
        AGY_BIN: MOCK,
        MOCK_SCENARIO: scenario,
        AGY_SKILLS_DIR: [path.join(tmp, 'skills'), path.join(tmp, 'config-skills')].join(
          path.delimiter
        ),
        CLAUDE_CONFIG_DIR: claudeDir,
        ...env,
      },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
  } catch (err) {
    out = err.stdout; // send exits 1 on job error but still prints the envelope
  }
  return JSON.parse(out.toString());
};

after(() => {
  for (const s of sessions) {
    execFileSync('node', [BRIDGE, '--session', s, 'close']);
    // close removes the socket; the daemon's log stays behind on purpose
    fs.rmSync(`/tmp/claude-agy-ipc-${s}.log`, { force: true });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('empty response after a denied action is an error, not done', () => {
  const r = send('denied', { prompt: 'x' });
  assert.equal(r.ok, false);
  assert.equal(r.errorInfo.code, 'ACTION_DENIED');
  assert.deepEqual(
    r.deniedActions.map((d) => d.action),
    ['read_file']
  );
});

test('empty response without denial is EMPTY_RESPONSE', () => {
  const r = send('empty', { prompt: 'x' });
  assert.equal(r.errorInfo.code, 'EMPTY_RESPONSE');
});

test('--json-schema JSON on the last line after prose is parsed', () => {
  const r = send('schema', { prompt: 'x' });
  assert.equal(r.outputFormat, 'json');
  assert.deepEqual(r.output, { verdict: 'approve', bugs: [] });
});

test('skills: slash trigger leads the prompt, real skill dir is added, unknown skill reported', () => {
  const r = send('echo-args', { prompt: 'x', skills: ['qoq', 'codebase-design', 'nope'] });
  assert.equal(r.output.promptHead, '/qoq /codebase-design /nope');
  assert.deepEqual(r.output.addDirs, [
    fs.realpathSync(realSkill),
    fs.realpathSync(path.join(tmp, 'config-skills', 'codebase-design')),
  ]);
  assert.deepEqual(r.skillsMissing, ['nope']);
});

test("skills: one agy lacks is linked from Claude Code's newest install, and relinked when that moves", () => {
  const old = pluginSkill('1.0.0');
  const v2 = pluginSkill('2.0.0');
  installs([old, '2026-01-01'], [v2, '2026-02-01']);
  const link = path.join(tmp, 'skills', 'domain-modeling');

  const first = send('echo-args', { prompt: 'x', skills: ['domain-modeling'] }, { session: `link-a-${process.pid}` }); // prettier-ignore
  assert.deepEqual(first.skillsLinked, ['domain-modeling']);
  assert.deepEqual(first.skillsMissing, []);
  assert.equal(fs.readFileSync(path.join(link, 'SKILL.md'), 'utf8'), '2.0.0');

  // A plugin update: the old install is gone and the link dangles.
  const v3 = pluginSkill('3.0.0');
  fs.rmSync(v2, { recursive: true });
  installs([v3, '2026-03-01']);
  const second = send('echo-args', { prompt: 'x', skills: ['domain-modeling'] }, { session: `link-b-${process.pid}` }); // prettier-ignore
  assert.deepEqual(second.skillsLinked, ['domain-modeling']);
  assert.equal(fs.readFileSync(path.join(link, 'SKILL.md'), 'utf8'), '3.0.0');

  const third = send('echo-args', { prompt: 'x', skills: ['domain-modeling'] }, { session: `link-c-${process.pid}` }); // prettier-ignore
  assert.deepEqual(third.skillsLinked, []);
});

test('valid: a done envelope carrying the agent-shaped YAML as text', () => {
  const r = send('valid', { prompt: 'You are `qoq-sheriff`. mode: milestone' });
  assert.equal(r.status, 'done');
  assert.equal(r.outputFormat, 'text');
  assert.match(r.rawResponse, /```yaml\nstatus: clean\nmode: milestone/);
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

test('question: asks first, and the resumed conversation answers', () => {
  const session = `test-question-resume-${process.pid}`;
  const first = send('question', { prompt: 'axis: spec' }, { session });
  assert.match(first.rawResponse, /status: question/);
  const resumed = send('question', { prompt: 'The answer: 404.' }, { session });
  assert.equal(resumed.agyConversationId, first.agyConversationId);
  assert.match(resumed.rawResponse, /status: clean/);
});

test('reset: the next send starts a new conversation, so a recheck is cold', () => {
  const session = `test-question-reset-${process.pid}`;
  send('question', { prompt: 'axis: spec' }, { session });
  execFileSync('node', [BRIDGE, '--session', session, 'reset'], {
    env: { ...process.env, AGY_BIN: MOCK },
  });
  const cold = send('question', { prompt: 'axis: spec' }, { session });
  assert.match(cold.rawResponse, /status: question/);
});

test('MOCK_ROLE: only the named prompt gets the scenario', () => {
  const env = { MOCK_ROLE: 'axis: standards' };
  const spec = send(
    'malformed',
    { prompt: 'axis: spec' },
    { session: `test-role-spec-${process.pid}`, env }
  );
  const standards = send(
    'malformed',
    { prompt: 'axis: standards' },
    { session: `test-role-standards-${process.pid}`, env }
  );
  assert.match(spec.rawResponse, /status: clean/);
  assert.doesNotMatch(standards.rawResponse, /confidence:/);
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
    assert.equal(r.ok, false, scenario);
    assert.equal(r.status, 'error', scenario);
  }
});

test('a missing agy binary is BINARY_NOT_FOUND', () => {
  const r = send(
    'valid',
    { prompt: 'x' },
    { session: `test-nobin-${process.pid}`, env: { AGY_BIN: path.join(tmp, 'nope') } }
  );
  assert.equal(r.errorInfo.code, 'BINARY_NOT_FOUND');
});

test('echo-payload writes what agy received', () => {
  const file = path.join(tmp, 'echo.jsonl');
  send('echo-payload', { prompt: 'x', addDirs: [tmp] }, { env: { MOCK_ECHO_FILE: file } });
  const [line] = fs.readFileSync(file, 'utf8').trim().split('\n');
  const echoed = JSON.parse(line);
  assert.equal(echoed.cwd, fs.realpathSync(tmp));
  assert.deepEqual(echoed.addDirs, [tmp]);
});
