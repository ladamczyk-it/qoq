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

import { appendFileSync } from 'node:fs';

const args = process.argv.slice(2);

if (args.includes('--version')) {
  process.stdout.write('agy mock 0.0.0\n');
  process.exit(0);
}

const prompt = args[args.indexOf('-p') + 1] ?? '';
const addDirs = args.flatMap((a, i) => (a === '--add-dir' ? [args[i + 1]] : []));
const resumed = args.includes('--conversation');
const emit = (ev) => process.stdout.write(`${JSON.stringify(ev)}\n`);
const result = (extra) =>
  emit({ event: 'result', result: { conversation_id: id, status: 'SUCCESS', ...extra } });

// Explore has no agent file: agy.md's explore prompt ends on "You only read."
// A follow-up carries only the answer, so the first call's role, axis and mode
// ride in the conversation id.
const [, rRole, rAxis, rMode] = resumed ? args[args.indexOf('--conversation') + 1].split(':') : [];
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
    '    excerpt: |',
    '      verify(token: string): ITokenPayload {',
    '        if (payload.exp <= this.now()) {',
    "          throw new TokenError('EXPIRED');",
    '  - path: src/index.ts',
    '    range: 1-1',
    '    why: the public exports',
    "    excerpt: export { TokenError, TokenService, type ITokenPayload } from './auth/TokenService.js';",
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

emit({ event: 'init', conversation_id: id });
switch (scenario) {
  case 'valid':
    result({ response: valid() });
    break;
  case 'question':
    result({ response: resumed ? valid() : question() });
    break;
  case 'malformed':
    result({ response: malformed() });
    break;
  case 'denied':
    result({ response: '', denied_actions: [{ action: 'read_file', display_name: 'ReadFile' }] });
    break;
  case 'empty':
    result({ response: '' });
    break;
  case 'auth-error':
    result({ status: 'ERROR', error: '401 unauthenticated: run agy login', response: '' });
    break;
  case 'permission':
    result({
      response: JSON.stringify({
        status: 'needs_external_read_permission',
        requestedPaths: ['/etc/hosts'],
        reason: 'the router imports a file outside the workspace',
        partialFindings: null,
      }),
    });
    break;
  case 'garbage-stdout':
    process.stdout.write('not json at all\n<<<>>>\n');
    process.exit(1);
    break;
  case 'crash':
    process.exit(137);
    break;
  case 'hang':
    setInterval(() => undefined, 1 << 30);
    break;
  case 'echo-payload':
    appendFileSync(
      process.env.MOCK_ECHO_FILE,
      `${JSON.stringify({ cwd: process.cwd(), addDirs, prompt })}\n`
    );
    result({ response: valid() });
    break;
  case 'schema':
    result({ response: 'Some prose about bugs.\n\n- item\n{"verdict":"approve","bugs":[]}\n' });
    break;
  case 'echo-args':
    result({ response: JSON.stringify({ promptHead: prompt.split('\n')[0], addDirs }) });
    break;
  default:
    result({ response: '{"ok":true}' });
}
