// The ACP transport against the fake agy's `acp` mode. Each scenario must give
// the envelope agy-bridge.test.ts pins for the IPC bridge: agy.md's verdict
// table routes on it without knowing which transport ran.

import { execFileSync, spawn, spawnSync } from 'node:child_process';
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
  transport?: string;
  rawResponse?: string;
  agyConversationId?: string;
  usage?: { total_tokens: number };
  errorInfo?: { code: string };
  deniedActions?: { action: string }[];
  permissionRequest?: { requestedPaths: string[] };
  output?: { promptHead?: string; addDirs?: string[] };
  skillsMissing?: string[];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const ACP = fileURLToPath(new URL('../../../skills/qoq/scripts/agy-acp.mjs', import.meta.url));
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

const sessions = new Set<string>();
const buildEnv = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => ({
  ...process.env,
  AGY_BIN: MOCK,
  AGY_SKILLS_DIR: path.join(tmp, 'skills'),
  CLAUDE_CONFIG_DIR: path.join(tmp, 'claude'),
  HOME: path.join(tmp, 'home'),
  ...extra,
});
const readStdoutFromError = (err: unknown): Buffer => {
  if (err && typeof err === 'object' && 'stdout' in err && Buffer.isBuffer(err.stdout)) {
    return err.stdout;
  }
  throw err;
};
const run = (
  session: string,
  command: string,
  input: string,
  extra?: Record<string, string>
): IEnvelope => {
  let out: Buffer;
  try {
    out = execFileSync('node', [ACP, '--session', session, command, '--stdin'], {
      input,
      env: buildEnv(extra),
      stdio: ['pipe', 'pipe', 'ignore'],
    });
  } catch (err) {
    out = readStdoutFromError(err); // send exits 1 on a job error but still prints the envelope
  }
  return JSON.parse(out.toString()) as IEnvelope;
};
const send = (
  scenario: string,
  payload: Record<string, unknown>,
  { session = `acp-${scenario}-${process.pid}`, env: extra }: ISendOptions = {}
): IEnvelope => {
  sessions.add(session);
  return run(session, 'send', JSON.stringify({ cwd: tmp, ...payload }), {
    MOCK_SCENARIO: scenario,
    ...extra,
  });
};

afterAll(() => {
  for (const s of sessions) {
    execFileSync('node', [ACP, '--session', s, 'close']);
  }
  for (const f of fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('agy-mock-acp-'))) {
    fs.rmSync(path.join(os.tmpdir(), f), { force: true });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('agy-acp', () => {
  it('valid: a done envelope carrying the agent-shaped YAML, marked acp', () => {
    const r = send('valid', { prompt: 'You are `qoq-sheriff`. mode: milestone' });
    expect(r.status).toBe('done');
    expect(r.transport).toBe('acp');
    expect(r.rawResponse).toMatch(/```yaml\nstatus: clean\nmode: milestone/);
    expect(r.usage?.total_tokens).toBe(42);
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

  it('denied: every permission request is rejected, and the empty answer is ACTION_DENIED', () => {
    const r = send('denied', { prompt: 'x' });
    expect(r.ok).toBe(false);
    expect(r.errorInfo?.code).toBe('ACTION_DENIED');
    expect(r.deniedActions?.map((d) => d.action)).toStrictEqual(['read_file']);
  });

  it('empty response without denial is EMPTY_RESPONSE', () => {
    expect(send('empty', { prompt: 'x' }).errorInfo?.code).toBe('EMPTY_RESPONSE');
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
      expect(r.status).toBe('error');
    }
  );

  it('hang past AGY_TIMEOUT_MS is TIMEOUT', () => {
    const r = send('hang', { prompt: 'x' }, { env: { AGY_TIMEOUT_MS: '500' } });
    expect(r.errorInfo?.code).toBe('TIMEOUT');
  });

  // A send that may never end: its process group is killed after `waitMs`.
  const sendHanging = (timeoutMs: number, waitMs: number): Promise<string> =>
    new Promise((resolve) => {
      const child = spawn(
        'node',
        [ACP, '--session', `acp-timeout${timeoutMs}-${process.pid}`, 'send', '--stdin'],
        { env: buildEnv({ MOCK_SCENARIO: 'hang', AGY_TIMEOUT_MS: '500' }), detached: true }
      );
      let out = '';
      child.stdout.on('data', (chunk: Buffer) => {
        out += chunk.toString();
      });
      const deadline = setTimeout(() => process.kill(-Number(child.pid), 'SIGKILL'), waitMs);
      child.on('close', () => {
        clearTimeout(deadline);
        resolve(out);
      });
      sessions.add(`acp-timeout${timeoutMs}-${process.pid}`);
      child.stdin.end(JSON.stringify({ cwd: tmp, prompt: 'x', timeoutMs }));
    });

  it('a negative timeoutMs falls back to AGY_TIMEOUT_MS', async () => {
    const r = JSON.parse(await sendHanging(-1, 4000)) as { errorInfo?: object };
    expect(r.errorInfo).toMatchObject({
      code: 'TIMEOUT',
      message: expect.stringContaining('500ms') as unknown,
    });
  }, 10000);

  it('timeoutMs 0 sets no timeout, whatever AGY_TIMEOUT_MS says', async () => {
    expect(await sendHanging(0, 2500)).toBe('');
  }, 10000);

  it('a missing agy binary is BINARY_NOT_FOUND', () => {
    const r = send('valid', { prompt: 'x' }, { env: { AGY_BIN: path.join(tmp, 'nope') } });
    expect(r.errorInfo?.code).toBe('BINARY_NOT_FOUND');
  });

  it('skills: slash trigger leads the prompt, real skill dir is added, unknown skill reported', () => {
    const r = send('echo-args', { prompt: 'x', skills: ['qoq', 'nope'] });
    expect(r.output?.promptHead).toBe('/qoq /nope');
    expect(r.output?.addDirs).toStrictEqual([fs.realpathSync(realSkill)]);
    expect(r.skillsMissing).toStrictEqual(['nope']);
  });

  it('prompt: a denied action is rejected, and never said to end the turn', () => {
    const file = path.join(tmp, 'echo.jsonl');
    send('echo-payload', { prompt: 'x' }, { env: { MOCK_ECHO_FILE: file } });
    const { prompt } = JSON.parse(fs.readFileSync(file, 'utf8')) as { prompt: string };
    expect(prompt).toContain('a denied action is rejected');
    expect(prompt).not.toContain('ends your turn');
  });

  it('question: the follow-up loads the same session, and replayed history stays out', () => {
    const session = `acp-question-resume-${process.pid}`;
    const first = send('question', { prompt: 'axis: spec' }, { session });
    expect(first.rawResponse).toMatch(/status: question/);
    const resumed = send('question', { prompt: 'The answer: 404.' }, { session });
    expect(resumed.agyConversationId).toBe(first.agyConversationId);
    expect(resumed.rawResponse).toMatch(/status: clean/);
    expect(resumed.rawResponse).not.toMatch(/REPLAYED HISTORY/);
  });

  it('reset: the next send starts a new session, so a recheck is cold', () => {
    const session = `acp-question-reset-${process.pid}`;
    const first = send('question', { prompt: 'axis: spec' }, { session });
    execFileSync('node', [ACP, '--session', session, 'reset']);
    const cold = send('question', { prompt: 'axis: spec' }, { session });
    expect(cold.agyConversationId).not.toBe(first.agyConversationId);
    expect(cold.rawResponse).toMatch(/status: question/);
  });

  it.each(['ls -la', 'ls', 'git diff HEAD~1'] as const)(
    'an allowlisted command (%s) is allowed once, as headless agy -p would run it',
    (command) => {
      const r = send('run-command', { prompt: 'x' }, { env: { MOCK_COMMAND: command } });
      expect(r.status).toBe('done');
      expect(r.deniedActions).toStrictEqual([]);
    }
  );

  it.each(['lsof', 'ls; rm -rf x', 'ls | sh', 'git push', 'ls > out', 'ls $(id)'] as const)(
    'non-allowlisted command (%s) is rejected and ends ACTION_DENIED',
    (command) => {
      const r = send('run-command', { prompt: 'x' }, { env: { MOCK_COMMAND: command } });
      expect(r.errorInfo?.code).toBe('ACTION_DENIED');
    }
  );
});

describe('agy-acp session choice', () => {
  const stateFile = (session: string): string => `/tmp/claude-agy-acp-${session}.json`;

  // The default session's file is a real path: put back what was there.
  const restorer = (file: string): (() => void) => {
    if (!fs.existsSync(file)) {
      return () => fs.rmSync(file, { force: true });
    }
    const saved = fs.readFileSync(file);
    return () => fs.writeFileSync(file, saved);
  };

  it('close without --session removes the default session only', () => {
    const other = stateFile(`acp-other-${process.pid}`);
    const own = stateFile('default');
    const restore = restorer(own);
    try {
      fs.writeFileSync(own, '{"sessionId":"a"}');
      fs.writeFileSync(other, '{"sessionId":"b"}');
      const out = execFileSync('node', [ACP, 'close'], { input: '', env: buildEnv() });
      expect(JSON.parse(out.toString())).toMatchObject({ command: 'close', status: 'closed' });
      expect(fs.existsSync(own)).toBe(false);
      expect(fs.existsSync(other)).toBe(true);
    } finally {
      fs.rmSync(other, { force: true });
      restore();
    }
  });
});

describe('agy-acp payload errors', () => {
  const attempt = (args: string[], input = ''): IEnvelope & { exit: number | null } => {
    const session = `acp-payload-${process.pid}`;
    sessions.add(session);
    const r = spawnSync('node', [ACP, '--session', session, ...args], {
      input,
      env: buildEnv({ MOCK_SCENARIO: 'valid' }),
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

  it.each(['{}', '{"prompt":"  "}'])('stdin %s, with no usable prompt, is BAD_PAYLOAD', (input) => {
    expect(attempt(['send', '--stdin'], input)).toMatchObject(badPayload);
  });

  it.each(['', 'not json'])(
    '--payload-file <valid> answers as stdin does, ignoring stdin %j',
    (input) => {
      const file = path.join(tmp, 'payload.json');
      const payload = JSON.stringify({
        cwd: tmp,
        prompt: 'You are `qoq-sheriff`. mode: milestone',
      });
      fs.writeFileSync(file, payload);
      const piped = attempt(['send', '--stdin'], payload);
      attempt(['reset']);
      const filed = attempt(['send', '--payload-file', file], input);
      expect(filed).toMatchObject({ exit: 0, status: 'done' });
      expect(filed).toStrictEqual({
        ...piped,
        jobId: expect.any(String) as unknown,
        agyConversationId: expect.any(String) as unknown,
      });
    }
  );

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
