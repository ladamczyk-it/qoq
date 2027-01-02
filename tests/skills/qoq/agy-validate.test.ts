// Two contracts. The drift check: each agent file's **What you return** block
// must pass this validator and name exactly the keys it requires, so an edit to
// either side fails here instead of turning every agy return into a fallback
// (or a malformed one into a pass). And the table: every envelope shape
// references/agy.md routes lands on its row.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  checkYaml,
  classify,
  lastYamlBlock,
  REQUIRED,
  ROLES,
  yamlSlip,
} from '../../../skills/qoq/scripts/agy-validate.mjs';

interface IVerdictOptions {
  role?: string;
  mode?: string | undefined;
  followup?: boolean;
}

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/agy-validate.mjs', import.meta.url)
);
const FIXTURE = fileURLToPath(new URL('../../../evals/fixtures/repo', import.meta.url));
const SERVICE = 'src/auth/TokenService.ts';
const EXPORTS =
  "export { TokenError, TokenService, type ITokenPayload } from './auth/TokenService.js';";
const verifyLine = 'verify(token: string): ITokenPayload {';

const readAgent = (agent: string): string =>
  readFileSync(new URL(`../../../skills/qoq/agents/qoq-${agent}.md`, import.meta.url), 'utf8');

const runClassify = (
  stdout: string,
  opts: {
    role: string;
    mode?: string | undefined;
    followup?: boolean;
    cwd?: string | undefined;
    keep?: string | undefined;
  }
): string =>
  classify(stdout, { mode: undefined, cwd: undefined, keep: undefined, ...opts }) as string;

const agentBlock = (agent: string): string => {
  const text = readAgent(agent);
  return lastYamlBlock(text.slice(text.indexOf('## What you return'))) ?? '';
};

const keysAt = (yaml: string, indent: string): string[] =>
  [...yaml.matchAll(new RegExp(`^${indent}([a-z_]+):`, 'gm'))]
    .map((m) => m[1])
    .filter((key): key is string => key !== undefined);

const sheriffYaml = (findings = 'findings: []', extra = ''): string =>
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

const finding = (over: Record<string, string | undefined> = {}): string => {
  const f: Record<string, string | undefined> = {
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
      .filter((entry): entry is [string, string] => entry[1] !== undefined)
      .map(([k, v], i) => `${i === 0 ? '  - ' : '    '}${k}: ${v}`),
  ].join('\n');
};

const done = (yaml: string, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({
    ok: true,
    status: 'done',
    rawResponse: `prose\n\n\`\`\`yaml\n${yaml}\n\`\`\`\n`,
    agyConversationId: 'c1',
    usage: { total_tokens: 41000 },
    ...extra,
  });

const verdict = (stdout: string, opts: IVerdictOptions = {}): string[] => {
  const match = /^verdict: (\w+)\ncode: (\S+)/.exec(
    runClassify(stdout, { role: 'sheriff', mode: 'milestone', ...opts })
  );
  return match ? match.slice(1) : [];
};

const reviewYaml = (axis: string): string =>
  `${sheriffYaml()}\naxis: ${axis}\ncoverage: []\nsecurity_noticed: []`;

const prose = (rawResponse: string): string =>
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

const pack = (located: string[]): string =>
  done(
    [
      'located:',
      ...located,
      'conventions: failures throw TokenError (src/auth/TokenService.ts:8-12)',
      'tests: none',
    ].join('\n')
  );

const item = (filePath: string, range: string, anchor: string): string[] => [
  `  - path: ${filePath}`,
  `    range: ${range}`,
  '    why: w',
  '    anchor: |',
  `      ${anchor}`,
];

const explore = (stdout: string, followup = false, keep: string | undefined = undefined): string =>
  runClassify(stdout, { role: 'explore', cwd: FIXTURE, followup, keep });

const code = (output: string): (string | undefined)[] =>
  output.split('\n', 2).map((line) => line.split(': ')[1]);

const good = item('src/index.ts', '1-1', EXPORTS);

describe('agy-validate test advisor', () => {
  it('drift: the test advisor example passes, with the keys its agent file shows', () => {
    const yaml = agentBlock('test-advisor');
    expect(checkYaml(yaml, 'test-advisor', undefined)).toBeNull();
    expect(keysAt(yaml, '')).toStrictEqual(REQUIRED.TOP['test-advisor']);
    expect(['id', ...keysAt(yaml, '    ')]).toStrictEqual(REQUIRED.CASE);
  });

  it('uses a test advisor return with no cases', () => {
    expect(
      verdict(done('status: none\ncases: []\nnotes: []'), { role: 'test-advisor' })
    ).toStrictEqual(['use', 'OK']);
  });

  it.each([
    ['no cases key', 'status: none\nnotes: []'],
    ['no notes key', 'status: none\ncases: []'],
    ['suggested with none listed', 'status: suggested\nnotes: []\ncases: []'],
    [
      'none with a case listed',
      'status: none\nnotes: []\ncases:\n  - id: C1\n    source: AC-1\n    input: a\n    expect: b\n    risk: c',
    ],
    [
      'a case with no risk',
      'status: suggested\nnotes: []\ncases:\n  - id: C1\n    source: AC-1\n    input: a\n    expect: b',
    ],
    [
      'a case with an empty risk',
      "status: suggested\nnotes: []\ncases:\n  - id: C1\n    source: AC-1\n    input: a\n    expect: b\n    risk: ''",
    ],
    [
      'a finding id',
      'status: suggested\nnotes: []\ncases:\n  - id: S1\n    source: AC-1\n    input: a\n    expect: b\n    risk: c',
    ],
  ])('sends a test advisor return back for %s', (_label, yaml) => {
    expect(verdict(done(yaml), { role: 'test-advisor' })).toStrictEqual(['followup', 'MALFORMED']);
  });
});

describe('agy-validate', () => {
  it("drift: each agent file's return example passes its own role", () => {
    expect(checkYaml(agentBlock('sheriff'), 'sheriff', 'milestone')).toBeNull();
    expect(checkYaml(agentBlock('reviewer'), 'review-spec', 'milestone')).toBeNull();
  });

  it.each(['sheriff', 'reviewer'] as const)(
    'drift: required keys match the %s agent file',
    (agent) => {
      const yaml = agentBlock(agent);
      expect(keysAt(yaml, ''), `${agent} top level`).toStrictEqual(REQUIRED.TOP[agent]);
      const foundKeys = ['id', ...keysAt(yaml, '    ')];
      expect(foundKeys, `${agent} finding`).toStrictEqual(REQUIRED.FINDING[agent]);
    }
  );

  it.each([
    ['sheriff', 'sheriff'],
    ['review-spec', 'reviewer'],
    ['review-standards', 'reviewer'],
  ] as const)(
    'drift: every allowed %s category, confidence, and severity is named in the agent file',
    (role, agent) => {
      const text = readAgent(agent);
      const spec = ROLES[role];
      for (const value of [...spec.category, ...spec.confidence, ...spec.severity]) {
        expect(text.includes(`\`${value}\``), `${role}: \`${value}\` not in the agent file`).toBe(
          true
        );
      }
    }
  );

  it('a valid return is used, with its block after the separator', () => {
    const text = runClassify(done(sheriffYaml(finding())), { role: 'sheriff', mode: 'milestone' });
    expect(text).toMatch(/^verdict: use\ncode: OK/);
    expect(text).toMatch(/tokens: 41000/);
    expect(text).toMatch(/---\nstatus: findings/);
  });

  it('malformed: one follow-up, then the fallback', () => {
    const missing = done(sheriffYaml(finding({ confidence: undefined })));
    expect(verdict(missing)).toStrictEqual(['followup', 'MALFORMED']);
    expect(runClassify(missing, { role: 'sheriff' })).toMatch(/S1 is missing confidence/);
    expect(verdict(missing, { followup: true })).toStrictEqual(['fallback', 'MALFORMED']);
  });

  it.each(['snapshot', 'diff'] as const)(
    'a sheriff %s that claims to judge intent is malformed',
    (mode) => {
      const claims = done(sheriffYaml().replace('mode: milestone', `mode: ${mode}`));
      expect(verdict(claims, { mode })).toStrictEqual(['followup', 'MALFORMED']);
      expect(runClassify(claims, { role: 'sheriff', mode })).toMatch(
        /intent_judged is true in mode/
      );
      const honest = claims.replace('intent_judged: true', 'intent_judged: false');
      expect(verdict(honest, { mode })).toStrictEqual(['use', 'OK']);
    }
  );

  it('a finding about file:// URLs is not a linked location', () => {
    const about = done(
      sheriffYaml(finding({ reason: "'allows non-HTTP schemes like file:// and [x](/y)'" }))
    );
    expect(verdict(about)).toStrictEqual(['use', 'OK']);
  });

  it('malformed: wrong enums, wrong ids, links, wrong mode or axis, no block', () => {
    for (const bad of [
      done(sheriffYaml(finding({ category: 'sqli' }))),
      done(sheriffYaml(finding({ id: 'R1' }))),
      done(sheriffYaml(finding({ locations: '[{ file: "[a](file:///x/a.ts#L1)", anchor: x }]' }))),
      done(sheriffYaml().replace('status: clean', 'status: findings')),
      done(sheriffYaml().replace('mode: milestone', 'mode: snapshot')),
      JSON.stringify({ ok: true, status: 'done', rawResponse: 'all good, nothing found' }),
    ]) {
      expect(verdict(bad)).toStrictEqual(['followup', 'MALFORMED']);
    }
    const spec = done(
      `${sheriffYaml().replace('mode: milestone', 'axis: standards\nmode: milestone')}\ncoverage: []\nsecurity_noticed: []`
    );
    expect(verdict(spec, { role: 'review-spec' })).toStrictEqual(['followup', 'MALFORMED']);
  });

  it('a standards finding is never high', () => {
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
    expect(verdict(done(yaml), { role: 'review-standards' })).toStrictEqual([
      'followup',
      'MALFORMED',
    ]);
    expect(
      verdict(done(yaml.replace('severity: high', 'severity: low')), { role: 'review-standards' })
    ).toStrictEqual(['use', 'OK']);
  });

  it('question: ask with its text; asked again after the answer is the fallback', () => {
    const asks = done(
      sheriffYaml()
        .replace('status: clean', 'status: question')
        .replace('question: null', 'question: Is it public?')
    );
    const text = runClassify(asks, { role: 'sheriff', mode: 'milestone' });
    expect(text).toMatch(/^verdict: ask/);
    expect(text).toMatch(/---\nIs it public\?$/);
    expect(verdict(asks, { followup: true })).toStrictEqual(['fallback', 'QUESTION']);
  });

  it('the error rows', () => {
    const err = (errCode: string, extra: Record<string, unknown> = {}): string =>
      JSON.stringify({
        ok: false,
        status: 'error',
        errorInfo: { code: errCode, message: errCode },
        ...extra,
      });
    expect(
      verdict(err('ACTION_DENIED', { deniedActions: [{ action: 'read_file' }] }))
    ).toStrictEqual(['followup', 'ACTION_DENIED']);
    expect(verdict(err('ACTION_DENIED'), { followup: true })).toStrictEqual([
      'fallback',
      'ACTION_DENIED',
    ]);
    for (const errCode of [
      'EMPTY_RESPONSE',
      'TIMEOUT',
      'NETWORK_ERROR',
      'RATE_LIMIT',
      'API_ERROR',
      'TOKEN_LIMIT_EXCEEDED',
      'INVALID_CWD',
      'AGY_ERROR',
      'BAD_PAYLOAD',
    ]) {
      expect(verdict(err(errCode))).toStrictEqual(['fallback', errCode]);
    }
    for (const errCode of ['AUTH_ERROR', 'BINARY_NOT_FOUND']) {
      expect(verdict(err(errCode))).toStrictEqual(['downgrade', errCode]);
    }
    expect(verdict(err('MYSTERY'))).toStrictEqual(['fallback', 'UNKNOWN:MYSTERY']);
  });

  it("the bridge's own failures downgrade the run; odd statuses fall back", () => {
    for (const stdout of ['', 'not json', 'null']) {
      expect(verdict(stdout)).toStrictEqual(['downgrade', 'BRIDGE_FAILURE']);
    }
    expect(
      verdict(JSON.stringify({ ok: false, status: 'error', error: 'connect ECONNREFUSED' }))
    ).toStrictEqual(['downgrade', 'BRIDGE_FAILURE']);
    expect(
      verdict(
        JSON.stringify({ ok: true, status: 'cancelled', cancelReason: 'caller_disconnected' })
      )
    ).toStrictEqual(['fallback', 'CANCELLED']);
    expect(verdict(JSON.stringify({ ok: true, status: 'running' }))).toStrictEqual([
      'fallback',
      'UNKNOWN:running',
    ]);
  });

  it('permission: the paths to put to the user; asked again is the fallback', () => {
    const asks = JSON.stringify({
      ok: true,
      status: 'needs_permission',
      permissionRequest: { requestedPaths: ['/etc/hosts'], reason: 'r' },
    });
    expect(runClassify(asks, { role: 'sheriff' })).toMatch(
      /^verdict: permission[\s\S]*---\n\/etc\/hosts$/
    );
    expect(verdict(asks, { followup: true })).toStrictEqual(['fallback', 'NEEDS_PERMISSION']);
  });

  it('the CLI reads stdin, and a bad role is a fallback, not a crash', () => {
    const run = (args: string[], input: string) =>
      spawnSync(process.execPath, [SCRIPT, ...args], { input, encoding: 'utf8' });
    expect(run(['--role', 'sheriff', '--mode', 'milestone'], done(sheriffYaml())).stdout).toMatch(
      /^verdict: use/
    );
    expect(run(['--role', 'nope'], '').stdout).toMatch(/^verdict: fallback\ncode: USAGE/);
    expect(run(['--role', 'sheriff'], '').status).toBe(0);
  });
});

describe('agy-validate architect and explore', () => {
  it("drift: the architect's sections are the ones its agent file returns, in order", () => {
    const text = readAgent('architect');
    const block = text.slice(text.indexOf('## What you return'));
    const at = ROLES.architect.sections.map((name) => block.indexOf(`**${name}**`));
    expect(at.includes(-1), `a section isn't named: ${String(at)}`).toBe(false);
    expect(at).toStrictEqual([...at].sort((a, b) => a - b));
  });

  it('architect: four sections in order are used whole; a missing or reordered one is malformed', () => {
    const text = runClassify(prose(proposal), { role: 'architect' });
    expect(text).toMatch(/^verdict: use\ncode: OK/);
    expect(text).toMatch(/---\ncodebase-design: not loaded\n## Contracts/);
    const noRisks = proposal.replace('Risks:', 'Hazards:');
    expect(verdict(prose(noRisks), { role: 'architect', mode: undefined })).toStrictEqual([
      'followup',
      'MALFORMED',
    ]);
    expect(runClassify(prose(noRisks), { role: 'architect' })).toMatch(
      /reason: no Risks section after Integration/
    );
    const noContracts = proposal.replace('## Contracts', '## Agreements');
    expect(runClassify(prose(noContracts), { role: 'architect' })).toMatch(
      /reason: no Contracts section\n/
    );
    const reordered = `## Unknowns\n- q\n${proposal.replace('## Unknowns\n- Which statuses can an order be in?', '')}`;
    expect(verdict(prose(reordered), { role: 'architect', mode: undefined })).toStrictEqual([
      'followup',
      'MALFORMED',
    ]);
    const linked = proposal.replace(
      '`src/orders/route.ts:12`',
      '[route](file:///r/src/orders/route.ts#L12)'
    );
    expect(runClassify(prose(linked), { role: 'architect' })).toMatch(/a location is a link/);
  });

  it("explore: excerpts are read from disk, at the anchor's line", () => {
    const file = readFileSync(`${FIXTURE}/${SERVICE}`, 'utf8').split('\n');
    const at = file.findIndex((line) => line.trim() === verifyLine) + 1;
    // A drifted start moves the end with it; an end past the file is cut there.
    const output = explore(pack([...item(SERVICE, `${at + 2}-${at + 4}`, verifyLine), ...good]));
    expect(code(output)).toStrictEqual(['use', 'OK']);
    expect(output).toMatch(new RegExp(`range: ${at}-${at + 2}\\n`));
    expect(output).toContain(`      ${file[at + 1]}`);
    expect(explore(pack(item('src/index.ts', '1-999', EXPORTS)))).toMatch(/range: 1-2\n/);
    expect(explore(pack(item('src/index.ts', '1-1', `"${EXPORTS}"`)))).toMatch(/verdict: use/);
    expect(explore(pack([]))).toMatch(/verdict: use/);
  });

  it('explore: a made-up anchor, a bad path, or a missing key is malformed', () => {
    for (const bad of [
      pack(item(SERVICE, '30-48', 'return null;')),
      pack(item('src/nope.ts', '1-1', 'x')),
      pack(item('/etc/hosts', '1-1', 'x')),
      pack(item('../outside.ts', '1-1', 'x')),
      pack(item('src/index.ts', 'all', EXPORTS)),
      done('located: []\ntests: none'),
    ]) {
      expect(code(explore(bad))).toStrictEqual(['followup', 'MALFORMED']);
    }
    expect(code(explore(pack(item('src/nope.ts', '1-1', 'x')), true))).toStrictEqual([
      'fallback',
      'MALFORMED',
    ]);
    expect(runClassify(pack([]), { role: 'explore' })).toMatch(/no --cwd/);
  });

  it('explore: the follow-up carries only the failed items, and a second miss is unverified', () => {
    const keep = `${tmpdir()}/agy-validate-${process.pid}.kept`;
    const first = (): string =>
      explore(pack([...good, ...item(SERVICE, '1-2', 'made up')]), false, keep);
    const reply = (lines: string[]): string => done(['located:', ...lines].join('\n'));

    expect(code(first())).toStrictEqual(['followup', 'MALFORMED']);
    const fixed = explore(reply(item(SERVICE, '1-1', verifyLine)), true, keep);
    expect(code(fixed)).toStrictEqual(['use', 'OK']);
    expect(fixed).toContain('path: src/index.ts');
    expect(fixed).toContain(`path: ${SERVICE}`);
    expect(fixed).toContain('conventions: failures throw');
    expect(fixed).not.toContain('unverified');

    for (const second of [reply(item(SERVICE, '1-2', 'still made up')), reply([]), done('sorry')]) {
      first();
      const output = explore(second, true, keep);
      expect(code(output)).toStrictEqual(['use', 'OK']);
      expect(output.includes(`unverified:\n  - ${SERVICE}`)).toBe(true);
    }
    expect(existsSync(keep)).toBe(false);
  });

  it("a YAML slip a parser refuses is a follow-up, and the agents' own examples have none", () => {
    // The three slips agy made in the parity runs, and two lines that are fine.
    expect(yamlSlip('    exploit: a caller sends Authorization: Bearer <x> to /api')).toMatch(
      /line 1 isn't valid YAML/
    );
    expect(
      yamlSlip("    evidence: src/x.ts:9 responds 200 with { total: '$0.00' } instead of 404")
    ).toMatch(/isn't valid YAML/);
    expect(yamlSlip("    evidence: 'asserts `expect(loadOrder(\\'nope\\')).toBeNull()`'")).toMatch(
      /isn't valid YAML/
    );
    expect(
      yamlSlip(
        "    plan_ref: 'Contracts: lookups throw NotFound'\nstatus: findings # clean | findings"
      )
    ).toBeNull();
    expect(yamlSlip('    reason: src/orders/load.ts:5 returns null')).toBeNull();
    // A literal backslash before a doubled quote is valid YAML (Neon, packages/cli).
    expect(
      yamlSlip("          anchor: '? `[f(''${P.replaceAll(''\\\\'', ''\\\\\\\\'')}'')]`',")
    ).toBeNull();
    for (const agent of ['sheriff', 'reviewer']) {
      expect(yamlSlip(lastYamlBlock(readAgent(agent))), `qoq-${agent}`).toBeNull();
    }
  });
});

const denied = { deniedActions: [{ action: 'run_command' }] };

describe('agy-validate clean result after a denied action', () => {
  it('a clean sheriff is not used: one follow-up naming the action', () => {
    const clean = done(sheriffYaml(), denied);
    expect(verdict(clean)).toStrictEqual(['followup', 'ACTION_DENIED']);
    expect(runClassify(clean, { role: 'sheriff' })).toMatch(/reason: .*run_command/);
  });

  it('a clean sheriff after the follow-up is the fallback', () => {
    expect(verdict(done(sheriffYaml(), denied), { followup: true })).toStrictEqual([
      'fallback',
      'ACTION_DENIED',
    ]);
  });

  it.each([
    ['review-spec', reviewYaml('spec')],
    ['review-standards', reviewYaml('standards')],
    ['test-advisor', 'status: none\ncases: []\nnotes: []'],
  ])('a clean %s is not used', (role, yaml) => {
    expect(verdict(done(yaml, denied), { role })).toStrictEqual(['followup', 'ACTION_DENIED']);
  });

  it('findings found despite a denied action are used', () => {
    expect(verdict(done(sheriffYaml(finding()), denied))).toStrictEqual(['use', 'OK']);
  });

  it('cases suggested despite a denied action are used', () => {
    const yaml =
      'status: suggested\nnotes: []\ncases:\n  - id: C1\n    source: AC-1\n    input: a\n    expect: b\n    risk: c';
    expect(verdict(done(yaml, denied), { role: 'test-advisor' })).toStrictEqual(['use', 'OK']);
  });

  it('a clean block with nothing denied is used', () => {
    expect(verdict(done(sheriffYaml(), { deniedActions: [] }))).toStrictEqual(['use', 'OK']);
  });

  it('a question after a denied action is still asked', () => {
    const asks = done(
      sheriffYaml()
        .replace('status: clean', 'status: question')
        .replace('question: null', 'question: Is it public?'),
      denied
    );
    expect(verdict(asks)).toStrictEqual(['ask', 'QUESTION']);
  });

  it('architect prose and an empty explore pack are not held back', () => {
    const architect = JSON.stringify({ status: 'done', rawResponse: proposal, ...denied });
    expect(verdict(architect, { role: 'architect', mode: undefined })).toStrictEqual(['use', 'OK']);
    const empty = done('located: []\nconventions: none\ntests: none', denied);
    expect(code(explore(empty))).toStrictEqual(['use', 'OK']);
  });

  it('every denied action is named', () => {
    const two = done(sheriffYaml(), {
      deniedActions: [{ action: 'run_command' }, { action: 'write_file' }],
    });
    expect(runClassify(two, { role: 'sheriff' })).toMatch(
      /reason: denied: run_command, write_file/
    );
  });
});
