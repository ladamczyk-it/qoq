#!/usr/bin/env node
// The head of every top-level qoq run: model tiers, usage stats.
//
// Three scripts already own those answers. This runs them in the one order that
// works and prints what the caller should do about each, so the branching lives
// here rather than in SKILL.md, which is loaded on every run of every command
// and was carrying two exit-code tables and a consent procedure to say it.
//
// It composes; it decides nothing they decide. Each child keeps its own
// contract and its own spec, and this file holds only the one rule that is
// genuinely about the sequence:
//
//   - a project holding feature.json is a feature's parent folder, not a repo:
//     one `project` section, and nothing runs.
//
//   - the engines map (agy-engines.mjs) is printed only when an agy role is on,
//     or to carry future-flags.mjs's notice that the CLI is too old to read the
//     switches, so a run with every flag off reads exactly as it did before. `--agy` can't
//     ride on the injected line, which carries no user text into a shell; the
//     main thread re-runs this with `--agy --engines-only` when the user typed it.
//
//   - the `unstable` section names the experimental features the project has
//     on, so only a run that can hit one opens references/unstable.md.
//
// Usage:   node entry.mjs --project <dir> --command <init|fix|refactor|bump|plan|triage|replan|execute|test|compress|document|mermaid|sheriff|review|feedback|doctor> [--agy --engines-only]
//
// Exit code: always 0 — stdout is a section per check, each with what to do, or
// a single `command` section saying how to settle one.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { engines } from './agy-engines.mjs';
import { needsDoctor } from './doctor.mjs';
import { flagOn, futureFlags } from './future-flags.mjs';

const COMMANDS = [
  'init',
  'fix',
  'refactor',
  'bump',
  'plan',
  'triage',
  'replan',
  'execute',
  'test',
  'compress',
  'document',
  'mermaid',
  'sheriff',
  'review',
  'feedback',
  'doctor',
];
const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? undefined : args[index + 1];
};

const project = flag('project') ?? process.cwd();
const command = flag('command');
const agy = args.includes('--agy');
const script = (name) => fileURLToPath(new URL(name, import.meta.url));

// SKILL.md runs this through dynamic context injection, where any non-zero exit
// aborts the skill invocation. A missing or unknown command is the user's to
// settle, so it's a question on stdout — and nothing else runs, least of all
// stats.mjs, which would count a run that has no command yet.
if (!COMMANDS.includes(command)) {
  const given = command
    ? `\`${command}\` is not a command — one of ${COMMANDS.join(', ')}`
    : 'none given';
  process.stdout.write(
    `## command\n${given}.\nACTION: if the request plainly maps to one command, take it and say which in one line; ask only when two or more fit or none does. Then run \`node ${script('entry.mjs')} --project ${project} --command <command>\` yourself and do what it prints.\n`
  );
  process.exit(0);
}

// A feature's parent folder holds feature.json and the repos, but it is not a
// repo: a run here would read the wrong CLAUDE.md and
// qoq.config. It happens when a repo session is launched before its `cd`.
// Stop before anything writes.
if (existsSync(join(project, 'feature.json'))) {
  if (command === 'doctor') {
    process.stdout.write(
      `## project\n${project} holds feature.json — a feature's parent folder, not a repo.\nACTION: only move its feature/ folder: run \`node ${script('doctor.mjs')} check --project ${project}\`, show it, and \`apply\` on the user's yes.\n`
    );
    process.exit(0);
  }

  process.stdout.write(
    `## project\n${project} holds feature.json — a feature's parent folder, not a repo. Nothing was run or written.\nACTION: stop. If a chief of staff launched you, SendMessage it that you started in the parent folder and must be relaunched from inside your repo; otherwise tell the user to run /qoq from inside the repo.\n`
  );
  process.exit(0);
}

// The user typed `--agy`: the head-of-run checks already ran on the injected
// line, so this answers the engines question and nothing else.
if (args.includes('--engines-only')) {
  const lines = engines({ project, command, agy }) ?? [
    'no agy role is on: every role runs on Claude.',
    'ACTION: nothing.',
  ];
  process.stdout.write(`${['## engines', ...lines, ''].join('\n')}\n`);
  process.exit(0);
}

const run = (name, ...extra) =>
  spawnSync(process.execPath, [script(name), '--project', project, ...extra], {
    encoding: 'utf8',
  });

const out = [];
const section = (title, ...body) => out.push(`## ${title}`, ...body, '');

// 1. Models. Silent unless a tier is mapped to a dearer family: zero config
// means zero noise, and a deliberate mapping still gets its one line per run.
const models = run('model-tiers.mjs').stdout.trim();

if (models) {
  section('models', models, 'ACTION: show these lines to the user once, as they are.');
}

// 2. Engines. Silent unless an agy role is on, like models.
const flags = futureFlags(project);
const engineLines = engines({ project, command, agy, flags });

if (engineLines) {
  section('engines', ...engineLines);
}

// Any `unstable_skill_*` key counts, so a new one is covered without a change here.
const unstable = Object.keys(flags.future)
  .filter((key) => key.startsWith('unstable_skill_') && flagOn(flags.future, key))
  .map((key) => key.replace('unstable_skill_', ''));

if (unstable.length > 0) {
  section(
    'unstable',
    unstable.join(' · '),
    'ACTION: when one of these features runs, note every problem in it and report them at the end: references/unstable.md.'
  );
}

// Old files or rules that drifted from the examples. A hint only.
// `init` ends on a full doctor run, so it needs no hint to take one.
if (!['doctor', 'init'].includes(command) && needsDoctor(project)) {
  section(
    'doctor',
    "this project's qoq files or rules are behind this skill.",
    'ACTION: tell the user once, in one line, that `/qoq doctor` updates them, and carry on.'
  );
}

// 3. Stats. Last, so a run that stops earlier is not counted. Exactly
// one invocation: stats.mjs posts as a side effect of being asked, so calling it
// twice to read its answer twice would double every count it exists to keep.
// Inner commands (a `fix` inside `execute`) make their own single call, per
// SKILL.md, so a nested run counts the same as one the user typed.
const stats = spawnSync(process.execPath, [script('stats.mjs'), command, '--project', project], {
  encoding: 'utf8',
});

section(
  'stats',
  stats.stdout.trim(),
  stats.status === 1
    ? `ACTION: ask with AskUserQuestion on the facts above, then \`node ${script('stats.mjs')} ${command} --project ${project} --consent yes|no\`.`
    : 'ACTION: nothing.'
);

process.stdout.write(`${out.join('\n')}\n`);
