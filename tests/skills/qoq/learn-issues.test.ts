// `learn.mjs prepare` and `post`.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  createSandbox,
  removeSandbox,
  sandbox,
  type TRunOptions,
  run,
  calls,
  FLAGS,
  prepare,
  drafts,
  draftOf,
  headings,
  post,
  creations,
  edit,
  ISSUE_URL,
  REACTION,
  duplicate,
  requests,
} from './learn-issues.fixture.ts';

beforeEach(createSandbox);
afterEach(removeSandbox);

describe('learn prepare', () => {
  it.each([
    {
      kind: 'retro' as const,
      prefix: '[Learning]: ',
      expected: [
        'Kind',
        'Command / gate / feature',
        'Category',
        'qoq version',
        'Incident',
        'Coverage',
      ],
    },
    {
      kind: 'unstable' as const,
      prefix: '[Learning]: ',
      expected: ['Kind', 'Command / gate / feature', 'Category', 'qoq version', 'Incident'],
    },
    {
      kind: 'bug' as const,
      prefix: '[Bug]: ',
      expected: [
        'Version',
        'Node.js and npm versions',
        'Operating system',
        'What happened?',
        'Steps to reproduce',
        'Expected behavior',
        'Command output or stack trace',
        'Additional context',
      ],
    },
    {
      kind: 'feature' as const,
      prefix: '[Feature]: ',
      expected: ['Problem', 'Proposed solution', 'Alternatives considered', 'Additional context'],
    },
  ])('previews a $kind issue without calling gh', ({ kind, prefix, expected }) => {
    const result = prepare(kind);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Repo: ladamczyk-it/qoq\n');
    expect(result.stdout).toContain(`Title: ${prefix}${FLAGS[kind].title}\n`);
    expect(headings(result.stdout)).toStrictEqual(expected);
    expect(existsSync(draftOf(result))).toBe(true);
    expect(calls()).toStrictEqual([]);
  });

  it('does not prefix a title twice', () => {
    const result = prepare('retro', { title: '[Learning]: a migration' });

    expect(result.stdout).toContain('Title: [Learning]: a migration\n');
  });

  it('refuses a title that is missing or over 120 characters', () => {
    expect(prepare('bug', { title: 'a'.repeat(120) }).status).toBe(0);
    expect(prepare('bug', { title: 'a'.repeat(121) }).status).toBe(2);
    expect(prepare('bug', { title: ' ' }).status).toBe(2);
    expect(prepare('retro', { title: 'a'.repeat(121) }).status).toBe(2);
  });

  it.each([
    { kind: 'retro' as const, field: 'title' },
    { kind: 'retro' as const, field: 'incident' },
    { kind: 'retro' as const, field: 'text' },
    { kind: 'unstable' as const, field: 'title' },
    { kind: 'unstable' as const, field: 'incident' },
    { kind: 'unstable' as const, field: 'text' },
  ])('refuses a backtick in a $kind $field', ({ kind, field }) => {
    expect(prepare(kind, { [field]: 'the `retry` helper' }).status).toBe(3);
  });

  it('lets a bug report quote code', () => {
    expect(prepare('bug', { 'what-happened': 'the `retry` helper threw' }).status).toBe(0);
  });

  it.each(['retro', 'unstable'] as const)('writes no %s draft after a recorded no', (kind) => {
    writeFileSync(join(sandbox.project, 'qoq.config.js'), 'export default { learning: false };\n');

    const result = prepare(kind);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('declined\n');
    expect(drafts()).toStrictEqual([]);
    expect(existsSync(draftOf(prepare('bug')))).toBe(true);
  });

  it.each(['retro', 'unstable'] as const)(
    'declines a %s draft holding project detail instead of asking for a rewrite',
    (kind) => {
      writeFileSync(
        join(sandbox.project, 'qoq.config.js'),
        'export default { learning: false };\n'
      );

      const result = prepare(kind, { incident: 'useRateLimit was missed' });

      expect(result.status).toBe(0);
      expect(result.stdout).toBe('declined\n');
    }
  );

  it('records nothing when nobody has been asked about consent', () => {
    const config = join(sandbox.project, 'qoq.config.js');
    writeFileSync(config, 'export default {};\n');

    expect(existsSync(draftOf(prepare('retro', { consent: 'no' })))).toBe(true);
    expect(readFileSync(config, 'utf8')).toBe('export default {};\n');
    expect(existsSync(join(sandbox.home, '.claude'))).toBe(false);
  });
});

describe('learn post', () => {
  it('creates the issue with the body on stdin and no label', () => {
    const preview = prepare('retro', {
      coverage: 'ignored',
      rule: 'references/plan.md#files-come-from-a-search-not-from-memory',
      seen: '3',
      planned: '8.3.0',
    });

    const result = post(preview);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('created https://github.com/ladamczyk-it/qoq/issues/7\n');
    expect(creations().map(({ argv }) => argv)).toStrictEqual([
      [
        'issue',
        'create',
        '--repo',
        'ladamczyk-it/qoq',
        '--title',
        '[Learning]: A ticket ran before its migration',
        '--body-file',
        '-',
      ],
    ]);
    expect(creations()[0]?.stdin).toContain(
      '### Incident\n\nthe ticket ran before the migration it needed\n\nFailure: missing-context, attempts: 2, Seen: 3\n\nProposed change: name the migration a ticket depends on'
    );
    expect(creations()[0]?.stdin).toContain(
      '### Coverage\n\nignored, rule: references/plan.md#files-come-from-a-search-not-from-memory, planned: 8.3.0'
    );
  });

  // label-issues.yml reads this wording to tell an enhancement from a bug
  it.each([
    { kind: 'retro' as const, flags: {}, missing: true },
    {
      kind: 'retro' as const,
      flags: { coverage: 'broken', rule: 'scripts/check.mjs' },
      missing: false,
    },
    { kind: 'unstable' as const, flags: {}, missing: false },
  ])('marks missing coverage in a $kind body: $missing', ({ kind, flags, missing }) => {
    expect(post(prepare(kind, flags)).status).toBe(0);
    expect(creations()[0]?.stdin?.includes('missing, planned: ')).toBe(missing);
  });

  it('creates an unstable issue named after its feature', () => {
    const preview = prepare('unstable', { text: 'close the fence', seen: '2' });

    expect(post(preview).status).toBe(0);
    expect(creations()[0]?.stdin).toContain('### Command / gate / feature\n\nagy_review\n');
    expect(creations()[0]?.stdin).toContain('Seen: 2\n\nProposed change: close the fence');
  });

  it('sends the version, runtime and os a bug report names', () => {
    const preview = prepare('bug', { version: '1.2.3', runtime: 'v99 / 12', os: 'WSL' });

    expect(post(preview).status).toBe(0);
    expect(creations()[0]?.stdin).toContain(
      '### Version\n\n1.2.3\n\n### Node.js and npm versions\n\nv99 / 12\n\n### Operating system\n\nWSL\n'
    );
  });

  it('passes shell syntax to gh as text', () => {
    const marker = join(sandbox.root, 'marker');
    const title = `$(touch ${marker}); "quoted" 'too'`;

    expect(post(prepare('bug', { title, output: `$(touch ${marker})` })).status).toBe(0);
    expect(creations()[0]?.argv).toContain(`[Bug]: ${title}`);
    expect(creations()[0]?.stdin).toContain(`$(touch ${marker})`);
    expect(existsSync(marker)).toBe(false);
  });
});

const linkOf = (result: SpawnSyncReturns<string>): URL =>
  new URL(/^link (.+)$/m.exec(result.stdout)?.[1] ?? `about:no-link:${result.stderr}`);

const FAILING_GH: [string, TRunOptions][] = [
  ['gh is missing', { gh: false }],
  ['gh is not logged in', { env: { GH_AUTH_EXIT: '1' } }],
  ['gh issue create fails', { env: { GH_CREATE_EXIT: '1' } }],
];

describe('learn post without a working gh', () => {
  it.each(FAILING_GH)('links the prefilled form when %s', (_, options) => {
    expect(existsSync(join(dirname(process.execPath), 'gh'))).toBe(false);

    const result = post(prepare('bug'), options);
    const link = linkOf(result);

    expect(result.status).toBe(0);
    expect(`${link.origin}${link.pathname}`).toBe('https://github.com/ladamczyk-it/qoq/issues/new');
    expect(link.searchParams.get('template')).toBe('bug.yml');
    expect(link.searchParams.get('title')).toBe('[Bug]: fix exits early');
    expect(link.searchParams.get('what-happened')).toBe('it stopped after the first tool');
    expect(link.searchParams.get('repro-steps')).toBe('run fix twice');
    expect(link.searchParams.get('expected-behavior')).toBe('every tool runs');
    expect(link.searchParams.has('output')).toBe(false);
  });

  it('carries the optional bug fields into the link', () => {
    const preview = prepare('bug', {
      version: '1.2.3',
      runtime: 'v99 / 12',
      os: 'Other',
      output: 'stack trace here',
      additional: 'on a monorepo',
    });
    const link = linkOf(post(preview, { gh: false }));

    expect(link.searchParams.get('version')).toBe('1.2.3');
    expect(link.searchParams.get('runtime')).toBe('v99 / 12');
    expect(link.searchParams.get('os')).toBe('Other');
    expect(link.searchParams.get('output')).toBe('stack trace here');
    expect(link.searchParams.get('additional')).toBe('on a monorepo');
  });

  it('carries the optional feature fields into the link', () => {
    const preview = prepare('feature', { alternatives: 'a log level', additional: 'in CI' });
    const link = linkOf(post(preview, { gh: false }));

    expect(link.searchParams.get('alternatives')).toBe('a log level');
    expect(link.searchParams.get('additional')).toBe('in CI');
  });

  it('links the feature form', () => {
    const link = linkOf(post(prepare('feature'), { gh: false }));

    expect(link.searchParams.get('template')).toBe('feature.yml');
    expect(link.searchParams.get('problem')).toBe('the output is long');
    expect(link.searchParams.get('solution')).toBe('add a quiet flag');
  });

  it.each([
    { kind: 'retro' as const, source: 'qoq-test-reviewer', coverage: 'missing, planned: unknown' },
    { kind: 'unstable' as const, source: 'agy_review', coverage: null },
  ])('links the learning form for $kind', ({ kind, source, coverage }) => {
    const link = linkOf(post(prepare(kind), { gh: false }));

    expect(link.searchParams.get('template')).toBe('learning.yml');
    expect(link.searchParams.get('kind')).toBe(kind);
    expect(link.searchParams.get('source')).toBe(source);
    expect(link.searchParams.get('category')).toBe(FLAGS[kind].category);
    expect(link.searchParams.get('version')).toMatch(/^(\d+\.\d+\.\d+|unknown)$/);
    expect(link.searchParams.get('incident')).toContain(FLAGS[kind].incident);
    expect(link.searchParams.get('coverage')).toBe(coverage);
  });
});

describe('learn post with long values', () => {
  it('cuts a 20000-char output to keep the link under 8000 chars', () => {
    const result = post(prepare('bug', { output: 'x'.repeat(20_000) }), { gh: false });
    const link = linkOf(result);

    expect(link.href.length).toBeLessThan(8000);
    expect(link.searchParams.get('output')).toMatch(/^x{1000,} \[cut\]$/);
    expect(link.searchParams.get('what-happened')).toBe('it stopped after the first tool');
  });

  // In a child process: a loop that never ends can't be timed out from inside it.
  it('returns a link under 8000 chars for a title of any length', () => {
    const module = new URL('../../../skills/qoq/scripts/issue-body.mjs', import.meta.url);
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { prefilledLink } from '${module.href}';
process.stdout.write(prefilledLink('o/r', 'bug', 'x'.repeat(20000), {}));`,
      ],
      { encoding: 'utf8', timeout: 5000 }
    );

    expect(result.status).toBe(0);
    expect(result.stdout.length).toBeLessThan(8000);
    expect(new URL(result.stdout).searchParams.get('title')).toMatch(/^x{1000,} \[cut\]$/);
  });

  it('measures the link after encoding, across several fields', () => {
    const noisy = 'a & b # c = d\n'.repeat(360);
    const result = post(prepare('bug', { 'what-happened': noisy, 'repro-steps': noisy }), {
      gh: false,
    });
    const link = linkOf(result);

    expect(link.href.length).toBeGreaterThan(1000);
    expect(link.href.length).toBeLessThan(8000);
    expect(link.searchParams.get('what-happened')).toMatch(/\[cut\]$/);
    expect(link.searchParams.get('repro-steps')).toMatch(/\[cut\]$/);
    expect(link.searchParams.get('expected-behavior')).toBe('every tool runs');
  });
});

describe('learn prepare usage', () => {
  it.each([
    ['bug', 'what-happened'],
    ['bug', 'repro-steps'],
    ['bug', 'expected-behavior'],
    ['feature', 'problem'],
    ['feature', 'solution'],
  ] as const)('refuses a %s report with an empty %s', (kind, field) => {
    expect(prepare(kind, { [field]: ' ' }).status).toBe(2);
  });

  it.each(['retro', 'unstable', 'bug', 'feature'] as const)(
    'refuses a %s with no --title at all',
    (kind) => {
      const flags = Object.entries(FLAGS[kind])
        .filter(([name]) => name !== 'title')
        .flatMap(([name, value]) => [`--${name}`, value]);
      const result = run(['prepare', '--kind', kind, '--project', sandbox.project, ...flags]);

      expect(result.status).toBe(2);
      expect(result.stderr).toContain('needs --title');
      expect(drafts()).toStrictEqual([]);
    }
  );

  it('refuses feedback, which has no issue form', () => {
    const result = run([
      'prepare',
      '--kind',
      'feedback',
      '--title',
      'nice',
      '--target',
      'fix',
      '--category',
      'satisfied',
    ]);

    expect(result.status).toBe(2);
    expect(drafts()).toStrictEqual([]);
  });
});

describe('learn post of a duplicate', () => {
  it('only reacts to the issue when there is nothing to add', () => {
    const preview = duplicate('retro');

    expect(preview.status).toBe(0);
    expect(preview.stdout).toContain(`Issue: ${ISSUE_URL}\n`);
    expect(preview.stdout).toContain('add +1 reaction');
    expect(calls()).toStrictEqual([]);

    const result = post(preview);

    expect(result.stdout).toBe(`reacted ${ISSUE_URL}\n`);
    expect(requests()).toStrictEqual([REACTION]);
    expect(drafts()).toStrictEqual([]);
    expect(post(preview).status).toBe(2);
    expect(requests()).toStrictEqual([REACTION]);
  });

  const COMMENT = 'it happened again after a replan';
  const COMMENTING = ['issue', 'comment', '41', '--repo', 'ladamczyk-it/qoq', '--body-file', '-'];

  it('reacts, then comments with the text on stdin', () => {
    const preview = duplicate('retro', ['--comment', COMMENT]);

    expect(preview.stdout).toContain(COMMENT);
    expect(post(preview).stdout).toBe(`commented ${ISSUE_URL}\n`);
    expect(requests()).toStrictEqual([REACTION, COMMENTING]);
    expect(calls().at(-1)?.stdin).toBe(COMMENT);
  });

  it.each<[string, TRunOptions, string[][]]>([
    ['gh is missing', { gh: false }, []],
    ['gh is not logged in', { env: { GH_AUTH_EXIT: '1' } }, []],
    ['the reaction fails', { env: { GH_CREATE_EXIT: '1' } }, [REACTION]],
    ['the comment fails', { env: { GH_COMMENT_EXIT: '1' } }, [REACTION, COMMENTING]],
  ])('links the issue and creates none when %s', (_, options, made) => {
    const preview = duplicate('retro', ['--comment', COMMENT]);

    const result = post(preview, options);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`link ${ISSUE_URL}\n`);
    expect(requests()).toStrictEqual(made);
    expect(drafts()).toStrictEqual([]);
  });

  it.each(['0', 'twelve', '4/../5', ''])('refuses the issue number %j', (number) => {
    expect(duplicate('retro', [], number).status).toBe(2);
    expect(drafts()).toStrictEqual([]);
  });

  it.each(['retro', 'unstable'])('refuses a path in a %s comment', (kind) => {
    expect(duplicate(kind, ['--comment', 'see src/api']).status).toBe(3);
    expect(drafts()).toStrictEqual([]);
  });

  it('takes a comment of 2000 chars and no longer', () => {
    expect(duplicate('bug', ['--comment', 'a'.repeat(2001)]).status).toBe(2);
    expect(drafts()).toStrictEqual([]);
    expect(duplicate('bug', ['--comment', 'a'.repeat(2000)]).status).toBe(0);
  });

  it('refuses a retro draft whose comment was edited to hold a path', () => {
    const preview = duplicate('retro', ['--comment', COMMENT]);
    edit(draftOf(preview), (draft) => {
      draft.comment = 'see src/api';
    });

    expect(post(preview).status).toBe(3);
    expect(calls()).toStrictEqual([]);
  });

  it('posts a path in a bug comment', () => {
    const preview = duplicate('bug', ['--comment', 'see src/api']);

    expect(post(preview).stdout).toBe(`commented ${ISSUE_URL}\n`);
    expect(calls().at(-1)?.stdin).toBe('see src/api');
  });

  it.each(['retro', 'unstable'])('declines a %s duplicate while learning is off', (kind) => {
    const config = join(sandbox.project, 'qoq.config.js');
    const preview = duplicate(kind);
    writeFileSync(config, 'export default { learning: false };\n');

    expect(post(preview, { cwd: sandbox.root }).stdout).toBe('declined\n');
    expect(existsSync(draftOf(preview))).toBe(false);
    expect(duplicate(kind).stdout).toBe('declined\n');
    expect(drafts()).toStrictEqual([]);
    expect(calls()).toStrictEqual([]);
  });
});
