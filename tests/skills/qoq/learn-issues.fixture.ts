// The sandbox the `learn.mjs prepare` and `post` specs share. `run` is the only
// way a case starts the script: it isolates HOME, TMPDIR and PATH, so `gh` is
// either the logging fake below or absent, and no case can reach real GitHub.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LEARN = fileURLToPath(new URL('../../../skills/qoq/scripts/learn.mjs', import.meta.url));
const MOCK_QOQ = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mock-qoq.mjs', import.meta.url)
);

const FAKE_GH = `#!${process.execPath}
const { appendFileSync, readFileSync } = require('node:fs');
const argv = process.argv.slice(2);
appendFileSync(process.env.GH_LOG, JSON.stringify({ argv, stdin: readFileSync(0, 'utf8'), host: process.env.GH_HOST, cwd: process.cwd() }) + '\\n');
if (argv[0] === 'auth') process.exit(Number(process.env.GH_AUTH_EXIT ?? 0));
if (argv[1] === 'comment' && process.env.GH_COMMENT_EXIT) process.exit(1);
if (process.env.GH_CREATE_EXIT) process.exit(Number(process.env.GH_CREATE_EXIT));
process.stdout.write('https://github.com/ladamczyk-it/qoq/issues/7\\n');
`;

export const sandbox = { root: '', project: '', home: '', tmp: '', bin: '', log: '' };

export const createSandbox = (): void => {
  sandbox.root = mkdtempSync(join(tmpdir(), 'learn-issues-'));

  for (const name of ['project', 'home', 'tmp', 'bin'] as const) {
    sandbox[name] = join(sandbox.root, name);
    mkdirSync(sandbox[name]);
  }

  sandbox.log = join(sandbox.root, 'gh.log');
  writeFileSync(join(sandbox.bin, 'gh'), FAKE_GH);
  chmodSync(join(sandbox.bin, 'gh'), 0o755);
};

export const removeSandbox = (): void => {
  rmSync(sandbox.root, { recursive: true, force: true });
};

export type TRunOptions = {
  gh?: boolean;
  env?: Record<string, string>;
  cwd?: string;
  timeout?: number;
};

export const run = (
  args: string[],
  { gh = true, env = {}, cwd = sandbox.project, timeout }: TRunOptions = {}
): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [LEARN, ...args], {
    cwd,
    timeout,
    encoding: 'utf8',
    env: {
      HOME: sandbox.home,
      TMPDIR: sandbox.tmp,
      PATH: [...(gh ? [sandbox.bin] : []), dirname(process.execPath)].join(delimiter),
      QOQ_BIN: MOCK_QOQ,
      GH_LOG: sandbox.log,
      ...env,
    },
  });

export type TCall = { argv: string[]; stdin: string; host?: string; cwd?: string };

export const calls = (): TCall[] =>
  existsSync(sandbox.log)
    ? readFileSync(sandbox.log, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as TCall)
    : [];

export type TFlags = Record<string, string>;

export const FLAGS: Record<'retro' | 'unstable' | 'bug' | 'feature', TFlags> = {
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

export const prepare = (
  kind: keyof typeof FLAGS,
  changes: TFlags = {},
  options?: TRunOptions
): SpawnSyncReturns<string> =>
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
      sandbox.project,
    ],
    options
  );

export const draftsDir = (of: string = sandbox.project): string => join(of, '.qoq', 'learn');
export const drafts = (): string[] =>
  existsSync(draftsDir()) ? readdirSync(draftsDir()).filter((name) => name.endsWith('.json')) : [];

export const draftOf = (result: SpawnSyncReturns<string>): string =>
  /^draft: (.+)$/m.exec(result.stdout)?.[1] ?? `no draft: ${result.stderr}`;

export const headings = (output: string): string[] =>
  [...output.matchAll(/^### (.+)$/gm)].map((match) => match[1] as string);

export const post = (
  result: SpawnSyncReturns<string>,
  options?: TRunOptions
): SpawnSyncReturns<string> => run(['post', draftOf(result)], options);

export const creations = (): TCall[] => calls().filter(({ argv }) => argv[0] === 'issue');

export type TDraft = {
  version: number;
  kind: string;
  project: string;
  title: string;
  body?: string;
  formParams: Record<string, string>;
  comment?: string;
};

export const edit = (path: string, change: (draft: TDraft) => void): void => {
  const draft = JSON.parse(readFileSync(path, 'utf8')) as TDraft;

  change(draft);
  writeFileSync(path, JSON.stringify(draft));
};

export const ISSUE_URL = 'https://github.com/ladamczyk-it/qoq/issues/41';
export const REACTION = [
  'api',
  '-X',
  'POST',
  'repos/ladamczyk-it/qoq/issues/41/reactions',
  '-f',
  'content=+1',
];

export const duplicate = (
  kind: string,
  flags: string[] = [],
  number = '41'
): SpawnSyncReturns<string> =>
  run(['prepare', '--kind', kind, '--project', sandbox.project, '--duplicate', number, ...flags]);

export const requests = (): string[][] =>
  calls()
    .filter(({ argv }) => argv[0] !== 'auth')
    .map(({ argv }) => argv);
