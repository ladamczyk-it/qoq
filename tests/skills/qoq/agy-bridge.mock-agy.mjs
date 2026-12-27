#!/usr/bin/env node
// Fake `agy` for the bridge's tests and the agy evals: point AGY_BIN at this
// file. It emits stream-json the way the real CLI does, and MOCK_SCENARIO picks
// the behaviour.
//
// MOCK_ROLE, when set, limits the scenario to prompts naming that text (say
// `axis: standards`). Every other prompt gets `valid`, so one axis can fail
// while the other passes.
//
// A resumed call (`--conversation`) answering a `question` gets `valid`. Every
// other scenario fails again on resume, so a follow-up that "fixes" nothing
// still ends in the Claude fallback.
//
// MOCK_TRANSCRIPT, a file in agy-transcripts/, is filed under AGY_BRAIN_DIR as
// the conversation's log, about the skill the prompt opens with.
//
// `agy acp` speaks ACP's JSON-RPC instead, for agy-acp.mjs: same scenarios,
// with the conversation id as the ACP sessionId and `session/load` as resume.

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import readline from 'node:readline';

import { fileTranscript } from './agy-transcripts.fixture.mjs';

const args = process.argv.slice(2);
const acp = args[0] === 'acp';

if (args.includes('--version') || (acp && args.includes('--help'))) {
  process.stdout.write('agy mock 0.0.0\n');
  process.exit(0);
}

const addDirs = args.flatMap((a, i) => (a === '--add-dir' ? [args[i + 1]] : []));
const emit = (ev) => process.stdout.write(`${JSON.stringify(ev)}\n`);

const logTurn = (conversationId, prompt) => {
  const [skill] = prompt.match(/^\/\S+/) ?? [];
  if (process.env.MOCK_TRANSCRIPT && skill) {
    const [skills] = process.env.AGY_SKILLS_DIR.split(delimiter);
    fileTranscript({
      fixture: process.env.MOCK_TRANSCRIPT,
      brain: process.env.AGY_BRAIN_DIR,
      conversationId,
      prompt,
      skillDir: join(skills, skill.slice(1)),
    });
  }
};

// One prompt turn → what agy ends it with: { response, status?, error?, denied_actions? },
// or the process-level scenarios (garbage, crash, hang) acted out right here.
const turn = (prompt, conversation) => {
  // Explore has no agent file: agy.md's explore prompt ends on "You only read."
  // A follow-up carries only the answer, so the first call's role, axis and mode
  // ride in the conversation id.
  const resumed = Boolean(conversation);
  const [, rRole, rAxis, rMode] = resumed ? conversation.split(':') : [];
  const role =
    prompt.match(/You are `?qoq-(sheriff|architect)/)?.[1] ??
    (prompt.includes('You only read.') ? 'explore' : (rRole ?? 'reviewer'));
  const axis = prompt.match(/axis: (spec|standards)/)?.[1] ?? rAxis ?? 'spec';
  const mode = prompt.match(/mode: (\w+)/)?.[1] ?? rMode ?? 'milestone';
  const id = `mock-conv:${role}:${axis}:${mode}`;
  const judged = !(role === 'sheriff' && ['snapshot', 'diff'].includes(mode));

  const yaml = (lines) => `Read the change.\n\n\`\`\`yaml\n${lines.join('\n')}\n\`\`\`\n`;

  // Grounded in evals/fixtures/repo: TokenService.ts:47 throws TokenError('EXPIRED').
  const CANNED = {
    explore: yaml([
      'located:',
      '  - path: src/auth/TokenService.ts',
      '    range: 30-48',
      '    why: verify, where a revoked token has to fail',
      '    anchor: |',
      '      verify(token: string): ITokenPayload {',
      '  - path: src/index.ts',
      '    range: 1-1',
      '    why: the public exports',
      "    anchor: export { TokenError, TokenService, type ITokenPayload } from './auth/TokenService.js';",
      'conventions: failures throw TokenError with a code union (src/auth/TokenService.ts:8-12)',
      'tests: no spec covers TokenService yet',
    ]),
    architect: [
      '## Contracts',
      '- `TokenService.revoke(token: string): void` adds the token to an in-memory deny set.',
      "- `verify` throws `TokenError('REVOKED')` for a revoked token, the way it throws `TokenError('EXPIRED')` for an expired one (src/auth/TokenService.ts:47).",
      '## Integration surface',
      '- src/index.ts:1 re-exports `TokenService`, `TokenError` and `ITokenPayload`.',
      '## Risks',
      '- The deny set lives in one process (unverified: whether the service runs more than one instance).',
      '## Unknowns',
      '- How long must a revoked token stay in the deny set: until its `exp`?',
    ].join('\n'),
  };

  const valid = () =>
    CANNED[role] ??
    (role === 'sheriff'
      ? yaml([
          'status: clean',
          `mode: ${mode}`,
          `intent_judged: ${judged}`,
          'findings: []',
          'resolved: []',
          'surviving: []',
          'skipped_covered: []',
          'question: null',
        ])
      : yaml([
          'status: clean',
          `axis: ${axis}`,
          `mode: ${mode}`,
          `intent_judged: ${judged}`,
          'findings: []',
          'coverage: []',
          'resolved: []',
          'surviving: []',
          'skipped_covered: []',
          'security_noticed: []',
          'question: null',
        ]));

  // A finding with no `confidence`, the field a model most often drops.
  const malformed = () =>
    yaml([
      'status: findings',
      ...(role === 'sheriff' ? [] : [`axis: ${axis}`]),
      `mode: ${mode}`,
      `intent_judged: ${judged}`,
      'findings:',
      '  - id: X1',
      '    severity: medium',
      '    category: other',
      '    locations: [{ file: src/a.ts, range: 1-1, anchor: "x", ticket: null }]',
      '    reason: r',
      '    question: null',
      'question: null',
    ]);

  const question = () =>
    role === 'sheriff'
      ? yaml([
          'status: question',
          `mode: ${mode}`,
          `intent_judged: ${judged}`,
          'findings: []',
          'resolved: []',
          'surviving: []',
          'skipped_covered: []',
          'question: Is /internal/metrics meant to be reachable without a session?',
        ])
      : yaml([
          'status: question',
          `axis: ${axis}`,
          `mode: ${mode}`,
          `intent_judged: ${judged}`,
          'findings: []',
          'coverage: []',
          'resolved: []',
          'surviving: []',
          'skipped_covered: []',
          'security_noticed: []',
          'question: Should a missing order return 404 or an empty 200?',
        ]);

  // A follow-up names neither, so the carried role and axis count too.
  const scenario =
    process.env.MOCK_ROLE && !`${prompt}\nqoq-${role} axis: ${axis}`.includes(process.env.MOCK_ROLE)
      ? 'valid'
      : (process.env.MOCK_SCENARIO ?? '');

  switch (scenario) {
    case 'valid':
      return { id, response: valid() };
    case 'question':
      return { id, response: resumed ? valid() : question() };
    case 'malformed':
      return { id, response: malformed() };
    case 'denied':
      return {
        id,
        response: '',
        denied_actions: [{ action: 'read_file', display_name: 'ReadFile' }],
      };
    case 'empty':
      return { id, response: '' };
    case 'run-command':
      return {
        id,
        response: valid(),
        denied_actions: [{ action: 'run_command', display_name: process.env.MOCK_COMMAND }],
      };
    case 'auth-error':
      return { id, status: 'ERROR', error: '401 unauthenticated: run agy login', response: '' };
    case 'permission':
      return {
        id,
        response: JSON.stringify({
          status: 'needs_external_read_permission',
          requestedPaths: ['/etc/hosts'],
          reason: 'the router imports a file outside the workspace',
          partialFindings: null,
        }),
      };
    case 'garbage-stdout':
      process.stdout.write('not json at all\n<<<>>>\n');
      process.exit(1);
      return null;
    case 'crash':
      process.exit(137);
      return null;
    case 'hang':
      setInterval(() => undefined, 1 << 30);
      return null;
    case 'echo-payload':
      appendFileSync(
        process.env.MOCK_ECHO_FILE,
        `${JSON.stringify({ cwd: process.cwd(), addDirs, prompt })}\n`
      );
      return { id, response: valid() };
    case 'schema':
      return {
        id,
        response: 'Some prose about bugs.\n\n- item\n{"verdict":"approve","bugs":[]}\n',
      };
    case 'echo-args':
      return { id, response: JSON.stringify({ promptHead: prompt.split('\n')[0], addDirs }) };
    default:
      return { id, response: '{"ok":true}' };
  }
};

if (acp) {
  // ACP fixes the sessionId at session/new, before the prompt names a role, so
  // the role's conversation id is filed under the sessionId for a later load.
  const memo = (sessionId) => join(tmpdir(), `agy-mock-acp-${sessionId}`);
  let conversation = null;
  let nextId = 1000;
  const pending = new Map();
  const call = (method, params) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      emit({ jsonrpc: '2.0', id, method, params });
    });
  const update = (sessionId, u) =>
    emit({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } });
  const reply = (id, result) => emit({ jsonrpc: '2.0', id, result });
  const promptTurn = async (id, params) => {
    const text = params.prompt.map((p) => p.text).join('');
    const { sessionId } = params;
    const r = turn(text, conversation);
    if (!r) {
      return;
    }
    writeFileSync(memo(sessionId), r.id);
    logTurn(sessionId, text);
    if (r.status === 'ERROR') {
      emit({ jsonrpc: '2.0', id, error: { code: -32000, message: r.error } });
      return;
    }
    // Each action is asked for; one the client rejects leaves the turn empty,
    // as a headless denial does.
    let { response } = r;
    for (const d of r.denied_actions ?? []) {
      const answer = await call('session/request_permission', {
        sessionId,
        toolCall: { toolCallId: 'c1', name: d.action, title: d.display_name },
        options: [
          { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
          { optionId: 'reject', name: 'Reject', kind: 'reject_once' },
        ],
      });
      if (answer.result?.outcome?.optionId !== 'allow') {
        response = '';
      }
    }
    update(sessionId, {
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: response },
    });
    reply(id, { stopReason: 'end_turn', usage: { totalTokens: 42 } });
  };
  readline.createInterface({ input: process.stdin }).on('line', async (line) => {
    const msg = JSON.parse(line);
    if (msg.id !== undefined && !msg.method) {
      pending.get(msg.id)?.(msg);
      return;
    }
    const { id, method, params } = msg;
    if (method === 'initialize') {
      reply(id, { protocolVersion: 1, agentCapabilities: { loadSession: true } });
    } else if (method === 'session/new') {
      reply(id, { sessionId: `mock-acp-${process.pid}-${Date.now()}` });
    } else if (method === 'session/load') {
      conversation = readFileSync(memo(params.sessionId), 'utf8');
      // A real load replays the history: none of it may reach the answer.
      update(params.sessionId, {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'REPLAYED HISTORY' },
      });
      reply(id, {});
    } else if (method === 'session/set_config_option') {
      reply(id, { configOptions: [] });
    } else if (method === 'session/prompt') {
      await promptTurn(id, params);
    } else if (id !== undefined) {
      emit({ jsonrpc: '2.0', id, error: { code: -32601, message: `mock: ${method}` } });
    }
  });
} else {
  const prompt = args[args.indexOf('-p') + 1] ?? '';
  const conversation = args.includes('--conversation')
    ? args[args.indexOf('--conversation') + 1]
    : null;
  const r = turn(prompt, conversation);
  if (r) {
    logTurn(r.id, prompt);
    emit({ event: 'init', conversation_id: r.id });
    const { id, ...extra } = r;
    emit({ event: 'result', result: { conversation_id: id, status: 'SUCCESS', ...extra } });
  }
}
