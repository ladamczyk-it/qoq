// `learn.mjs prepare` and `post`. `run` is the only way a case starts the script:
// it isolates HOME, TMPDIR and PATH, so `gh` is either the logging fake below or
// absent, and no case can reach real GitHub.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const LEARN = fileURLToPath(new URL('../../../skills/qoq/scripts/learn.mjs', import.meta.url));
const MOCK_QOQ = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mock-qoq.mjs', import.meta.url)
);

const FAKE_GH = `#!${process.execPath}
const { appendFileSync, readFileSync } = require('node:fs');
const argv = process.argv.slice(2);
appendFileSync(process.env.GH_LOG, JSON.stringify({ argv, stdin: readFileSync(0, 'utf8') }) + '\\n');
if (argv[0] === 'auth') process.exit(Number(process.env.GH_AUTH_EXIT ?? 0));
if (argv[1] === 'comment' && process.env.GH_COMMENT_EXIT) process.exit(1);
if (process.env.GH_CREATE_EXIT) process.exit(Number(process.env.GH_CREATE_EXIT));
process.stdout.write('https://github.com/ladamczyk-it/qoq/issues/7\\n');
`;

let root: string;
let project: string;
let home: string;
let tmp: string;
let bin: string;
let log: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'learn-issues-'));
  [project, home, tmp, bin] = ['project', 'home', 'tmp', 'bin'].map((name) => {
    mkdirSync(join(root, name));

    return join(root, name);
  }) as [string, string, string, string];
  log = join(root, 'gh.log');
  writeFileSync(join(bin, 'gh'), FAKE_GH);
  chmodSync(join(bin, 'gh'), 0o755);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

type TRunOptions = { gh?: boolean; env?: Record<string, string>; cwd?: string };

const run = (args: string[], { gh = true, env = {}, cwd = project }: TRunOptions = {}) =>
  spawnSync(process.execPath, [LEARN, ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      HOME: home,
      TMPDIR: tmp,
      PATH: [...(gh ? [bin] : []), dirname(process.execPath)].join(delimiter),
      QOQ_BIN: MOCK_QOQ,
      GH_LOG: log,
      ...env,
    },
  });

type TCall = { argv: string[]; stdin: string };

const calls = (): TCall[] =>
  existsSync(log)
    ? readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as TCall)
    : [];

type TFlags = Record<string, string>;

const FLAGS: Record<'retro' | 'unstable' | 'bug' | 'feature', TFlags> = {
  retro: {
    title: 'A ticket ran before its migration',
    category: 'ticket-context',
    incident: 'the ticket ran before the migration it needed',
    text: 'name the migration a ticket depends on',
    gate: 'qoq-test-reviewer',
    failure: 'missing-context',
    attempts: '2',
    coverage: 'missing',
  },
  unstable: {
    title: 'A return had no closing fence',
    feature: 'agy_review',
    category: 'malformed',
    incident: 'the return had no closing fence',
  },
  bug: {
    title: 'fix exits early',
    'what-happened': 'it stopped after the first tool',
    'repro-steps': 'run fix twice',
    'expected-behavior': 'every tool runs',
  },
  feature: {
    title: 'A quiet mode',
    problem: 'the output is long',
    solution: 'add a quiet flag',
  },
};

const prepare = (kind: keyof typeof FLAGS, changes: TFlags = {}, options?: TRunOptions) =>
  run(
    [
      'prepare',
      '--kind',
      kind,
      ...Object.entries({ ...FLAGS[kind], ...changes }).flatMap(([name, value]) => [
        `--${name}`,
        value,
      ]),
      '--project',
      project,
    ],
    options
  );

const drafts = (): string[] =>
  existsSync(join(tmp, 'qoq-learn')) ? readdirSync(join(tmp, 'qoq-learn')) : [];

const draftOf = (result: SpawnSyncReturns<string>): string =>
  /^draft: (.+)$/m.exec(result.stdout)?.[1] ?? `no draft: ${result.stderr}`;

const headings = (output: string): string[] =>
  [...output.matchAll(/^### (.+)$/gm)].map((match) => match[1] as string);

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
    writeFileSync(join(project, 'qoq.config.js'), 'export default { learning: false };\n');

    const result = prepare(kind);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('declined\n');
    expect(drafts()).toStrictEqual([]);
    expect(existsSync(draftOf(prepare('bug')))).toBe(true);
  });

  it('records nothing when nobody has been asked about consent', () => {
    const config = join(project, 'qoq.config.js');
    writeFileSync(config, 'export default {};\n');

    expect(existsSync(draftOf(prepare('retro', { consent: 'no' })))).toBe(true);
    expect(readFileSync(config, 'utf8')).toBe('export default {};\n');
    expect(existsSync(join(home, '.claude'))).toBe(false);
  });
});

const post = (result: SpawnSyncReturns<string>, options?: TRunOptions) =>
  run(['post', draftOf(result)], options);

const creations = () => calls().filter(({ argv }) => argv[0] === 'issue');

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
    const marker = join(root, 'marker');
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

type TDraft = {
  version: number;
  title: string;
  body: string;
  formParams: Record<string, string>;
  comment?: string;
};

const edit = (path: string, change: (draft: TDraft) => void): void => {
  const draft = JSON.parse(readFileSync(path, 'utf8')) as TDraft;

  change(draft);
  writeFileSync(path, JSON.stringify(draft));
};

describe('learn drafts', () => {
  it('refuses a draft outside its directory, a symlink out of it, and a second post', () => {
    const preview = prepare('bug');
    const draft = readFileSync(draftOf(preview), 'utf8');
    const outside = join(tmp, 'qoq-learn-evil');
    mkdirSync(outside);
    const external = join(outside, 'draft.json');
    writeFileSync(external, draft);
    const linked = join(tmp, 'qoq-learn', 'linked.json');
    symlinkSync(external, linked);

    expect(run(['post', external]).status).toBe(2);
    expect(run(['post', linked]).status).toBe(2);
    expect(run(['post', join(tmp, 'qoq-learn', 'nothing.json')]).status).toBe(2);
    expect(run(['post']).status).toBe(2);
    expect(readFileSync(external, 'utf8')).toBe(draft);
    expect(calls()).toStrictEqual([]);

    expect(post(preview).status).toBe(0);
    const handled = calls().length;
    expect(post(preview).status).toBe(2);
    expect(calls()).toHaveLength(handled);
  });

  it.each([
    ['malformed JSON', '{'],
    ['null', 'null'],
  ])('refuses a draft holding %s', (_, content) => {
    const preview = prepare('bug');
    writeFileSync(draftOf(preview), content);

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it.each<[string, (draft: TDraft) => void]>([
    [
      'title',
      (draft) => {
        draft.title = '[Learning]: see src/api';
      },
    ],
    [
      'body',
      (draft) => {
        draft.body = draft.body.replace('the ticket ran', 'see src/api');
      },
    ],
    [
      'formParams',
      (draft) => {
        draft.formParams.incident = 'see src/api';
      },
    ],
  ])('refuses a retro whose %s was edited to hold project detail', (_, change) => {
    const preview = prepare('retro');
    edit(draftOf(preview), change);

    expect(post(preview).status).toBe(3);
    expect(calls()).toStrictEqual([]);
  });

  it('refuses an otherwise valid draft of another version', () => {
    const preview = prepare('bug');
    edit(draftOf(preview), (draft) => {
      draft.version = 2;
    });

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it('keeps drafts private and prunes the ones older than a day', () => {
    const old = draftOf(prepare('bug'));
    const recent = draftOf(prepare('bug'));
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
    utimesSync(old, hoursAgo(25), hoursAgo(25));
    utimesSync(recent, hoursAgo(23), hoursAgo(23));

    const newest = draftOf(prepare('bug'));

    expect(statSync(join(tmp, 'qoq-learn')).mode & 0o777).toBe(0o700);
    expect(statSync(newest).mode & 0o777).toBe(0o600);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(recent)).toBe(true);
  });
});

describe('learn consent at post', () => {
  // Posted from another directory, so only the draft can name the project.
  it.each(['retro', 'unstable'] as const)(
    'drops a %s draft when learning was turned off since',
    (kind) => {
      const preview = prepare(kind);
      writeFileSync(join(project, 'qoq.config.js'), 'export default { learning: false };\n');

      const result = post(preview, { cwd: root });

      expect(result.status).toBe(0);
      expect(result.stdout).toBe('declined\n');
      expect(calls()).toStrictEqual([]);
      expect(existsSync(draftOf(preview))).toBe(false);
    }
  );

  it('posts a feature request whatever learning and the filter say', () => {
    writeFileSync(join(project, 'qoq.config.js'), 'export default { learning: false };\n');
    const preview = prepare('feature', { problem: 'the `retry` flag in src/api' });

    expect(preview.status).toBe(0);
    expect(post(preview).stdout).toMatch(/^created /);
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

const ISSUE_URL = 'https://github.com/ladamczyk-it/qoq/issues/41';
const REACTION = [
  'api',
  '-X',
  'POST',
  'repos/ladamczyk-it/qoq/issues/41/reactions',
  '-f',
  'content=+1',
];

const duplicate = (kind: string, flags: string[] = [], number = '41') =>
  run(['prepare', '--kind', kind, '--project', project, '--duplicate', number, ...flags]);

const requests = (): string[][] =>
  calls()
    .filter(({ argv }) => argv[0] !== 'auth')
    .map(({ argv }) => argv);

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
    const config = join(project, 'qoq.config.js');
    const preview = duplicate(kind);
    writeFileSync(config, 'export default { learning: false };\n');

    expect(post(preview, { cwd: root }).stdout).toBe('declined\n');
    expect(existsSync(draftOf(preview))).toBe(false);
    expect(duplicate(kind).stdout).toBe('declined\n');
    expect(drafts()).toStrictEqual([]);
    expect(calls()).toStrictEqual([]);
  });
});
