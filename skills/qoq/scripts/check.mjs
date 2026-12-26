#!/usr/bin/env node
// The gate: the project's own `qoq:check`, turned into one digest.
//
// This replaced the `qoq-checker` agent, whose whole job was copying commands:
// decide whether the reports are current, run the check if they aren't, print
// the digest. A script does that the same way every time, runs at no model tier,
// and the agent's "never edit" guard isn't needed because nothing here edits source.
//
// The project's `qoq:check` script is the source of truth for what runs, so its
// `--skip-<tool>` flags hold. Only that name is read: guessing at `lint` or
// `foo:check` is how unrelated flags would quietly change the gate. `--json` is
// appended through `npm run qoq:check -- …`, which is why the script must be a
// single `qoq --check …` command.
//
// The ticket form (`--skip-knip`) doesn't run that script: it runs `qoq staged`
// over the scope, with the script's own flags forwarded, so a ticket pays for its
// files and not the repo's. Knip is skipped there — its answer is false
// mid-milestone — and the milestone gate's full run is where it is true.
// Periodic tools never run in `staged`. A script flag `staged`
// doesn't take is no verdict rather than a gate quietly running something else.
//
// What it does that no npm script can:
//   - reuse: skips the run when the reports are newer than the scope, and the
//     marker says the same mode and script body wrote them. A ticket run leaves
//     no knip report, so a full verdict must never be built on it, and the other
//     way round. A ticket run also records its files, and is reused only for
//     files among them. An unparsable report drops the marker, so the next run redoes it
//   - empties the report files before a run. A tool the script skips writes no
//     report, and a leftover from an earlier run would put its stale findings
//     back in the digest
//   - builds first when the CLI is a workspace symlink, or the gate checks
//     yesterday's build
//   - a crash header: the CLI reports a thrown tool as a bare "Unknown error!"
//     and writes no report, so a tool with no section would otherwise read clean
//
//   - a baseline for `bump`: `--baseline-init <file>` writes the findings the
//     tree already has, `--baseline <file>` then shows only what a patch added.
//     Keys are tool, rule and file, never a line, because a patch moves lines.
//     The file sits in the report dir, so a patch that upgrades the CLI itself
//     deletes it. A missing baseline is no verdict: a fresh one would hide that
//     patch's own findings.
//
// Usage:   node check.mjs <report-dir> [--skip-knip] [--baseline[-init] <file>] [<scope...>]
//   run from the project root. <report-dir> is cli.yaml's `reports`.
//   <scope...>  files or directories the verdict is about; defaults to `.`.
//               In the full form it only decides reuse, so a wider scope is
//               never wrong, just re-runs more often. In the ticket form it is
//               what `staged` checks, and it is required.
//
// A ticket whose files are all deleted, or that every tool skipped, is exit 0
// with a line saying so.
//
// Exit code: 0 no findings, 3 findings, 2 no verdict (no `qoq:check`, a failed
// build, a CLI crash, no reports at all, or an unparsable report). Findings are 3, not 1, because 1 is
// what node exits with when it can't start this script at all (a wrong path, a
// wrong working directory). Anything but 0 or 3 is no verdict, never PASS.

import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { reportsCurrent } from './reports-current.mjs';

const MARKER = '.qoq-check.json';
const SUMMARIZE = fileURLToPath(new URL('summarize.mjs', import.meta.url));
const LINK = join('node_modules', '@ladamczyk', 'qoq-cli');

const args = process.argv.slice(2);
const skipKnip = args.includes('--skip-knip');
const baselineAt = args.findIndex((a) => a === '--baseline' || a === '--baseline-init');
const baselineInit = args[baselineAt] === '--baseline-init';
const baselineFile = baselineAt === -1 ? undefined : args[baselineAt + 1];
const [reportDir, ...given] = args.filter(
  (a, i) => a !== '--skip-knip' && (baselineAt === -1 || (i !== baselineAt && i !== baselineAt + 1))
);
const scope = given.length ? given : ['.'];

const fail = (message) => {
  process.stderr.write(`qoq check: ${message}\n`);
  process.exit(2);
};

if (!reportDir || (baselineAt !== -1 && !baselineFile)) {
  fail('usage: check.mjs <report-dir> [--skip-knip] [--baseline[-init] <file>] [<scope...>]');
}
if (baselineFile && !baselineInit && !existsSync(baselineFile)) {
  fail(
    `no baseline at ${baselineFile}. It was removed mid-run, and taking a new one now ` +
      "would hide that patch's findings."
  );
}

const script = existsSync('package.json')
  ? JSON.parse(readFileSync('package.json', 'utf8')).scripts?.['qoq:check']
  : undefined;

if (!script) {
  fail(
    'no "qoq:check" script in package.json. Add "qoq:check": "qoq --check" ' +
      '(with any --skip-<tool> flags the project wants) — the gate runs that script and no other.'
  );
}

// `qoq --check` plus the flags `qoq staged` also takes; anything else can't be
// forwarded faithfully.
const stagedArgs = (body) => {
  const [bin, ...tokens] = body.trim().split(/\s+/);
  const out = new Set(['--json', '--skip-knip']);
  if (bin !== 'qoq' || !tokens.includes('--check')) {
    fail(
      `the ticket gate needs "qoq:check" to be a single \`qoq --check …\` command, got: ${body}`
    );
  }
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '--check') {
      continue;
    }
    if (
      /^--skip-[a-z-]+$/.test(token) ||
      ['--disable-cache', '--config-hints', '--silent'].includes(token)
    ) {
      out.add(token);
    } else if (token === '--concurrency' && tokens[i + 1]) {
      out.add(`--concurrency=${tokens[++i]}`);
    } else if (token.startsWith('--concurrency=')) {
      out.add(token);
    } else {
      fail(
        `"qoq:check" flag ${token} has no \`qoq staged\` equivalent, so the ticket gate can't run it.`
      );
    }
  }
  return [...out];
};

const mode = skipKnip ? 'ticket' : 'full';
const forwarded = skipKnip ? stagedArgs(script) : [];

// `staged --json` arrived in qoq-cli 6.4.1. Older, it's rejected and writes no
// reports, so the gate refuses up front rather than reading an empty digest.
const STAGED_JSON = [6, 4, 1];
const cliVersion = () => {
  try {
    return JSON.parse(readFileSync(join(LINK, 'package.json'), 'utf8')).version;
  } catch {
    return undefined;
  }
};
const atLeast = (version, min) => {
  const parts = version.split('.').map((n) => parseInt(n, 10));
  const i = min.findIndex((n, j) => parts[j] !== n);
  return i === -1 || parts[i] > min[i];
};

if (skipKnip) {
  const version = cliVersion();
  if (!version || !atLeast(version, STAGED_JSON)) {
    fail(
      `the ticket gate needs @ladamczyk/qoq-cli >= ${STAGED_JSON.join('.')} for \`qoq staged --json\`; ` +
        `installed: ${version ?? 'none'}. Upgrade it, e.g. \`npm install -D @ladamczyk/qoq-cli@latest\`.`
    );
  }
}

if (skipKnip && !given.length) {
  fail("the ticket form needs the ticket's files: check.mjs <report-dir> --skip-knip <file...>");
}
// Nothing left to check is a verdict: without this a deletion-only ticket reads as no reports.
if (skipKnip && !given.some((f) => existsSync(f))) {
  process.stdout.write(
    `gate: qoq:check → ${script} (ticket)\nnone of the files exist, so only deletions are left: nothing to check: ${given.join(', ')}\n`
  );
  process.exit(0);
}

const markerPath = join(reportDir, MARKER);
const readMarker = () => {
  try {
    return JSON.parse(readFileSync(markerPath, 'utf8'));
  } catch {
    return undefined;
  }
};

const marker = readMarker();

// Ticket reports cover only the files they were written over, and a deleted file
// leaves no mtime to go stale by.
const files = skipKnip ? given.map((f) => resolve(f)) : undefined;
const covered = !files || files.every((f) => existsSync(f) && marker?.files?.includes(f) === true);
const reuse =
  marker?.mode === mode &&
  marker?.script === script &&
  covered &&
  reportsCurrent(reportDir, scope).current;

let runStatus;
let crashed;
let crashedStderr = [];

if (!reuse) {
  if (existsSync(reportDir)) {
    for (const name of readdirSync(reportDir)) {
      if (name.endsWith('-report.json') || name === MARKER) {
        rmSync(join(reportDir, name), { force: true });
      }
    }
  }

  if (existsSync(LINK) && lstatSync(LINK).isSymbolicLink()) {
    const build = spawnSync('npm', ['run', 'build'], { stdio: 'ignore' });
    if (build.status !== 0) {
      fail(
        `\`npm run build\` failed (exit ${build.status}); the CLI is a workspace link and can't run unbuilt.`
      );
    }
  }

  // stderr is piped so an exit 2's reason (a missing package's install hint) survives.
  const spawnOptions = { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' };
  const run = skipKnip
    ? spawnSync(
        'npx',
        ['--no', 'qoq', 'staged', ...forwarded, '--output', reportDir, ...given],
        spawnOptions
      )
    : spawnSync(
        'npm',
        ['run', '-s', 'qoq:check', '--', '--json', '--output', reportDir],
        spawnOptions
      );
  runStatus = run.status;
  if (run.status !== 0 && run.status !== 1) {
    crashed = run.status ?? run.signal;
    crashedStderr = (run.stderr ?? '').trim().split('\n').filter(Boolean).slice(-20);
  } else if (existsSync(reportDir)) {
    writeFileSync(markerPath, `${JSON.stringify({ mode, script, files })}\n`);
  }
}

const header = `gate: qoq:check → ${script}${
  skipKnip ? ` → qoq staged ${forwarded.join(' ')} <scope> (ticket: knip skipped)` : ''
}${reuse ? ' (reports reused)' : ''}\n`;
// Spawned, not imported: summarize.mjs is a top-level script, and its exit code
// (0 none, 1 findings, 2 no reports) is the verdict.
// A clean `staged` run that wrote nothing skipped every tool: a docs-only ticket.
const hasReports =
  existsSync(reportDir) && readdirSync(reportDir).some((n) => n.endsWith('-report.json'));
if (skipKnip && !reuse && runStatus === 0 && !hasReports) {
  process.stdout.write(`${header}every tool skipped: nothing to check in these files\n`);
  process.exit(0);
}

const digest = spawnSync(process.execPath, [SUMMARIZE, reportDir], { encoding: 'utf8' });
const text = `${digest.stdout}${digest.stderr}`;
const code = digest.status;

// Reusing a report that can't be read would repeat the no verdict forever.
if (code === 2) {
  rmSync(markerPath, { force: true });
}

if (crashed !== undefined) {
  const relayed = crashedStderr.map((line) => `  stderr: ${line}\n`).join('');
  process.stdout.write(
    `${header}⚠ qoq CLI crashed (exit ${crashed}) — a tool with no section below did not run, it did not pass\n${relayed}\n${text}`
  );
  process.exit(2);
}

if (baselineFile && code !== 2) {
  // One line per finding, `tool rule location message`; the key drops the line.
  const flat = spawnSync(process.execPath, [SUMMARIZE, reportDir, '--flat'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((l) => l && !/^\d+ finding\(s\)$/.test(l));
  const keyOf = (line) => {
    const [tool, rule, loc = ''] = line.split(' ');
    return `${tool}\t${rule}\t${loc.replace(/:\d+(-\d+)?$/, '')}`;
  };
  if (baselineInit) {
    writeFileSync(baselineFile, `${[...new Set(flat.map(keyOf))].join('\n')}\n`);
  } else {
    const known = new Set(readFileSync(baselineFile, 'utf8').split('\n').filter(Boolean));
    const fresh = flat.filter((l) => !known.has(keyOf(l)));
    process.stdout.write(
      `${header}baseline: ${flat.length - fresh.length} finding(s) hidden, already there before the first patch\n` +
        `${fresh.join('\n')}${fresh.length ? '\n' : ''}${fresh.length} new finding(s)\n`
    );
    process.exit(fresh.length ? 3 : 0);
  }
}

(code === 2 ? process.stderr : process.stdout).write(`${header}${text}`);
process.exit(code === 1 ? 3 : code);
