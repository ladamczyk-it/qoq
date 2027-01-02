#!/usr/bin/env node
// The mechanical half of `qoq doctor`: .gitignore, .claude/settings.json, the
// move into .qoq/ and the example rules. Everything that needs judgment is
// references/doctor.md's.
//
// Usage:   node doctor.mjs <check|apply> --project <dir>
//
// `check` writes nothing. `apply` does what `check` listed, never overwrites a
// file, and can be run again. Exit code: 0, or 2 on bad usage.

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  lstatSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORE = ['.claude/skills', '*.local.json', '*.local.md', '.qoq'];
const OLD_IGNORE = ['.qoq/cache', '.qoq/reports', '.qoq/discovery.json'];
const MARKETPLACE = {
  source: { source: 'github', repo: 'ladamczyk-it/qoq' },
  autoUpdate: true,
};
const PLUGIN = 'qoq@qoq-agent-skills';
const RULES = '.claude/rules';
// Written from the project itself, so they have no example to drift from.
const DRAFTED = ['qoq-scripts.md', 'qoq-structure.md'];
const ASSETS = fileURLToPath(new URL('../assets/rules/', import.meta.url));

const list = (directory) =>
  existsSync(directory) ? readdirSync(directory, { withFileTypes: true }) : [];

const spelling = (line) =>
  line
    .trim()
    .replace(/^(\*\*\/|\/)/, '')
    .replace(/(\/\*\*|\/\*|\/)$/, '');

const isRootPlans = (line) => /^\/plans(?:\/(?:\*\*|\*)?)?$/.test(line.trim());
const isRootAgents = (line) => /^\/?\.claude\/agents(?:\/(?:\*\*|\*)?)?$/.test(line.trim());

const gitignore = (project, { plansCleared = false, agentsCleared = false } = {}) => {
  const path = join(project, '.gitignore');
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const lines = text ? text.split('\n') : [];
  const stale = new Set(OLD_IGNORE);
  const isStale = (line) =>
    stale.has(spelling(line)) ||
    (plansCleared && isRootPlans(line)) ||
    (agentsCleared && isRootAgents(line));
  const removed = lines.filter(isStale);
  const kept = lines.filter((line) => !isStale(line));
  const present = new Set(kept.map(spelling));
  const missing = IGNORE.filter((entry) => !present.has(spelling(entry)));

  return { path, text, kept, removed, missing };
};

const settings = (project) => {
  const path = join(project, '.claude', 'settings.json');
  let current = {};

  if (existsSync(path)) {
    try {
      current = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return { path, changes: [], notes: [`${path} is not valid JSON: left as it is.`] };
    }
  }

  const next = structuredClone(current);
  const changes = [];
  next.extraKnownMarketplaces ??= {};
  next.enabledPlugins ??= {};

  if (
    JSON.stringify(next.extraKnownMarketplaces['qoq-agent-skills']) !== JSON.stringify(MARKETPLACE)
  ) {
    next.extraKnownMarketplaces['qoq-agent-skills'] = MARKETPLACE;
    changes.push('set extraKnownMarketplaces.qoq-agent-skills');
  }

  if (next.enabledPlugins[PLUGIN] !== true) {
    next.enabledPlugins[PLUGIN] = true;
    changes.push(`enable ${PLUGIN}`);
  }

  // A plugin key without its marketplace enables nothing.
  if ('qoq' in next.enabledPlugins) {
    delete next.enabledPlugins.qoq;
    changes.push('drop enabledPlugins.qoq');
  }

  return { path, next, changes, notes: [] };
};

const moves = (project) => {
  const found = [];
  const left = [];
  const holds = (directory, test) => list(join(project, directory)).some(({ name }) => test(name));

  for (const entry of list(join(project, 'plans'))) {
    const from = `plans/${entry.name}`;
    const isPlan =
      entry.isDirectory() &&
      holds(from, (name) => name === 'index.md') &&
      holds(from, (name) => /^m\d+-.*\.md$/.test(name));

    if (isPlan) {
      found.push([from, `.qoq/plans/${entry.name}`]);
    } else {
      left.push(from);
    }
  }

  for (const { name } of list(join(project, 'feature'))) {
    if (holds(`feature/${name}`, (file) => file === 'brd.md')) {
      found.push([`feature/${name}`, `.qoq/feature/${name}`]);
    }
  }

  if (existsSync(join(project, '.claude', 'qoq-estimator.json'))) {
    found.push(['.claude/qoq-estimator.json', '.qoq/estimator.json']);
  }

  const taken = found.filter(([, to]) => existsSync(join(project, to)));
  const pending = found.filter((move) => !taken.includes(move));
  const isPlans = ([from]) => from.startsWith('plans/');
  const plansCleared = pending.some(isPlans) && left.length === 0 && !taken.some(isPlans);

  return {
    pending,
    left,
    plansCleared,
    notes: taken.map(([from, to]) => `${from} and ${to} both exist: not moved. Ask the user.`),
  };
};

const rules = (project) => {
  const examples = readdirSync(ASSETS).map((name) => {
    const source = readFileSync(join(ASSETS, name), 'utf8').replaceAll('\r\n', '\n');
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 7);
    const footer = `<!-- qoq asset ${hash} -->`;
    const path = join(project, RULES, name);
    let status = 'missing';

    if (existsSync(path)) {
      const own = readFileSync(path, 'utf8');
      const marked = /<!-- qoq asset \w+ -->/.exec(own)?.[0];

      if (marked === footer) {
        status = 'current';
      } else {
        status = marked ? 'changed' : 'no footer';
      }
    }

    return { name, path, source, footer, status };
  });
  const known = new Set([...examples.map(({ name }) => name), ...DRAFTED]);

  return {
    examples,
    drafted: DRAFTED.filter((name) => !existsSync(join(project, RULES, name))),
    others: list(join(project, RULES))
      .map(({ name }) => name)
      .filter((name) => !known.has(name)),
  };
};

/** True when another command should point the user at `qoq doctor`. */
const AGENTS = '.claude/agents';
// What qoq wrote when it copied its agents into projects: file → digest.
const COPIES = `${AGENTS}/.qoq-agents.json`;

// Copies from before the plugin registered the agents. A copy is removed only
// while it's byte-for-byte what qoq wrote; an edited or symlinked one is the user's.
const agentCopies = (project) => {
  const manifest = join(project, COPIES);
  if (!existsSync(manifest)) {
    return undefined;
  }

  let written = {};
  try {
    written = JSON.parse(readFileSync(manifest, 'utf8'));
  } catch {
    // Nothing provably ours, so nothing is removed.
  }

  const remove = [];
  const keep = [];
  for (const [name, digest] of Object.entries(written)) {
    const path = join(project, AGENTS, name);
    const found = lstatSync(path, { throwIfNoEntry: false });
    if (basename(name) !== name || !found?.isFile()) {
      continue;
    }
    const current = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16);
    (current === digest ? remove : keep).push(name);
  }
  return { remove, keep };
};

const removeAgentsDirIfEmpty = (agentsDir, applying, shouldRemove) => {
  if (!shouldRemove) {
    return [];
  }

  if (applying) {
    rmdirSync(agentsDir);
  }

  return [`${applying ? 'removed' : 'remove'} ${AGENTS}`];
};

const runAgents = (project, applying) => {
  const agentsDir = join(project, AGENTS);
  const copies = agentCopies(project);
  const entry = lstatSync(agentsDir, { throwIfNoEntry: false });
  const isDir = entry?.isDirectory() ?? false;

  if (!copies) {
    if (!entry) {
      return { lines: ['nothing'], cleared: true };
    }

    const empty = isDir && readdirSync(agentsDir).length === 0;

    return empty
      ? { lines: removeAgentsDirIfEmpty(agentsDir, applying, true), cleared: true }
      : { lines: ['nothing'], cleared: false };
  }

  const removing = new Set([...copies.remove, basename(COPIES)]);
  const emptiesDir = isDir && readdirSync(agentsDir).every((name) => removing.has(name));

  if (applying) {
    for (const name of copies.remove) {
      rmSync(join(project, AGENTS, name));
    }
    rmSync(join(project, COPIES));
  }

  const verb = applying ? 'removed' : 'remove';

  return {
    lines: [
      ...copies.remove.map((name) => `${verb} ${AGENTS}/${name}`),
      `${verb} ${COPIES}`,
      ...removeAgentsDirIfEmpty(agentsDir, applying, emptiesDir),
      ...copies.keep.map(
        (name) =>
          `kept (edited here): ${AGENTS}/${name} — it stays registered next to qoq:${name.slice(0, -3)}`
      ),
    ],
    cleared: emptiesDir,
  };
};

export const needsDoctor = (project) => {
  if (existsSync(join(project, COPIES))) {
    return true;
  }

  const { examples, drafted } = rules(project);

  return (
    moves(project).pending.length > 0 ||
    drafted.length > 0 ||
    examples.some(({ status }) => status !== 'current')
  );
};

const write = (path, content) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

const applyMoves = (project, pending) => {
  for (const [from, to] of pending) {
    mkdirSync(dirname(join(project, to)), { recursive: true });
    renameSync(join(project, from), join(project, to));
  }

  for (const emptied of ['plans', 'feature']) {
    const path = join(project, emptied);

    if (existsSync(path) && readdirSync(path).length === 0) {
      rmdirSync(path);
    }
  }
};

const runMoves = (project, applying, found = moves(project)) => {
  const { pending, left, notes } = found;

  if (applying) {
    applyMoves(project, pending);
  }

  return [
    ...pending.map(([from, to]) => `${from} -> ${to}`),
    ...left.map((path) => `${path} is not a qoq plan: left. Ask the user.`),
    ...notes,
  ];
};

const runGitignore = (project, applying, options = {}) => {
  const { path, text, kept, removed, missing } = gitignore(project, options);

  if (applying && (removed.length || missing.length)) {
    const base = removed.length ? kept.join('\n') : text;
    const gap = base && !base.endsWith('\n') ? '\n' : '';
    const added = missing.length ? `${gap}${missing.join('\n')}\n` : '';
    write(path, `${base}${added}`);
  }

  return [
    ...removed.map((entry) => `remove ${entry.trim()}`),
    ...missing.map((entry) => `add ${entry}`),
  ];
};

const runSettings = (project, applying) => {
  const { path, next, changes, notes } = settings(project);

  if (applying && changes.length) {
    write(path, `${JSON.stringify(next, null, 2)}\n`);
  }

  return [...changes, ...notes];
};

const ruleLine = ({ name, footer, status }) =>
  status === 'current' ? `${name}: current` : `${name}: ${status} — ${footer}`;

const runRules = (project, applying) => {
  const { examples, drafted, others } = rules(project);

  if (applying) {
    for (const { path, source, footer } of examples.filter(({ status }) => status === 'missing')) {
      write(path, `${source.trimEnd()}\n\n${footer}\n`);
    }
  }

  return [
    ...examples.map(ruleLine),
    ...drafted.map((name) => `${name}: missing — draft it from the project`),
    ...others.map((name) => `${RULES}/${name}: the project's own, merge candidate`),
    `examples: ${ASSETS}`,
  ];
};

const report = (project, applying) => {
  const out = [];
  const section = (title, lines) =>
    out.push(`## ${title}`, ...(lines.length ? lines : ['nothing to do']), '');

  const found = moves(project);
  const agents = runAgents(project, applying);
  section('agents', agents.lines);
  section('moves', runMoves(project, applying, found));

  // A feature's parent folder is not a repo: only its feature/ folder is qoq's.
  if (existsSync(join(project, 'feature.json'))) {
    return out;
  }

  section(
    'gitignore',
    runGitignore(project, applying, {
      plansCleared: found.plansCleared,
      agentsCleared: agents.cleared,
    })
  );
  section('settings', runSettings(project, applying));
  section('rules', runRules(project, applying));

  const record = join(project, 'node_modules/@ladamczyk/qoq-cli/bin/qoq-skill-discovery.json');

  if (existsSync(record)) {
    section('discovery record', [record]);
  }

  return out;
};

const main = () => {
  const [mode, flag, directory] = process.argv.slice(2);

  if (!['check', 'apply'].includes(mode) || flag !== '--project' || !directory) {
    process.stderr.write('usage: doctor.mjs <check|apply> --project <dir>\n');
    process.exit(2);
  }

  process.stdout.write(`${report(resolve(directory), mode === 'apply').join('\n')}\n`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
