// node --test skills/qoq/scripts/agy-validate.node-test.mjs
//
// Two contracts. The drift check: each agent file's **What you return** block
// must pass this validator and name exactly the keys it requires, so an edit to
// either side fails here instead of turning every agy return into a fallback
// (or a malformed one into a pass). And the table: every envelope shape
// references/agy.md routes lands on its row.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { checkYaml, classify, lastYamlBlock, REQUIRED, ROLES, yamlSlip } from './agy-validate.mjs';

const SCRIPT = new URL('agy-validate.mjs', import.meta.url).pathname;
const agentBlock = (agent) => {
  const text = readFileSync(new URL(`../agents/qoq-${agent}.md`, import.meta.url), 'utf8');
  return lastYamlBlock(text.slice(text.indexOf('## What you return')));
};

const keysAt = (yaml, indent) =>
  [...yaml.matchAll(new RegExp(`^${indent}([a-z_]+):`, 'gm'))].map((m) => m[1]);

test("drift: each agent file's return example passes its own role", () => {
  assert.equal(checkYaml(agentBlock('sheriff'), 'sheriff', 'milestone'), null);
  assert.equal(checkYaml(agentBlock('reviewer'), 'review-spec', 'milestone'), null);
});

test('drift: the required keys are exactly the ones the agent files list', () => {
  for (const agent of ['sheriff', 'reviewer']) {
    const yaml = agentBlock(agent);
    assert.deepEqual(keysAt(yaml, ''), REQUIRED.TOP[agent], `${agent} top level`);
    const finding = ['id', ...keysAt(yaml, '    ')];
    assert.deepEqual(finding, REQUIRED.FINDING[agent], `${agent} finding`);
  }
});

test('drift: every category and confidence the validator allows is named in the agent file', () => {
  const sheriff = readFileSync(new URL('../agents/qoq-sheriff.md', import.meta.url), 'utf8');
  const reviewer = readFileSync(new URL('../agents/qoq-reviewer.md', import.meta.url), 'utf8');
  for (const [role, text] of [
    ['sheriff', sheriff],
    ['review-spec', reviewer],
    ['review-standards', reviewer],
  ]) {
    for (const value of [
      ...ROLES[role].category,
      ...ROLES[role].confidence,
      ...ROLES[role].severity,
    ]) {
      assert.ok(text.includes(`\`${value}\``), `${role}: \`${value}\` not in the agent file`);
    }
  }
});

const sheriffYaml = (findings = 'findings: []', extra = '') =>
  [
    `status: ${findings === 'findings: []' ? 'clean' : 'findings'}`,
    'mode: milestone',
    'intent_judged: true',
    findings,
    'resolved: []',
    'surviving: []',
    'skipped_covered: []',
    'question: null',
    extra,
  ].join('\n');

const finding = (over = {}) => {
  const f = {
    id: 'S1',
    severity: 'high',
    confidence: 'confirmed',
    category: 'authz',
    locations: "[{ file: src/a.ts, range: 1-2, anchor: 'x', ticket: null }]",
    reason: 'r',
    exploit: 'e',
    question: 'null',
    ...over,
  };
  return [
    'findings:',
    ...Object.entries(f)
      .filter(([, v]) => v !== undefined)
      .map(([k, v], i) => `${i === 0 ? '  - ' : '    '}${k}: ${v}`),
  ].join('\n');
};

const done = (yaml, extra = {}) =>
  JSON.stringify({
    ok: true,
    status: 'done',
    rawResponse: `prose\n\n\`\`\`yaml\n${yaml}\n\`\`\`\n`,
    agyConversationId: 'c1',
    usage: { total_tokens: 41000 },
    ...extra,
  });

const verdict = (stdout, opts = {}) =>
  classify(stdout, { role: 'sheriff', mode: 'milestone', ...opts })
    .match(/^verdict: (\w+)\ncode: (\S+)/)
    .slice(1);

test('a valid return is used, with its block after the separator', () => {
  const text = classify(done(sheriffYaml(finding())), { role: 'sheriff', mode: 'milestone' });
  assert.match(text, /^verdict: use\ncode: OK/);
  assert.match(text, /tokens: 41000/);
  assert.match(text, /---\nstatus: findings/);
});

test('malformed: one follow-up, then the fallback', () => {
  const missing = done(sheriffYaml(finding({ confidence: undefined })));
  assert.deepEqual(verdict(missing), ['followup', 'MALFORMED']);
  assert.match(classify(missing, { role: 'sheriff' }), /S1 is missing confidence/);
  assert.deepEqual(verdict(missing, { followup: true }), ['fallback', 'MALFORMED']);
});

test('a sheriff snapshot or diff that claims to judge intent is malformed', () => {
  for (const mode of ['snapshot', 'diff']) {
    const claims = done(sheriffYaml().replace('mode: milestone', `mode: ${mode}`));
    assert.deepEqual(verdict(claims, { mode }), ['followup', 'MALFORMED']);
    assert.match(classify(claims, { role: 'sheriff', mode }), /intent_judged is true in mode/);
    const honest = claims.replace('intent_judged: true', 'intent_judged: false');
    assert.deepEqual(verdict(honest, { mode }), ['use', 'OK']);
  }
});

test('a finding about file:// URLs is not a linked location', () => {
  const about = done(
    sheriffYaml(finding({ reason: "'allows non-HTTP schemes like file:// and [x](/y)'" }))
  );
  assert.deepEqual(verdict(about), ['use', 'OK']);
});

test('malformed: wrong enums, wrong ids, links, wrong mode or axis, no block', () => {
  for (const bad of [
    done(sheriffYaml(finding({ category: 'sqli' }))),
    done(sheriffYaml(finding({ id: 'R1' }))),
    done(sheriffYaml(finding({ locations: '[{ file: "[a](file:///x/a.ts#L1)", anchor: x }]' }))),
    done(sheriffYaml().replace('status: clean', 'status: findings')),
    done(sheriffYaml().replace('mode: milestone', 'mode: snapshot')),
    JSON.stringify({ ok: true, status: 'done', rawResponse: 'all good, nothing found' }),
  ]) {
    assert.deepEqual(verdict(bad), ['followup', 'MALFORMED']);
  }
  const spec = done(
    `${sheriffYaml().replace('mode: milestone', 'axis: standards\nmode: milestone')}\ncoverage: []\nsecurity_noticed: []`
  );
  assert.deepEqual(verdict(spec, { role: 'review-spec' }), ['followup', 'MALFORMED']);
});

test('a standards finding is never high', () => {
  const yaml = [
    'status: findings',
    'axis: standards',
    'mode: milestone',
    'intent_judged: true',
    finding({
      id: 'RS1',
      severity: 'high',
      confidence: 'judgment',
      category: 'maintainability',
      exploit: undefined,
      plan_ref: 'x',
      evidence: 'y',
    }),
    'coverage: []',
    'resolved: []',
    'surviving: []',
    'skipped_covered: []',
    'security_noticed: []',
    'question: null',
  ].join('\n');
  assert.deepEqual(verdict(done(yaml), { role: 'review-standards' }), ['followup', 'MALFORMED']);
  assert.deepEqual(
    verdict(done(yaml.replace('severity: high', 'severity: low')), { role: 'review-standards' }),
    ['use', 'OK']
  );
});

test('question: ask with its text; asked again after the answer is the fallback', () => {
  const asks = done(
    sheriffYaml()
      .replace('status: clean', 'status: question')
      .replace('question: null', 'question: Is it public?')
  );
  const text = classify(asks, { role: 'sheriff', mode: 'milestone' });
  assert.match(text, /^verdict: ask/);
  assert.match(text, /---\nIs it public\?$/);
  assert.deepEqual(verdict(asks, { followup: true }), ['fallback', 'QUESTION']);
});

test('the error rows', () => {
  const err = (code, extra = {}) =>
    JSON.stringify({ ok: false, status: 'error', errorInfo: { code, message: code }, ...extra });
  assert.deepEqual(verdict(err('ACTION_DENIED', { deniedActions: [{ action: 'read_file' }] })), [
    'followup',
    'ACTION_DENIED',
  ]);
  assert.deepEqual(verdict(err('ACTION_DENIED'), { followup: true }), [
    'fallback',
    'ACTION_DENIED',
  ]);
  for (const code of [
    'EMPTY_RESPONSE',
    'TIMEOUT',
    'NETWORK_ERROR',
    'RATE_LIMIT',
    'API_ERROR',
    'TOKEN_LIMIT_EXCEEDED',
    'INVALID_CWD',
    'AGY_ERROR',
  ]) {
    assert.deepEqual(verdict(err(code)), ['fallback', code]);
  }
  for (const code of ['AUTH_ERROR', 'BINARY_NOT_FOUND']) {
    assert.deepEqual(verdict(err(code)), ['downgrade', code]);
  }
  assert.deepEqual(verdict(err('MYSTERY')), ['fallback', 'UNKNOWN:MYSTERY']);
});

test("the bridge's own failures downgrade the run; odd statuses fall back", () => {
  for (const stdout of ['', 'not json', 'null']) {
    assert.deepEqual(verdict(stdout), ['downgrade', 'BRIDGE_FAILURE']);
  }
  assert.deepEqual(
    verdict(JSON.stringify({ ok: false, status: 'error', error: 'connect ECONNREFUSED' })),
    ['downgrade', 'BRIDGE_FAILURE']
  );
  assert.deepEqual(
    verdict(JSON.stringify({ ok: true, status: 'cancelled', cancelReason: 'caller_disconnected' })),
    ['fallback', 'CANCELLED']
  );
  assert.deepEqual(verdict(JSON.stringify({ ok: true, status: 'running' })), [
    'fallback',
    'UNKNOWN:running',
  ]);
});

test('permission: the paths to put to the user; asked again is the fallback', () => {
  const asks = JSON.stringify({
    ok: true,
    status: 'needs_permission',
    permissionRequest: { requestedPaths: ['/etc/hosts'], reason: 'r' },
  });
  assert.match(
    classify(asks, { role: 'sheriff' }),
    /^verdict: permission[\s\S]*---\n\/etc\/hosts$/
  );
  assert.deepEqual(verdict(asks, { followup: true }), ['fallback', 'NEEDS_PERMISSION']);
});

test('the CLI reads stdin, and a bad role is a fallback, not a crash', () => {
  const run = (args, input) =>
    spawnSync(process.execPath, [SCRIPT, ...args], { input, encoding: 'utf8' });
  assert.match(
    run(['--role', 'sheriff', '--mode', 'milestone'], done(sheriffYaml())).stdout,
    /^verdict: use/
  );
  assert.match(run(['--role', 'nope'], '').stdout, /^verdict: fallback\ncode: USAGE/);
  assert.equal(run(['--role', 'sheriff'], '').status, 0);
});

test("drift: the architect's sections are the ones its agent file returns, in order", () => {
  const text = readFileSync(new URL('../agents/qoq-architect.md', import.meta.url), 'utf8');
  const block = text.slice(text.indexOf('## What you return'));
  const at = ROLES.architect.sections.map((name) => block.indexOf(`**${name}**`));
  assert.ok(!at.includes(-1), `a section isn't named: ${at}`);
  assert.deepEqual(
    at,
    [...at].sort((a, b) => a - b)
  );
});

const prose = (rawResponse) =>
  JSON.stringify({ ok: true, status: 'done', rawResponse, agyConversationId: 'c2' });
const proposal = [
  'codebase-design: not loaded',
  '## Contracts',
  '`getOrder(id, ownerId): Order | null`',
  '**Integration surface** — `src/orders/route.ts:12`',
  'Risks:',
  '- `src/orders/db.ts:40` has no owner scope',
  '## Unknowns',
  '- Which statuses can an order be in?',
].join('\n');

test('architect: four sections in order are used whole; a missing or reordered one is malformed', () => {
  const text = classify(prose(proposal), { role: 'architect' });
  assert.match(text, /^verdict: use\ncode: OK/);
  assert.match(text, /---\ncodebase-design: not loaded\n## Contracts/);
  const noRisks = proposal.replace('Risks:', 'Hazards:');
  assert.deepEqual(verdict(prose(noRisks), { role: 'architect', mode: undefined }), [
    'followup',
    'MALFORMED',
  ]);
  assert.match(
    classify(prose(noRisks), { role: 'architect' }),
    /reason: no Risks section after Integration/
  );
  const noContracts = proposal.replace('## Contracts', '## Agreements');
  assert.match(
    classify(prose(noContracts), { role: 'architect' }),
    /reason: no Contracts section\n/
  );
  const reordered = `## Unknowns\n- q\n${proposal.replace('## Unknowns\n- Which statuses can an order be in?', '')}`;
  assert.deepEqual(verdict(prose(reordered), { role: 'architect', mode: undefined }), [
    'followup',
    'MALFORMED',
  ]);
  const linked = proposal.replace(
    '`src/orders/route.ts:12`',
    '[route](file:///r/src/orders/route.ts#L12)'
  );
  assert.match(classify(prose(linked), { role: 'architect' }), /a location is a link/);
});

const FIXTURE = new URL('../../../evals/fixtures/repo', import.meta.url).pathname;
const pack = (located) =>
  done(
    [
      'located:',
      ...located,
      'conventions: failures throw TokenError (src/auth/TokenService.ts:8-12)',
      'tests: none',
    ].join('\n')
  );
const item = (path, range, excerpt) => [
  `  - path: ${path}`,
  `    range: ${range}`,
  '    why: w',
  ...(excerpt.includes('\n')
    ? ['    excerpt: |', ...excerpt.split('\n').map((line) => `      ${line}`)]
    : [`    excerpt: ${excerpt}`]),
];
const explore = (stdout, followup = false) =>
  verdict(stdout, { role: 'explore', mode: undefined, cwd: FIXTURE, followup });

test('explore: a pack whose excerpts are in their files at their ranges is used', () => {
  const good = pack([
    ...item(
      'src/auth/TokenService.ts',
      '30-48',
      "verify(token: string): ITokenPayload {\n  throw new TokenError('EXPIRED');"
    ),
    ...item(
      'src/index.ts',
      '1-1',
      "export { TokenError, TokenService, type ITokenPayload } from './auth/TokenService.js';"
    ),
  ]);
  assert.deepEqual(explore(good), ['use', 'OK']);
  assert.deepEqual(explore(pack([])), ['use', 'OK']);
});

test('explore: an excerpt not in its range, a bad path, or a missing key is malformed', () => {
  for (const bad of [
    pack(item('src/auth/TokenService.ts', '1-10', "throw new TokenError('EXPIRED');")),
    pack(item('src/auth/TokenService.ts', '30-48', 'return null;')),
    pack(item('src/auth/TokenService.ts', '30-999', 'verify(token: string): ITokenPayload {')),
    pack(item('src/nope.ts', '1-1', 'x')),
    pack(item('/etc/hosts', '1-1', 'x')),
    pack(item('../outside.ts', '1-1', 'x')),
    done('located: []\ntests: none'),
  ]) {
    assert.deepEqual(explore(bad), ['followup', 'MALFORMED']);
  }
  assert.deepEqual(explore(pack(item('src/nope.ts', '1-1', 'x')), true), ['fallback', 'MALFORMED']);
  const noCwd = classify(pack([]), { role: 'explore' });
  assert.match(noCwd, /no --cwd/);
});

test("a YAML slip a parser refuses is a follow-up, and the agents' own examples have none", () => {
  // The three slips agy made in the parity runs, and two lines that are fine.
  assert.match(
    yamlSlip('    exploit: a caller sends Authorization: Bearer <x> to /api'),
    /line 1 isn't valid YAML/
  );
  assert.match(
    yamlSlip("    evidence: src/x.ts:9 responds 200 with { total: '$0.00' } instead of 404"),
    /isn't valid YAML/
  );
  assert.match(
    yamlSlip("    evidence: 'asserts `expect(loadOrder(\\'nope\\')).toBeNull()`'"),
    /isn't valid YAML/
  );
  assert.equal(
    yamlSlip(
      "    plan_ref: 'Contracts: lookups throw NotFound'\nstatus: findings # clean | findings"
    ),
    null
  );
  assert.equal(yamlSlip('    reason: src/orders/load.ts:5 returns null'), null);
  // A literal backslash before a doubled quote is valid YAML (Neon, packages/cli).
  assert.equal(
    yamlSlip("          anchor: '? `[f(''${P.replaceAll(''\\\\'', ''\\\\\\\\'')}'')]`',"),
    null
  );
  for (const agent of ['qoq-sheriff', 'qoq-reviewer']) {
    const file = readFileSync(new URL(`../agents/${agent}.md`, import.meta.url), 'utf8');
    assert.equal(yamlSlip(lastYamlBlock(file)), null, agent);
  }
});
