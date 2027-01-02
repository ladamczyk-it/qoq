#!/usr/bin/env node
// Files qoq's GitHub issues, so it can improve from what happens in projects it
// can't see:
//   - retro: a planning or skill lesson from `execute`'s retro
//     (`references/retro.md`). The incident, what caught it and whether a rule
//     already covered it travel beside the proposed change, because a proposal
//     alone can't be judged.
//   - unstable: any problem in an experimental feature
//     (`references/unstable.md`).
//   - bug, feature: what a user reports about qoq (`references/feedback.md`).
// Retro and unstable are nobody's typing, so they pass a project-detail check
// and a recorded `learning` no stops them.
//
// An issue takes two steps, so what is posted was previewed first:
//   learn.mjs prepare --kind retro|unstable|bug|feature --title "..." [--project <dir>]
//             the kind's own flags; prints the issue and `draft: <path>`
//   learn.mjs post <draft>     creates it with `gh`, or prints a prefilled link
// An issue that already says it gets a +1 and what is new instead:
//   learn.mjs prepare --kind <as above> --duplicate <n> [--comment <new>]
//
// Beside them:
//   learn.mjs search --query <words> [--kind learning|feedback] [--project <dir>]
//   learn.mjs star [--check]
//   learn.mjs --due [--ended-badly]
//   learn.mjs --version      the running skill's qoq version, for a plan's header
//
// Exit code: 0 handled (posted, linked or declined), 2 usage error or bad draft,
// 3 the text looks like project detail and was refused.
// Exit code, --due: 0 ask the end-of-run question now, 1 not yet.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, release } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import { readConsent } from './consent.mjs';
import { prefilledLink, renderBody } from './issue-body.mjs';

const SPAWN_TIMEOUT_MS = 30_000;
// Twenty issue bodies pass spawnSync's 1 MB default.
const GH_MAX_BUFFER = 32 * 1024 * 1024;
const REPO = 'ladamczyk-it/qoq';
// `gh` would otherwise follow GH_HOST to another GitHub, where REPO isn't ours.
const GH_HOST = 'github.com';
const PREFIXES = {
  retro: '[Learning]: ',
  unstable: '[Learning]: ',
  bug: '[Bug]: ',
  feature: '[Feature]: ',
};
const MAX_TEXT = 500;
const MAX_TITLE = 120;
const MAX_COMMENT = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

// Per kind, and kept in step with the reference that owns each. Retro: planning
// categories, then the environment ones a skill lesson is filed under.
const CATEGORIES = {
  retro: [
    'decomposition',
    'ticket-context',
    'contract',
    'estimate',
    'navigation',
    'automated-check',
    'coding-standard',
    'steering',
    'tool-economy',
    'information-access',
  ],
  // The cause, never the recovery: a fallback after a malformed return is
  // `malformed`.
  unstable: [
    'tool-error',
    'denied',
    'malformed',
    'misread',
    'wrong-output',
    'unclear-docs',
    'other',
  ],
};

// `references/retro.md`'s failure reasons, the ones a ticket's Log uses.
const FAILURES = [
  'misread-spec',
  'missing-context',
  'wrong-files',
  'contract',
  'convention',
  'test-integrity',
  'regression',
  'no-evidence',
  'tool-error',
  'flaky',
  'budget',
];
const COVERAGE = ['missing', 'unclear', 'ignored', 'broken'];
// Keeps optional legacy :ipc so pre-upgrade plan Logs still validate during retro.
const GATE = /^(?:qoq fix|test|user|qoq-[a-z][a-z-]{1,30})(?:@agy(?::ipc)?)?$/;
const FEATURE = /^[a-z][a-z_]{1,40}$/;
const VERSION = /^(?:\d{1,4}\.\d{1,4}\.\d{1,6}|unknown)$/;
const COUNT = /^[1-9]\d?$/;

// What text about this project rather than about qoq tends to contain. Lessons
// are rewritten before they get here, so this is the backstop, not
// the filter: it catches what a pattern can, and the preview the user sees
// covers the rest.
const PROJECT_DETAIL = [
  [/`/, 'code in backticks'],
  [/\S\/\S/, 'a path'],
  [/\.(?:[cm]?[jt]sx?|json|ya?ml|md|css|scss|html|py)\b/i, 'a file name'],
  [/[a-z][A-Z]/, 'a camelCase identifier'],
  [/\w_\w/, 'a snake_case identifier'],
  [/@[\w-]+\//, 'a scoped package'],
  [/https?:\/\//, 'a URL'],
];

const refuseProjectDetail = (...texts) => {
  const leak = PROJECT_DETAIL.find(([pattern]) => pattern.test(texts.join('\n')));

  if (leak) {
    process.stderr.write(`refused: it contains ${leak[1]}. Rewrite it without it.\n`);
    process.exit(3);
  }
};

const isRunReport = (issueKind) => issueKind === 'retro' || issueKind === 'unstable';
// Only a recorded no stops a record: posting is its own, visible, step.
const declined = (issueKind, dir) =>
  isRunReport(issueKind) && readConsent('learning', dir) === false;
const stopDeclined = () => {
  process.stdout.write('declined\n');
  process.exit(0);
};

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(`--${name}`);

  return index === -1 ? undefined : args[index + 1];
};

// The plugin's version, when this runs from an installed plugin. A copy inside a
// project's `.claude/skills/` has no manifest beside it and says so.
const version = (() => {
  const manifest = new URL('../../../.claude-plugin/marketplace.json', import.meta.url);

  try {
    return existsSync(manifest)
      ? (JSON.parse(readFileSync(manifest, 'utf8')).metadata?.version ?? 'unknown')
      : 'unknown';
  } catch {
    return 'unknown';
  }
})();

const subcommand = ['prepare', 'post', 'search', 'star'].includes(args[0]) ? args[0] : undefined;

// A bug report has its own `--version`.
if (!subcommand && args.includes('--version')) {
  process.stdout.write(`${version}\n`);
  process.exit(0);
}

// Never the project: a `gh` or `npm` committed in the checkout must not be found.
const outsideProject = homedir();

const gh = (argv, input) =>
  spawnSync('gh', argv, {
    cwd: outsideProject,
    encoding: 'utf8',
    env: { ...process.env, GH_HOST },
    input,
    timeout: SPAWN_TIMEOUT_MS,
    maxBuffer: GH_MAX_BUFFER,
  });

const loggedIn = () => gh(['auth', 'status', '--hostname', GH_HOST]).status === 0;

const issueUrl = (number) => `https://github.com/${REPO}/issues/${number}`;

const draftsOf = (project) => join(resolve(project), '.qoq', 'learn');

// A link would take the drafts, and what `post` accepts, somewhere else.
const refuseLinkedDrafts = (folder) => {
  for (const path of [dirname(folder), folder]) {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
      process.stderr.write(`refused: ${path} is a link\n`);
      process.exit(2);
    }
  }
};

const refuseDraft = () => {
  process.stderr.write('usage: learn.mjs post <draft>, with a draft `prepare` just wrote\n');
  process.exit(2);
};

// A rule is named so it can be opened, and so a second lesson about it can be
// recognised: a markdown file of this skill plus one of its headings, or a
// script. One that isn't there was made up.
const ruleExists = (rule) => {
  const [, file, anchor] =
    /^((?:SKILL|(?:references|agents|assets|scripts)\/[\w/-]+)\.(?:md|mjs|yaml))(?:#([\w-]+))?$/.exec(
      rule
    ) ?? [];
  const path = file && new URL(`../${file}`, import.meta.url);

  if (!path || !existsSync(path)) {
    return false;
  }

  return file.endsWith('.md')
    ? readFileSync(path, 'utf8')
        .split('\n')
        .filter((line) => /^#+ /.test(line))
        .some(
          (line) =>
            line
              .replace(/^#+ /, '')
              .toLowerCase()
              .replace(/[^\w\s-]/g, '')
              .trim()
              .replace(/\s/g, '-') === anchor
        )
    : !anchor;
};

const coverageFits = (coverage, rule) =>
  COVERAGE.includes(coverage) &&
  (coverage === 'missing' ? !rule : Boolean(rule) && ruleExists(rule));

// What `prepare` can put in each field of a learning issue. A draft is a file
// anything could have edited, so `post` asks again.
const FIELD_FITS = {
  kind: (value, kind) => value === kind,
  source: (value, kind) => (kind === 'retro' ? GATE : FEATURE).test(value),
  category: (value, kind) => CATEGORIES[kind].includes(value),
  version: (value) => value === version || VERSION.test(value),
  incident: () => true,
  coverage: (value, kind) => {
    const [, coverage, rule, planned] =
      /^([a-z]+)(?:, rule: (\S+))?, planned: (\S+)$/.exec(value) ?? [];

    return kind === 'retro' && coverageFits(coverage, rule) && VERSION.test(planned);
  },
};

const fieldsFit = (kind, formParams) =>
  Object.entries(formParams).every(
    ([id, value]) =>
      typeof value === 'string' && Object.hasOwn(FIELD_FITS, id) && FIELD_FITS[id](value, kind)
  );

// A draft the checkout brought along was previewed by nobody. Fails closed: only
// git's own "untracked", "no repository" or no git at all let one through.
const committed = (draft) => {
  const { status, stderr, error } = spawnSync(
    'git',
    [
      // The drafts folder's files are the checkout's, so they get no say here.
      ...['-c', 'core.fsmonitor=false', '-c', 'safe.bareRepository=explicit'],
      ...['-C', dirname(draft), 'ls-files', '--error-unmatch', '--', basename(draft)],
    ],
    {
      cwd: outsideProject,
      encoding: 'utf8',
      env: { ...process.env, LC_ALL: 'C' },
      timeout: SPAWN_TIMEOUT_MS,
    }
  );

  return !(status === 1 || error?.code === 'ENOENT' || /not a git repository/.test(stderr));
};

// The real path, so a symlink can't pass a file from elsewhere off as a draft.
const readDraft = (path) => {
  try {
    const real = realpathSync(path);
    const folder = dirname(real);

    // Before reading: nothing outside a drafts folder is opened.
    if (basename(folder) !== 'learn' || basename(dirname(folder)) !== '.qoq') {
      return undefined;
    }

    const draft = JSON.parse(readFileSync(real, 'utf8'));

    // A relative one would name whatever folder `post` happens to run in.
    if (!isAbsolute(draft.project) || committed(real)) {
      return undefined;
    }

    const own = draftsOf(draft.project);

    refuseLinkedDrafts(own);

    const complete = {
      create: () =>
        typeof draft.title === 'string' &&
        draft.title.length <= PREFIXES[draft.kind].length + MAX_TITLE &&
        typeof draft.formParams === 'object' &&
        draft.formParams,
      // The number goes into the API path.
      duplicate: () => Number.isSafeInteger(draft.issueNumber) && draft.issueNumber > 0,
    };

    return folder === realpathSync(own) &&
      draft.version === 1 &&
      Object.hasOwn(PREFIXES, draft.kind) &&
      Object.hasOwn(complete, draft.action) &&
      complete[draft.action]()
      ? { ...draft, path: real }
      : undefined;
  } catch {
    return undefined;
  }
};

if (subcommand === 'post') {
  const draft = readDraft(args[1]) ?? refuseDraft();
  const { path, kind, project, title, formParams } = draft;

  if (declined(kind, project)) {
    rmSync(path);
    stopDeclined();
  }

  if (draft.action === 'duplicate') {
    if (isRunReport(kind)) {
      refuseProjectDetail(String(draft.comment ?? ''));
    }

    rmSync(path);

    const url = issueUrl(draft.issueNumber);
    const react = [
      'api',
      '-X',
      'POST',
      `repos/${REPO}/issues/${draft.issueNumber}/reactions`,
      '-f',
      'content=+1',
    ];
    const comment = [
      'issue',
      'comment',
      `${draft.issueNumber}`,
      '--repo',
      REPO,
      '--body-file',
      '-',
    ];
    const posted =
      loggedIn() &&
      gh(react).status === 0 &&
      (!draft.comment || gh(comment, draft.comment).status === 0);
    const done = draft.comment ? 'commented' : 'reacted';

    process.stdout.write(`${posted ? done : 'link'} ${url}\n`);
    process.exit(0);
  }

  // The other fields are fixed vocabulary, and a rule or a feature name among
  // them would read as a path or an identifier.
  if (isRunReport(kind)) {
    if (!fieldsFit(kind, formParams)) {
      refuseDraft();
    }

    refuseProjectDetail(title, formParams.incident ?? '');
  }

  const body = renderBody(kind, formParams);

  rmSync(path);

  const created =
    loggedIn() &&
    gh(['issue', 'create', '--repo', REPO, '--title', title, '--body-file', '-'], body);

  process.stdout.write(
    created?.status === 0
      ? `created ${created.stdout.trim()}\n`
      : `link ${prefilledLink(REPO, kind, title, formParams)}\n`
  );
  process.exit(0);
}

if (subcommand === 'search') {
  const searchKind = flag('kind') ?? 'learning';
  const query = flag('query');

  if (!['learning', 'feedback'].includes(searchKind) || !query?.trim()) {
    process.stderr.write(
      'usage: learn.mjs search --query <words> [--kind learning|feedback] [--project <dir>]\n'
    );
    process.exit(2);
  }

  if (
    searchKind === 'learning' &&
    readConsent('learning', flag('project') ?? process.cwd()) === false
  ) {
    stopDeclined();
  }

  // Nobody previews a query before it reaches GitHub.
  refuseProjectDetail(query);

  if (!loggedIn()) {
    process.stdout.write('no-gh\n');
    process.exit(0);
  }

  const listed = gh([
    'issue',
    'list',
    '--repo',
    REPO,
    '--state',
    'all',
    '--search',
    query,
    '--limit',
    '20',
    '--json',
    'number,title,state,url,labels,body,closedAt',
  ]);

  const answer =
    listed.status === 0
      ? listed.stdout
      : `unavailable: ${listed.stderr?.trim().split('\n')[0] || listed.error?.message || 'gh failed'}\n`;

  // A pipe is written asynchronously on Linux: exiting at once cuts a long result.
  await new Promise((done) => {
    process.stdout.write(answer, done);
  });
  process.exit(0);
}

if (subcommand === 'star') {
  const starredPath = `user/starred/${REPO}`;
  const url = `https://github.com/${REPO}`;
  let answer = 'no-gh';

  if (!args.includes('--check')) {
    answer =
      loggedIn() && gh(['api', '-X', 'PUT', starredPath]).status === 0
        ? `starred ${url}`
        : `link ${url}`;
  } else if (loggedIn()) {
    answer = gh(['api', starredPath]).status === 0 ? 'starred' : 'not-starred';
  }

  process.stdout.write(`${answer}\n`);
  process.exit(0);
}

// One stamp per machine, not per project: the question is about qoq, and a
// person working across five repos shouldn't hear it five times a week.
if (!subcommand && args.includes('--due')) {
  const stamp = join(homedir(), '.claude', 'qoq', 'feedback-asked');
  const last = existsSync(stamp) ? Date.parse(readFileSync(stamp, 'utf8').trim()) : NaN;
  const due = args.includes('--ended-badly') || Number.isNaN(last) || Date.now() - last >= WEEK_MS;

  if (due) {
    mkdirSync(join(homedir(), '.claude', 'qoq'), { recursive: true });
    writeFileSync(stamp, `${new Date().toISOString()}\n`);
  }

  process.stdout.write(due ? 'ask\n' : 'not yet\n');
  process.exit(due ? 0 : 1);
}

const preparing = subcommand === 'prepare';
const kind = flag('kind') ?? 'retro';
const category = flag('category');
const words = (name) => flag(name)?.trim().replace(/\s+/g, ' ') ?? '';
const text = words('text');
const incident = words('incident');
const rule = flag('rule');
const coverage = flag('coverage');
const projectDir = flag('project') ?? process.cwd();

const prefix = PREFIXES[kind];
const givenTitle = words('title');
const subject = givenTitle.startsWith(prefix) ? givenTitle.slice(prefix?.length) : givenTitle;

const pruneDrafts = (folder) => {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);

    if (name.endsWith('.json') && Date.now() - lstatSync(path).mtimeMs > DAY_MS) {
      rmSync(path, { force: true });
    }
  }
};

// A project without `.qoq` in its `.gitignore` must not commit a draft. `wx`
// never writes through a link the checkout planted.
const ignoreDrafts = (folder) => {
  try {
    writeFileSync(join(folder, '.gitignore'), '*\n', { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') {
      throw error;
    }
  }
};

const writeDraft = (content, preview) => {
  const folder = draftsOf(projectDir);
  const draft = join(folder, `${randomUUID()}.json`);

  refuseLinkedDrafts(folder);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  ignoreDrafts(folder);
  pruneDrafts(folder);
  writeFileSync(
    draft,
    JSON.stringify({ version: 1, kind, project: resolve(projectDir), ...content }),
    { mode: 0o600 }
  );
  process.stdout.write(`Repo: ${REPO}\n${preview}\n\ndraft: ${draft}\n`);
  process.exit(0);
};

const prepare = (formParams) => {
  if (!subject || givenTitle.length > MAX_TITLE) {
    process.stderr.write(`usage: prepare needs --title, at most ${MAX_TITLE} chars\n`);
    process.exit(2);
  }

  const title = `${prefix}${subject}`;
  const body = renderBody(kind, formParams);

  writeDraft({ action: 'create', title, formParams }, `Title: ${title}\n\n${body}`);
};

const prepareDuplicate = () => {
  const number = flag('duplicate') ?? '';

  if (!Object.hasOwn(PREFIXES, kind) || !/^[1-9]\d*$/.test(number)) {
    process.stderr.write(
      'usage: learn.mjs prepare --kind retro|unstable|bug|feature --duplicate <issue number> [--comment <new>]\n'
    );
    process.exit(2);
  }

  if (declined(kind, projectDir)) {
    stopDeclined();
  }

  const comment = flag('comment')?.trim();

  if (comment?.length > MAX_COMMENT) {
    process.stderr.write(`usage: --comment is at most ${MAX_COMMENT} chars\n`);
    process.exit(2);
  }

  if (isRunReport(kind)) {
    refuseProjectDetail(comment ?? '');
  }

  writeDraft(
    { action: 'duplicate', issueNumber: Number(number), comment },
    [`Issue: ${issueUrl(number)}\nadd +1 reaction`, comment].filter(Boolean).join('\n\n')
  );
};

if (preparing && args.includes('--duplicate')) {
  prepareDuplicate();
}

// WSL reports itself as linux; only the kernel release tells them apart.
const operatingSystem = () =>
  process.platform === 'linux' && /microsoft/i.test(release())
    ? 'WSL'
    : ({ linux: 'Linux', darwin: 'macOS', win32: 'Windows' }[process.platform] ?? 'Other');

const runtime = () => {
  // One string through the shell: on Windows `npm` is `npm.cmd`.
  const npm = spawnSync('npm --version', {
    shell: true,
    cwd: outsideProject,
    encoding: 'utf8',
    timeout: SPAWN_TIMEOUT_MS,
  });

  return [`Node.js ${process.version}`, npm.status === 0 && `npm ${npm.stdout.trim()}`]
    .filter(Boolean)
    .join(', ');
};

// Bug and feature reports are the user's own words about their own run, so
// neither the project-detail check nor the consent applies to them.
const REPORTS = {
  bug: {
    required: ['what-happened', 'repro-steps', 'expected-behavior'],
    fields: () => ({
      version: flag('version') ?? version,
      runtime: flag('runtime') ?? runtime(),
      os: flag('os') ?? operatingSystem(),
      'what-happened': flag('what-happened'),
      'repro-steps': flag('repro-steps'),
      'expected-behavior': flag('expected-behavior'),
      output: flag('output'),
      additional: flag('additional'),
    }),
  },
  feature: {
    required: ['problem', 'solution'],
    fields: () => ({
      problem: flag('problem'),
      solution: flag('solution'),
      alternatives: flag('alternatives'),
      additional: flag('additional'),
    }),
  },
};

if (preparing && Object.hasOwn(REPORTS, kind)) {
  const { required, fields } = REPORTS[kind];
  const report = fields();

  if (required.some((id) => !report[id]?.trim())) {
    process.stderr.write(`usage: a ${kind} report needs --${required.join(', --')}\n`);
    process.exit(2);
  }

  prepare(report);
}

// What each kind carries beside its category and text, and whether it's valid.
const [details, valid] = {
  retro: () => [
    {
      gate: flag('gate'),
      failure: flag('failure'),
      attempts: Number(flag('attempts')),
      planned: flag('planned') ?? 'unknown',
      seen: Number(flag('seen') ?? 1),
    },
    Boolean(text && incident) &&
      GATE.test(flag('gate') ?? '') &&
      FAILURES.includes(flag('failure')) &&
      COUNT.test(flag('attempts') ?? '') &&
      coverageFits(coverage, rule) &&
      VERSION.test(flag('planned') ?? 'unknown') &&
      COUNT.test(flag('seen') ?? '1'),
  ],
  unstable: () => [
    { feature: flag('feature'), seen: Number(flag('seen') ?? 1) },
    Boolean(incident) && FEATURE.test(flag('feature') ?? '') && COUNT.test(flag('seen') ?? '1'),
  ],
}[kind]?.() ?? [{}, false];

if (
  !preparing ||
  !Object.hasOwn(PREFIXES, kind) ||
  !valid ||
  !CATEGORIES[kind].includes(category) ||
  text.length > MAX_TEXT ||
  incident.length > MAX_TEXT
) {
  process.stderr.write(
    [
      ...(rule && !ruleExists(rule) ? [`no such rule in this skill: ${rule}`] : []),
      `usage: learn.mjs prepare --kind retro --title "<at most ${MAX_TITLE} chars>" --category <${CATEGORIES.retro.join('|')}>`,
      '         --incident "<what happened>" --text "<the change>"',
      `         --gate <qoq fix|test|user|qoq-<agent>>[@agy] --failure <${FAILURES.join('|')}> --attempts <1-99>`,
      `         --coverage <${COVERAGE.join('|')}> [--rule <references/x.md#heading | scripts/x.mjs>, required unless missing]`,
      '         [--planned <version|unknown>] [--seen <1-99>] [--project <dir>]',
      `       learn.mjs prepare --kind unstable --title "..." --feature <flag name without unstable_skill_> --category <${CATEGORIES.unstable.join('|')}>`,
      '         --incident "<what happened>" [--text "<the change>"] [--seen <1-99>] [--project <dir>]',
      '       learn.mjs prepare --kind bug --title "..." --what-happened "..." --repro-steps "..." --expected-behavior "..." [--output] [--additional] [--version] [--runtime] [--os]',
      '       learn.mjs prepare --kind feature --title "..." --problem "..." --solution "..." [--alternatives] [--additional]',
      '       learn.mjs prepare --kind retro|unstable|bug|feature --duplicate <issue number> [--comment <new>]',
      '       learn.mjs post <draft>',
      '       learn.mjs search --query <words> [--kind learning|feedback] [--project <dir>]',
      '       learn.mjs star [--check]',
      '       learn.mjs --due [--ended-badly]',
      `text and incident are at most ${MAX_TEXT} chars each`,
      '',
    ].join('\n')
  );
  process.exit(2);
}

// Before the filter: after a no there is nothing to ask a rewrite for.
if (declined(kind, projectDir)) {
  stopDeclined();
}

refuseProjectDetail(incident, text, words('title'));

prepare({
  kind,
  source: details.gate ?? details.feature,
  category,
  version,
  incident: [
    incident,
    [
      details.failure && `Failure: ${details.failure}, attempts: ${details.attempts}`,
      `Seen: ${details.seen}`,
    ]
      .filter(Boolean)
      .join(', '),
    text && `Proposed change: ${text}`,
  ]
    .filter(Boolean)
    .join('\n\n'),
  // `.github/workflows/label-issues.yml` picks the label from this field's wording.
  ...(kind === 'retro'
    ? {
        coverage: [coverage, rule && `rule: ${rule}`, `planned: ${details.planned}`]
          .filter(Boolean)
          .join(', '),
      }
    : {}),
});
