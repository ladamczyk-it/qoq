#!/usr/bin/env node
// Where `execute` cuts its stacked PRs. Counting lines and picking the delivery
// commit to cut at is arithmetic, so it's here and not left to the lead.
//
// Usage (from the project root, on the plan's branch):
//   node pr-slice.mjs preflight
//     `off`, `ready`, `setup: <what to install or authorize>` or
//     `branches-only: <why>`.
//   node pr-slice.mjs cut <plan dir> [--final]
//     Run after each `docs(plan): deliver M<N>`, and once with --final when the
//     run's last commit is in. Creates `<branch>-<k>` at each cut, then prints:
//       base <branch>                    what the bottom PR targets
//       cut <branch> <sha> M1,M2 <lines> [oversized]
//       wait <lines>/<target>            not enough for a PR yet
//       top <branch> M3 <lines>          --final: the last PR is the plan branch
//       stack <branch>…                  every PR head, bottom to top
//       blocked-by <branch> <repo>:M<N> <PR url, or `branch <name>`>
//
// `prLines` in qoq.config is the target (default 1000); `false` prints `off`.
// A cut is allowed only after a releasable milestone. Over the target, it lands
// on the latest earlier releasable delivery that fits (else the earliest one),
// so a PR can open one milestone late but needs no size estimate. In a repo's
// share of a feature, a releasable milestone another repo depends on is cut at
// once, whatever its size, so that repo has a PR to point at.
//
// The plan index's `**Base branch:**` is where the stack starts; without it, the
// default branch.
//
// Exit code: 0 printed, 2 a usage error or unreadable git/plan state.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { loadFeature } from './feature-files.mjs';
import { list, table } from './feature-state.mjs';
import { resolvedConfig } from './future-flags.mjs';

const MIN_GH = '2.90.0';
const MIN_STACK = '0.3.0';
const TARGET = 1000;

const EXCLUDE = [
  'plans',
  'package-lock.json',
  '**/package-lock.json',
  '**/npm-shrinkwrap.json',
  '**/yarn.lock',
  '**/pnpm-lock.yaml',
  '**/bun.lock',
  '**/bun.lockb',
  '**/*.snap',
  '**/__snapshots__/**',
]
  .map((path) => `:(top,exclude,glob)${path}`)
  .concat(':(exclude,attr:linguist-generated)', ':(exclude,attr:linguist-generated=true)');

const fail = (message) => {
  process.stderr.write(`pr-slice: ${message}\n`);
  process.exit(2);
};

const run = (command, args) => spawnSync(command, args, { encoding: 'utf8' });

const git = (...args) => {
  const out = run('git', args);
  if (out.status !== 0) {
    fail(`git ${args.join(' ')} failed: ${out.stderr.trim()}`);
  }
  return out.stdout.trim();
};

const exists = (ref) => run('git', ['rev-parse', '--verify', '--quiet', ref]).status === 0;

const older = (version, minimum) =>
  version.localeCompare(minimum, undefined, { numeric: true }) < 0;

// The line target, or why there are no pull requests. An unreadable config could
// hold `prLines: false`, so it never pushes.
const prLines = () => {
  const { config, notice } = resolvedConfig(process.cwd());
  if (notice) {
    return { off: `branches-only: ${notice}` };
  }
  if (config.prLines === false) {
    return { off: 'off' };
  }
  return { target: config.prLines > 0 ? config.prLines : TARGET };
};

const preflight = () => {
  const { off } = prLines();
  if (off) {
    return off;
  }
  if (run('git', ['remote', 'get-url', 'origin']).status !== 0) {
    return 'branches-only: no `origin` remote';
  }
  const gh = run('gh', ['--version']).stdout?.match(/gh version (\d+\.\d+\.\d+)/)?.[1];
  if (!gh || older(gh, MIN_GH)) {
    return `setup: install gh >= ${MIN_GH} from https://cli.github.com (found ${gh ?? 'none'})`;
  }
  const stack = run('gh', ['extension', 'list']).stdout?.match(
    /github\/gh-stack\s+v?(\d+\.\d+\.\d+)/
  )?.[1];
  if (!stack) {
    return 'setup: run `gh extension install github/gh-stack`';
  }
  if (older(stack, MIN_STACK)) {
    return `setup: gh-stack ${stack} is older than ${MIN_STACK}, run \`gh extension upgrade stack\``;
  }
  if (run('gh', ['auth', 'status']).status !== 0) {
    return 'setup: run `gh auth login`';
  }
  const repo = run('gh', ['repo', 'view', '--json', 'mergeCommitAllowed']);
  if (repo.status !== 0) {
    return 'branches-only: gh reads no GitHub repository from `origin`';
  }
  if (!JSON.parse(repo.stdout).mergeCommitAllowed) {
    return 'branches-only: the repository forbids merge commits, which stacked PRs rely on';
  }
  return 'ready';
};

const defaultBranch = () => {
  const head = run('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).stdout.trim();
  const found = [head, 'origin/main', 'origin/master', 'main', 'master'].find(
    (ref) => ref && exists(ref)
  );
  return found ?? fail('no default branch: run `git remote set-head origin --auto`');
};

const size = (from, to) =>
  git('diff', '--numstat', `${from}...${to}`, '--', ...EXCLUDE)
    .split('\n')
    .reduce((sum, line) => {
      const [added, deleted] = line.split('\t').map((n) => Number(n) || 0);
      return sum + added + (deleted ?? 0);
    }, 0);

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');

const RELEASABLE = /^\*\*Releasable:\*\*\s*yes\b/m;

// The milestones of this repo that may be cut after, `M<N>` → true.
const releasable = (dir, index) =>
  new Map(
    table(index, ['#', 'Milestone']).map((row) => {
      const file = row.Milestone.match(/\]\(([^)]+)\)/)?.[1];
      return [row['#'], Boolean(file) && RELEASABLE.test(read(join(dir, file)))];
    })
  );

// A repo's share of a feature: what the other repos wait on here, and what each
// milestone here waits on there.
const crossRepo = (index) => {
  const slug = index.match(/^\*\*Feature:\*\*\s*([\w.-]+)/m)?.[1];
  if (!slug) {
    return { needed: new Set(), blockers: () => [] };
  }
  const { root, feature, plans, indexes } = loadFeature(['--root', '..', '--feature', slug]);
  const dirOf = (repo) => resolve(root, repo.path);
  const here = realpathSync(process.cwd());
  const repos = (feature.repos ?? []).map((repo) => ({
    ...repo,
    milestones: indexes[repo.name]
      ? table(indexes[repo.name], ['#', 'Milestone', 'Depends on']).map((row) => ({
          id: row['#'],
          file: row.Milestone.match(/\]\(([^)]+)\)/)?.[1],
          dependsOn: list(row['Depends on']),
        }))
      : [],
  }));
  const me = repos.find((r) => existsSync(dirOf(r)) && realpathSync(dirOf(r)) === here);
  if (!me) {
    fail(`this directory is no repo in ${join(root, 'feature.json')}`);
  }
  const needed = new Set(
    repos
      .flatMap((r) => r.milestones.flatMap((m) => m.dependsOn))
      .filter((d) => d.startsWith(`${me.name}:`))
      .map((d) => d.split(':')[1])
  );
  const pointer = (dep) => {
    const [name, id] = dep.split(':');
    const repo = repos.find((r) => r.name === name);
    const file = repo?.milestones.find((m) => m.id === id)?.file;
    const url = file
      ? read(join(dirOf(repo), plans.get(name), file)).match(/^\*\*PR:\*\*\s*(https:\S+)/m)?.[1]
      : undefined;
    return url ?? `branch feature/${slug} of ${name}`;
  };
  const blockers = (ids) =>
    [
      ...new Set(
        me.milestones
          .filter((m) => ids.includes(m.id))
          .flatMap((m) => m.dependsOn)
          .filter((d) => d.includes(':') && !d.startsWith(`${me.name}:`))
      ),
    ].map((dep) => `${dep} ${pointer(dep)}`);
  return { needed, blockers };
};

const cut = (dir, final) => {
  const { off, target } = prLines();
  if (off === 'off') {
    return off;
  }
  const limit = target ?? TARGET;
  const index = read(join(dir, 'index.md')) || fail(`no ${join(dir, 'index.md')}`);
  const branch = git('symbolic-ref', '--short', 'HEAD');
  const named = index.match(/^\*\*Base branch:\*\*\s*([^\s<]+)/m)?.[1];
  const from = named
    ? ([`origin/${named}`, named].find(exists) ?? fail(`base branch ${named} does not exist`))
    : defaultBranch();
  const marks = releasable(dir, index);
  const { needed, blockers } = crossRepo(index);
  const stack = [];
  while (exists(`refs/heads/${branch}-${stack.length + 1}`)) {
    stack.push(`${branch}-${stack.length + 1}`);
  }
  let base = stack.at(-1) ?? git('merge-base', 'HEAD', from);
  // Delivery commits on the plan branch itself; a fix merged up from a lower
  // slice is a second parent and stays out.
  let deliveries = git('log', '--reverse', '--first-parent', '--format=%H %s', `${base}..HEAD`)
    .split('\n')
    .map((line) => line.match(/^(\w+) docs\(plan\): deliver (M\d+)$/))
    .filter(Boolean)
    .map(([, sha, id]) => ({ sha, id }));

  const out = [`base ${from.replace(/^origin\//, '')}`];
  const blocked = [];
  const note = (name, list) =>
    blocked.push(...blockers(list.map((d) => d.id)).map((b) => `blocked-by ${name} ${b}`));
  const ids = (list) => list.map((d) => d.id).join(',') || '-';

  for (;;) {
    // In --final, the last delivery isn't a candidate: the plan branch is its PR.
    const usable = deliveries.filter(
      (d, i) => marks.get(d.id) && (!final || i < deliveries.length - 1)
    );
    let at;
    if (size(base, 'HEAD') > limit) {
      const earlier = usable.filter((d) => d !== deliveries.at(-1));
      const fits = earlier.filter((d) => size(base, d.sha) <= limit);
      at = fits.at(-1) ?? earlier[0] ?? usable[0];
    }
    at ??= usable.findLast((d) => needed.has(d.id));
    if (!at) {
      break;
    }
    const slice = deliveries.slice(0, deliveries.indexOf(at) + 1);
    const lines = size(base, at.sha);
    const name = `${branch}-${stack.length + 1}`;
    git('branch', name, at.sha);
    out.push(
      `cut ${name} ${at.sha.slice(0, 8)} ${ids(slice)} ${lines}${lines > limit ? ' oversized' : ''}`
    );
    note(name, slice);
    stack.push(name);
    base = name;
    deliveries = deliveries.slice(slice.length);
  }

  const rest = size(base, 'HEAD');
  if (final && rest > 0) {
    out.push(`top ${branch} ${ids(deliveries)} ${rest}${rest > limit ? ' oversized' : ''}`);
    note(branch, deliveries);
    stack.push(branch);
  } else if (!final) {
    out.push(`wait ${rest}/${limit}`);
  }
  out.push(`stack ${stack.join(' ')}`.trim(), ...blocked);
  return out.join('\n');
};

const args = process.argv.slice(2);
const final = args.includes('--final');
const [command, dir] = args.filter((a) => a !== '--final');

if (command === 'preflight') {
  process.stdout.write(`${preflight()}\n`);
} else if (command === 'cut' && dir) {
  process.stdout.write(`${cut(dir, final)}\n`);
} else {
  fail('usage: pr-slice.mjs preflight | cut <plan dir> [--final]');
}
