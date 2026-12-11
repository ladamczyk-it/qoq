#!/usr/bin/env node
// The next ticket's brief, straight from the plan files, so `execute` never
// re-reads a milestone file whose Logs grow with every transition, and never
// hand-copies what the dispatch must carry verbatim.
//
// Usage:   node ticket-brief.mjs <plan dir> [--union]
//   prints the next milestone, its tickets' status (no Logs), then the next
//   ticket's spec as written (Status to Acceptance criteria, never Execution)
//   and the milestone's Contracts.
//   --union  instead, every file the milestone's ticket commits touched: the
//            scope of the milestone gate's refactor. From git, not the tickets'
//            Files lists, because a developer's `files` can differ from the plan's.
//            Run from the project root.
//
// Next milestone: index.md's first row neither delivered nor withdrawn whose
// local Depends on rows are delivered. A cross-repo `<repo>:M<N>` dependency is
// feature-status.mjs's to judge; it's listed, not judged. Next ticket: an
// `in-progress` one first (a run that died mid-flight), then the first `todo`
// whose dependencies are `done`.
//
// Exit code: 0 printed, 2 a usage error or an unreadable plan.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { closed, delivered, label, list, table } from './feature-state.mjs';

const args = process.argv.slice(2);
const union = args.includes('--union');
const [dir] = args.filter((a) => a !== '--union');

const fail = (message) => {
  process.stderr.write(`ticket-brief: ${message}\n`);
  process.exit(2);
};

if (!dir) {
  fail('usage: ticket-brief.mjs <plan dir> [--union]');
}
const indexPath = join(dir, 'index.md');
if (!existsSync(indexPath)) {
  fail(`no ${indexPath}: a plan is a directory with an index.md`);
}

const rows = table(readFileSync(indexPath, 'utf8'), ['#', 'Milestone', 'Status', 'Depends on']);
const byId = new Map(rows.map((r) => [r['#'], r]));
const local = (deps) => deps.filter((d) => !d.includes(':'));
const next = rows.find(
  (r) =>
    !closed(r.Status) &&
    local(list(r['Depends on'])).every((d) => delivered(byId.get(d)?.Status ?? ''))
);

if (!next) {
  process.stdout.write(
    'no runnable milestone: every row is delivered, withdrawn or waiting on one that is not\n'
  );
  process.exit(0);
}

const file = next.Milestone.match(/\]\(([^)]+)\)/)?.[1];
if (!file || !existsSync(join(dir, file))) {
  fail(`milestone ${next['#']} links no file in ${dir}`);
}
const text = readFileSync(join(dir, file), 'utf8');

// `### Ticket 1.2: Title` up to the next ticket; the spec ends where Execution starts.
const tickets = text
  .split(/^(?=### Ticket )/m)
  .slice(1)
  .map((block) => {
    const heading = block.slice(0, block.indexOf('\n')).replace(/^### Ticket /, '');
    const id = heading.slice(0, heading.indexOf(':'));
    const title = heading.slice(heading.indexOf(':') + 1).trim();
    const field = (name) =>
      block.match(new RegExp(`^- \\*\\*${name}:\\*\\*\\s*(.*)$`, 'm'))?.[1]?.trim() ?? '';
    return {
      id,
      title,
      status: field('Status'),
      dependsOn: list(field('Depends on')).map((d) => d.replace(/^Ticket\s+/i, '')),
      spec: block.split(/^#### Execution/m)[0].trimEnd(),
      commit: block.match(/^\*\*Commit:\*\*.*?\b([0-9a-f]{7,40})\b/m)?.[1],
    };
  });

if (union) {
  const files = new Set();
  for (const { commit } of tickets.filter((t) => t.commit)) {
    const show = spawnSync('git', ['show', '--name-only', '--format=', commit], {
      encoding: 'utf8',
    });
    if (show.status !== 0) {
      fail(`git show ${commit} failed: ${show.stderr.trim()}`);
    }
    show.stdout
      .split('\n')
      .filter(Boolean)
      .forEach((f) => files.add(f));
  }
  process.stdout.write(files.size ? `${[...files].join('\n')}\n` : '');
  process.exit(0);
}

const crossRepo = list(next['Depends on']).filter((d) => d.includes(':'));
const out = [
  `milestone ${next['#']} ${label(next.Milestone)} (${next.Status}) — ${join(dir, file)}`,
  ...(crossRepo.length
    ? [`cross-repo dependencies, for feature-status.mjs: ${crossRepo.join(', ')}`]
    : []),
  ...tickets.map((t) => `  ${t.id} ${t.status} ${t.title}`),
];

const done = new Set(tickets.filter((t) => t.status === 'done').map((t) => t.id));
const ticket =
  tickets.find((t) => t.status === 'in-progress') ??
  tickets.find((t) => t.status === 'todo' && t.dependsOn.every((d) => done.has(d)));

if (!ticket) {
  out.push(
    '',
    'no runnable ticket: every ticket is done or blocked, so the milestone gate is next'
  );
} else {
  const contracts = text.match(
    /^\*\*Contracts:\*\*([\s\S]*?)(?=^\*\*(Visual sign-off|Scenarios|External):\*\*|^## )/m
  );
  out.push(
    '',
    `next: ticket ${ticket.id}`,
    '',
    ticket.spec,
    '',
    `**Contracts:**${(contracts?.[1] ?? ' none').trimEnd()}`
  );
}
process.stdout.write(`${out.join('\n')}\n`);
