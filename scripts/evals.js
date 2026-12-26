#!/usr/bin/env node
/**
 * The ledger of accepted eval runs, `evals/runs.json`. The rules are in `evals/README.md`.
 *
 *   npm run evals:status
 *   npm run evals:record -- qoq/35 --model sonnet --grading <grading.json> [--grading …] [--accept "why"]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const LEDGER = 'evals/runs.json';
export const SETS = {
  qoq: { file: 'evals/qoq-evals.json', skill: 'skills/qoq' },
  'qoq-fullstack': { file: 'evals/qoq-fullstack-evals.json', skill: 'skills/qoq-fullstack' },
  'qoq-trigger': { file: 'evals/qoq-trigger-evals.json', skill: 'skills/qoq/SKILL.md' },
};

const git = (...args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** The trigger set is a bare array of queries that run together, so it counts as one eval, `all`. */
export const toEvals = (json) =>
  Array.isArray(json)
    ? [
        {
          id: 'all',
          name: 'trigger-set',
          target: 'agent',
          prompt: json,
          assertions: json.map(({ query }) => query),
        },
      ]
    : json.evals;

/** What a run depends on. The name is left out, so a rename doesn't outdate a run. */
const DEFINITION = ['prompt', 'expected_output', 'assertions', 'files', 'setup', 'followups'];

/** Why an eval needs a run, or undefined when its accepted run still stands. */
export const rerunReason = (evalNow, run, evalThen) => {
  if (!run) {
    return 'never run';
  }
  if (run.rerun) {
    return run.rerun;
  }
  if (!evalThen) {
    return 'not found at the commit of its run';
  }

  const edited = DEFINITION.filter(
    (field) => JSON.stringify(evalNow[field]) !== JSON.stringify(evalThen[field])
  );

  return edited.length > 0 ? `edited since: ${edited.join(', ')}` : undefined;
};

/**
 * One ledger entry from the gradings of one or more runs. An assertion counts as failed when any
 * run failed it. `drops` are the failures the previous accepted run doesn't show as already failing.
 */
export const grade = (evalNow, gradings, previous, evalThen) => {
  const failures = new Set();

  for (const grading of gradings) {
    // skill-creator's grader writes `expectations`, its trigger runner writes `results`.
    const graded =
      grading.expectations ??
      grading.results.map(({ query, pass }) => ({ text: query, passed: pass }));
    const texts = new Set(graded.map(({ text }) => text));
    const missing = evalNow.assertions.filter((text) => !texts.has(text));

    if (missing.length > 0) {
      throw new Error(`The grading lacks these assertions, word for word:\n${missing.join('\n')}`);
    }
    for (const { text, passed } of graded) {
      if (passed !== true) {
        failures.add(text);
      }
    }
  }

  const failed = evalNow.assertions.filter((text) => failures.has(text));
  const total = evalNow.assertions.length;
  const known = previous?.failed ?? [];
  const drops = previous
    ? failed.filter((text) => evalThen?.assertions.includes(text) && !known.includes(text))
    : [];

  return { score: `${total - failed.length}/${total}`, runs: gradings.length, failed, drops };
};

const evalsAt = (() => {
  const cache = new Map();

  return (ref, file) => {
    const key = `${ref}:${file}`;

    if (!cache.has(key)) {
      try {
        cache.set(key, toEvals(JSON.parse(git('show', key))));
      } catch {
        // An unknown commit, or a set that didn't exist yet: nothing to compare with.
        cache.set(key, []);
      }
    }

    return cache.get(key);
  };
})();

const evalThen = (set, id, run) =>
  run && evalsAt(run.ref, SETS[set].file).find((item) => item.id === id);

const status = () => {
  const ledger = readJson(LEDGER);
  const groups = { rerun: [], accepted: [], 'no fixture': [] };

  for (const [set, { file, skill }] of Object.entries(SETS)) {
    for (const item of toEvals(readJson(file))) {
      const runs = Object.entries(ledger[set]?.[item.id] ?? {});
      const label = `${set}/${item.id} ${item.name}`;

      if (runs.length === 0) {
        groups[item.target ? 'rerun' : 'no fixture'].push({ line: `${label} — never run` });
      }
      for (const [model, run] of runs) {
        const reason = rerunReason(item, run, evalThen(set, item.id, run));
        const source = run.pr ? `#${run.pr}` : run.ref;
        const summary = `${label} — ${model} ${run.score ?? 'no score'}, ${run.date}, ${source}`;

        if (reason) {
          groups.rerun.push({ line: `${summary} — ${reason}` });
        } else {
          const commits = Number(git('rev-list', '--count', `${run.ref}..HEAD`, '--', skill));

          groups.accepted.push({ line: `${summary} — ${commits} skill commits since`, commits });
        }
      }
    }
  }

  groups.accepted.sort((a, b) => b.commits - a.commits);
  for (const [name, rows] of Object.entries(groups)) {
    console.log(`\n${name} (${rows.length})`);
    for (const { line } of rows) {
      console.log(`  ${line}`);
    }
  }
};

const record = (args) => {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      model: { type: 'string' },
      grading: { type: 'string', multiple: true },
      accept: { type: 'string' },
    },
  });
  const [set, id] = (positionals[0] ?? '').split('/');
  const source = SETS[set];
  const item = source && toEvals(readJson(source.file)).find((entry) => String(entry.id) === id);

  if (!item || !values.model || !values.grading) {
    throw new Error(
      'Usage: npm run evals:record -- <set>/<id> --model <model> --grading <grading.json> [--accept "why"]'
    );
  }
  // `ref` has to name exactly what ran, so the skill and the evals are committed first.
  if (git('status', '--porcelain', '--', source.skill, source.file, 'evals/fixtures')) {
    throw new Error(
      `Commit ${source.skill}, ${source.file} and evals/fixtures first, then record.`
    );
  }

  const ledger = readJson(LEDGER);
  const previous = ledger[set]?.[item.id]?.[values.model];
  const { drops, ...result } = grade(
    item,
    values.grading.map(readJson),
    previous,
    evalThen(set, item.id, previous)
  );

  if (drops.length > 0 && !values.accept) {
    throw new Error(
      `Not recorded. These aren't known failures of the accepted run (${previous.score ?? 'no score'}):\n- ${drops.join('\n- ')}\n` +
        'Repeat the run. If they fail again, ask the user, then pass --accept "<their reason>".'
    );
  }

  ledger[set] ??= {};
  ledger[set][item.id] ??= {};
  ledger[set][item.id][values.model] = {
    date: new Date().toISOString().slice(0, 10),
    ref: git('rev-parse', '--short=8', 'HEAD'),
    ...result,
    ...(values.accept && { accepted: values.accept }),
  };
  writeFileSync(LEDGER, `${JSON.stringify(ledger, null, 2)}\n`);
  console.log(`${set}/${item.id} ${values.model}: ${result.score} accepted`);
};

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);

  try {
    if (command === 'record') {
      record(args);
    } else {
      status();
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
