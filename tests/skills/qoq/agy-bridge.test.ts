// The bridge against a fake agy (agy-bridge.mock-agy.mjs). agy-bridge.mjs is
// vendored from the ipc project's bridge.mjs, so these are that project's tests
// plus one per mock scenario the agy evals lean on: each pins the envelope
// agy.md's fallback table routes on.

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import { classify } from '../../../skills/qoq/scripts/agy-validate.mjs';

interface ISendOptions {
  session?: string;
  env?: Record<string, string>;
}

interface IEnvelope {
  ok?: boolean;
  status: string;
  outputFormat?: string;
  rawResponse?: string;
  agyConversationId?: string;
  errorInfo?: { code: string };
  deniedActions?: { action: string }[];
  permissionRequest?: { requestedPaths: string[] };
  output?: { promptHead?: string; addDirs?: string[]; verdict?: string; bugs?: unknown[] };
  skillsMissing?: string[];
  skillsLinked?: string[];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE = fileURLToPath(
  new URL('../../../skills/qoq/scripts/agy-bridge.mjs', import.meta.url)
);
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
const pluginSkill = (version: string): string => {
  const dir = path.join(
    claudeDir,
    'plugins',
    'cache',
    'mp',
    version,
    'skills',
    'engineering',
    'domain-modeling'
  );
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), version);
  return path.join(claudeDir, 'plugins', 'cache', 'mp', version);
};
const installs = (...paths: [installPath: string, lastUpdated: string][]): void => {
  fs.writeFileSync(
    path.join(claudeDir, 'plugins', 'installed_plugins.json'),
    JSON.stringify({
      version: 2,
      plugins: {
        'mp@x': paths.map(([installPath, lastUpdated]) => ({ installPath, lastUpdated })),
      },
    })
  );
};
const readStdoutFromError = (err: unknown): Buffer => {
  if (err && typeof err === 'object' && 'stdout' in err && Buffer.isBuffer(err.stdout)) {
    return err.stdout;
  }
  throw err;
};

const sessions = new Set<string>();
const send = (
  scenario: string,
  payload: Record<string, unknown>,
  { session = `test-${scenario}-${process.pid}`, env = {} }: ISendOptions = {}
): IEnvelope => {
  sessions.add(session);
  let out: Buffer;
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
        AGY_BRAIN_DIR: path.join(tmp, 'brain'),
        ...env,
      },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
  } catch (err) {
    out = readStdoutFromError(err); // send exits 1 on job error but still prints the envelope
  }
  return JSON.parse(out.toString()) as IEnvelope;
};

afterAll(() => {
  for (const s of sessions) {
    execFileSync('node', [BRIDGE, '--session', s, 'close']);
    // close removes the socket; the daemon's log stays behind on purpose
    fs.rmSync(`/tmp/claude-agy-ipc-${s}.log`, { force: true });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('agy-bridge', () => {
  it('empty response after a denied action is an error, not done', () => {
    const r = send('denied', { prompt: 'x' });
    expect(r.ok).toBe(false);
    expect(r.errorInfo?.code).toBe('ACTION_DENIED');
    expect(r.deniedActions?.map((d) => d.action)).toStrictEqual(['read_file']);
  });

  it('empty response without denial is EMPTY_RESPONSE', () => {
    const r = send('empty', { prompt: 'x' });
    expect(r.errorInfo?.code).toBe('EMPTY_RESPONSE');
  });

  it('--json-schema JSON on the last line after prose is parsed', () => {
    const r = send('schema', { prompt: 'x' });
    expect(r.outputFormat).toBe('json');
    expect(r.output).toStrictEqual({ verdict: 'approve', bugs: [] });
  });

  it('skills: slash trigger leads the prompt, real skill dir is added, unknown skill reported', () => {
    const r = send('echo-args', { prompt: 'x', skills: ['qoq', 'codebase-design', 'nope'] });
    expect(r.output?.promptHead).toBe('/qoq /codebase-design /nope');
    expect(r.output?.addDirs).toStrictEqual([
      fs.realpathSync(realSkill),
      fs.realpathSync(path.join(tmp, 'config-skills', 'codebase-design')),
    ]);
    expect(r.skillsMissing).toStrictEqual(['nope']);
  });

  it("skills: one agy lacks is linked from Claude Code's newest install, and relinked when that moves", () => {
    const old = pluginSkill('1.0.0');
    const v2 = pluginSkill('2.0.0');
    installs([old, '2026-01-01'], [v2, '2026-02-01']);
    const link = path.join(tmp, 'skills', 'domain-modeling');

    const first = send(
      'echo-args',
      { prompt: 'x', skills: ['domain-modeling'] },
      { session: `link-a-${process.pid}` }
    );
    expect(first.skillsLinked).toStrictEqual(['domain-modeling']);
    expect(first.skillsMissing).toStrictEqual([]);
    expect(fs.readFileSync(path.join(link, 'SKILL.md'), 'utf8')).toBe('2.0.0');

    // A plugin update: the old install is gone and the link dangles.
    const v3 = pluginSkill('3.0.0');
    fs.rmSync(v2, { recursive: true });
    installs([v3, '2026-03-01']);
    const second = send(
      'echo-args',
      { prompt: 'x', skills: ['domain-modeling'] },
      { session: `link-b-${process.pid}` }
    );
    expect(second.skillsLinked).toStrictEqual(['domain-modeling']);
    expect(fs.readFileSync(path.join(link, 'SKILL.md'), 'utf8')).toBe('3.0.0');

    const third = send(
      'echo-args',
      { prompt: 'x', skills: ['domain-modeling'] },
      { session: `link-c-${process.pid}` }
    );
    expect(third.skillsLinked).toStrictEqual([]);
  });

  it('valid: a done envelope carrying the agent-shaped YAML as text', () => {
    const r = send('valid', { prompt: 'You are `qoq-sheriff`. mode: milestone' });
    expect(r.status).toBe('done');
    expect(r.outputFormat).toBe('text');
    expect(r.rawResponse).toMatch(/```yaml\nstatus: clean\nmode: milestone/);
  });

  it.each([
    ['architect', 'You are `qoq-architect`. Read it.'],
    ['explore', 'Find the token code. You only read.'],
  ] as const)('valid: the %s return passes the validator', (role, prompt) => {
    const cwd = fileURLToPath(new URL('../../../evals/fixtures/repo', import.meta.url));
    const verdict = classify(JSON.stringify(send('valid', { prompt })), {
      role,
      mode: undefined,
      cwd,
      keep: undefined,
    });
    expect(verdict).toMatch(/^verdict: use/);
  });

  it('question: asks first, and the resumed conversation answers', () => {
    const session = `test-question-resume-${process.pid}`;
    const first = send('question', { prompt: 'axis: spec' }, { session });
    expect(first.rawResponse).toMatch(/status: question/);
    const resumed = send('question', { prompt: 'The answer: 404.' }, { session });
    expect(resumed.agyConversationId).toBe(first.agyConversationId);
    expect(resumed.rawResponse).toMatch(/status: clean/);
  });

  it('reset: the next send starts a new conversation, so a recheck is cold', () => {
    const session = `test-question-reset-${process.pid}`;
    send('question', { prompt: 'axis: spec' }, { session });
    execFileSync('node', [BRIDGE, '--session', session, 'reset'], {
      env: { ...process.env, AGY_BIN: MOCK },
    });
    const cold = send('question', { prompt: 'axis: spec' }, { session });
    expect(cold.rawResponse).toMatch(/status: question/);
  });

  it('MOCK_ROLE: only the named prompt gets the scenario', () => {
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
    expect(spec.rawResponse).toMatch(/status: clean/);
    expect(standards.rawResponse).not.toMatch(/confidence:/);
  });

  it('auth-error is AUTH_ERROR', () => {
    expect(send('auth-error', { prompt: 'x' }).errorInfo?.code).toBe('AUTH_ERROR');
  });

  it('permission is needs_permission with the requested paths', () => {
    const r = send('permission', { prompt: 'x' });
    expect(r.status).toBe('needs_permission');
    expect(r.permissionRequest?.requestedPaths).toStrictEqual(['/etc/hosts']);
  });

  it.each(['garbage-stdout', 'crash'] as const)(
    '%s ends in an error envelope, never done',
    (scenario) => {
      const r = send(scenario, { prompt: 'x' });
      expect(r.ok).toBe(false);
      expect(r.status).toBe('error');
    }
  );

  it('a missing agy binary is BINARY_NOT_FOUND', () => {
    const r = send(
      'valid',
      { prompt: 'x' },
      { session: `test-nobin-${process.pid}`, env: { AGY_BIN: path.join(tmp, 'nope') } }
    );
    expect(r.errorInfo?.code).toBe('BINARY_NOT_FOUND');
  });

  it('echo-payload writes what agy received', () => {
    const file = path.join(tmp, 'echo.jsonl');
    send('echo-payload', { prompt: 'x', addDirs: [tmp] }, { env: { MOCK_ECHO_FILE: file } });
    const [line] = fs.readFileSync(file, 'utf8').trim().split('\n');
    expect(line).toBeDefined();
    const echoed = JSON.parse(line as string) as { cwd: string; addDirs: string[] };
    expect(echoed.cwd).toBe(fs.realpathSync(tmp));
    expect(echoed.addDirs).toStrictEqual([tmp]);
  });
});

describe('agy-bridge payload errors', () => {
  const attempt = (args: string[], input = ''): IEnvelope & { exit: number | null } => {
    const session = `test-payload-${process.pid}`;
    sessions.add(session);
    const r = spawnSync('node', [BRIDGE, '--session', session, ...args], {
      input,
      env: {
        ...process.env,
        AGY_BIN: MOCK,
        MOCK_SCENARIO: 'valid',
        AGY_SKILLS_DIR: path.join(tmp, 'skills'),
        CLAUDE_CONFIG_DIR: claudeDir,
        AGY_BRAIN_DIR: path.join(tmp, 'brain'),
        HOME: path.join(tmp, 'home'),
      },
      encoding: 'utf8',
    });
    return { ...(JSON.parse(r.stdout) as IEnvelope), exit: r.status };
  };
  const badPayload = {
    exit: 1,
    ok: false,
    status: 'error',
    errorInfo: {
      code: 'BAD_PAYLOAD',
      retryable: false,
      suggestedAction: 'fix_payload',
      message: expect.stringMatching(/\S/) as unknown,
    },
  };

  it.each(['', ' \n\t '])('stdin %j is BAD_PAYLOAD', (input) => {
    expect(attempt(['send', '--stdin'], input)).toMatchObject(badPayload);
  });

  it('stdin that is not JSON is BAD_PAYLOAD', () => {
    expect(attempt(['send', '--stdin'], '{"prompt":')).toMatchObject(badPayload);
  });

  it.each(['null', '[]'])('stdin %s is BAD_PAYLOAD', (input) => {
    expect(attempt(['send', '--stdin'], input)).toMatchObject(badPayload);
  });

  it.each(['null', '[]'])('stdin %s beside --prompt is still BAD_PAYLOAD', (input) => {
    expect(attempt(['send', '--prompt', 'hi', '--stdin'], input)).toMatchObject(badPayload);
  });

  it.each(['{}', '{"prompt":"  "}'])('stdin %s, with no usable prompt, is BAD_PAYLOAD', (input) => {
    expect(attempt(['send', '--stdin'], input)).toMatchObject(badPayload);
  });

  it('--payload-file holding a valid payload is answered', () => {
    const file = path.join(tmp, 'payload.json');
    fs.writeFileSync(file, JSON.stringify({ cwd: tmp, prompt: 'x' }));
    expect(attempt(['send', '--payload-file', file])).toMatchObject({ exit: 0, status: 'done' });
  });

  it('--payload-file naming no file is BAD_PAYLOAD', () => {
    expect(attempt(['send', '--payload-file', path.join(tmp, 'absent.json')])).toMatchObject(
      badPayload
    );
  });

  it.each(['', '{"prompt":', 'null', '[]', '{"prompt":" "}'])(
    '--payload-file holding %j is BAD_PAYLOAD',
    (content) => {
      const file = path.join(tmp, 'bad-payload.json');
      fs.writeFileSync(file, content);
      expect(attempt(['send', '--payload-file', file])).toMatchObject(badPayload);
    }
  );

  it('--payload-file with no path is BAD_PAYLOAD', () => {
    expect(attempt(['send', '--payload-file'])).toMatchObject(badPayload);
  });

  it('an unknown subcommand is an error with no errorInfo', () => {
    const r = attempt(['bogus']);
    expect(r).toMatchObject({ exit: 1, status: 'error' });
    expect(r.errorInfo?.code).toBeUndefined();
  });
});
