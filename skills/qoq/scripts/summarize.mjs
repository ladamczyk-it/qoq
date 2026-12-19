#!/usr/bin/env node
// QoQ digest: read the per-tool JSON reports written by `qoq --json` and print
// one compact, human/agent-readable summary. The whole point is token economy:
// the raw ESLint and JSCPD reports can be tens of thousands of lines, so an
// agent should NEVER read them directly — it reads this digest instead, and
// only drills into a specific raw report when a finding needs more detail.
//
// Usage:   node summarize.mjs <report-dir> [--only <tool>[:<rule>]] [--file <path>]
//   <report-dir>  where `qoq --check --json` wrote its reports — the CLI's own
//                 default (bin/report inside the package), unless a caller
//                 overrode it with --output
//   --only, --file  the drill-down: instead of the capped digest, every matching
//                 finding on its own line, `tool rule location message`. It is
//                 how an agent gets the line numbers a capped group hid without
//                 opening a report, which is one minified line of JSON, so
//                 reading "one slice" of it means reading all of it.
//   --flat        the same lines for every finding, no filter: what check.mjs's
//                 --baseline compares.
//                 `--only outdated` adds each package's version fields for `bump`;
//                 `--only scan` reads scan-report.json, which the digest never does.
//
// Exit code: 0 when no findings, 1 when any tool reported findings, 2 on a
// usage/parse error. The non-zero "findings" code lets a caller branch without
// parsing the text.

import { readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

// Max instances listed per group before "(+N more)".
const MAX = 6;

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
};
const only = flag('--only');
const onlyFile = flag('--file');
const reportDir = argv.find(
  (a, i) => !a.startsWith('--') && !['--only', '--file'].includes(argv[i - 1])
);
const [onlyTool, onlyRule] = only ? [only.split(':')[0], only.split(':').slice(1).join(':')] : [];
const drill = Boolean(only || onlyFile || argv.includes('--flat'));

if (!reportDir || (argv.includes('--only') && !only) || (argv.includes('--file') && !onlyFile)) {
  process.stderr.write(
    'usage: summarize.mjs <report-dir> [--only <tool>[:<rule>]] [--file <path>]\n'
  );
  process.exit(2);
}

const cwd = process.cwd();
const rel = (p) => {
  if (!p || typeof p !== 'string') {
    return p;
  }
  try {
    const r = relative(cwd, p);
    return r && !r.startsWith('..') ? r : p;
  } catch {
    return p;
  }
};

let reportsFound = 0;
const read = (name) => {
  const path = join(reportDir, name);
  if (!existsSync(path)) {
    return undefined;
  }
  reportsFound++;
  try {
    const raw = readFileSync(path, 'utf8').trim();
    return raw ? JSON.parse(raw) : undefined;
  } catch (err) {
    return { __parseError: String(err?.message ?? err) };
  }
};

// Tools whose findings never reach a gate: not counted, not in --flat.
const ADVISORY = new Set(['outdated', 'check-engine', 'check-target']);

// Collapse a list to "a, b, c (+N more)" so groups never explode the digest.
const cap = (items, max = MAX) => {
  const list = [...new Set(items.filter(Boolean))];
  if (list.length <= max) {
    return list.join(', ');
  }
  return `${list.slice(0, max).join(', ')} (+${list.length - max} more)`;
};

// "\n  (+N more <noun>)" suffix when a capped list hid items, else "". Keeps the
// truncation hint in one place instead of re-deriving it at each call site.
const moreLine = (total, noun = '') => {
  if (total <= MAX) {
    return '';
  }
  const label = noun ? ` ${noun}` : '';
  return `\n  (+${total - MAX} more${label})`;
};

// Severity tag for an eslint rule group: all-error, mixed, or all-warning.
const severityTag = ({ count, errors }) => {
  if (errors === count) {
    return 'err';
  }
  if (errors) {
    return 'err+warn';
  }
  return 'warn';
};

// Auto-fix label for an eslint rule group: all fixable, some, or none.
const fixableLabel = ({ count, fixable }) => {
  if (fixable === count) {
    return 'auto-fixable';
  }
  if (fixable) {
    return `${fixable} fixable`;
  }
  return '';
};

// name | {name} | {symbol} | {from} -> a plain string, whatever knip emits.
const nameOf = (x) =>
  typeof x === 'string' ? x : (x?.name ?? x?.symbol ?? x?.from ?? JSON.stringify(x));

const sections = [];
let totalFindings = 0;

// Every finding again, uncapped, for the drill-down: one line each.
const flat = [];
const add = (tool, rule, loc, msg = '') =>
  flat.push({ tool, rule: String(rule), loc: String(loc), msg });

// ---------- Format ----------
// Report is written by the format executor's JS-API path: { issues: string[] } —
// the list of files that are not formatted (relative paths). CLI 8 names it
// format-report.json; CLI 7 wrote prettier-report.json, which is still read so a
// digest from an older qoq-cli is not silently dropped.
const format = read('format-report.json') ?? read('prettier-report.json');
if (format && !format.__parseError) {
  const files = (format.issues ?? []).map(rel);
  files.forEach((f) => add('format', 'format', f));
  if (files.length) {
    totalFindings += files.length;
    sections.push(
      `FORMAT  ${files.length} file(s) need formatting  [auto-fixable: run qoq --fix]\n  ${files
        .slice(0, MAX)
        .join('\n  ')}${moreLine(files.length)}`
    );
  }
} else if (format?.__parseError) {
  sections.push(`FORMAT  ⚠ could not parse report: ${format.__parseError}`);
}

// ---------- ESLint ----------
// Report is written by EslintExecutor's JS-API path: a lean array of
// { filePath, messages:[{ ruleId, severity, message, line, column, fix }] } —
// eslint's heavy per-file `source`/`output` blobs are dropped at the source and
// `fix` is flattened to a boolean (truthy when the message is auto-fixable).
const eslint = read('eslint-report.json');
if (Array.isArray(eslint)) {
  const byRule = new Map(); // ruleId -> { count, errors, fixable, locs:[] }
  let errors = 0;
  let warnings = 0;
  let fixable = 0;
  const files = new Set();
  for (const file of eslint) {
    const fp = rel(file.filePath);
    for (const m of file.messages ?? []) {
      files.add(fp);
      const rule = m.ruleId ?? '(parse/syntax error)';
      const isErr = m.severity === 2;
      if (isErr) {
        errors++;
      } else {
        warnings++;
      }
      const canFix = Boolean(m.fix);
      if (canFix) {
        fixable++;
      }
      const g = byRule.get(rule) ?? { count: 0, errors: 0, fixable: 0, locs: [] };
      g.count++;
      if (isErr) {
        g.errors++;
      }
      if (canFix) {
        g.fixable++;
      }
      g.locs.push(`${fp}:${m.line ?? '?'}`);
      byRule.set(rule, g);
      add(
        'eslint',
        rule,
        `${fp}:${m.line ?? '?'}`,
        `${isErr ? 'error' : 'warn'}${canFix ? ' fixable' : ''} ${m.message ?? ''}`.trim()
      );
    }
  }
  const total = errors + warnings;
  if (total) {
    totalFindings += total;
    const lines = [...byRule.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([rule, g]) => {
        const tag = severityTag(g);
        const fix = fixableLabel(g);
        return `  ${rule.padEnd(38)} x${String(g.count).padEnd(3)} ${tag.padEnd(8)} ${fix.padEnd(
          12
        )} ${cap(g.locs)}`;
      });
    sections.push(
      `ESLINT  ${total} problem(s) across ${files.size} file(s) / ${byRule.size} rule(s)  ` +
        `(${errors} error, ${warnings} warn, ${fixable} auto-fixable)\n${lines.join('\n')}`
    );
  }
} else if (eslint?.__parseError) {
  sections.push(`ESLINT  ⚠ could not parse report: ${eslint.__parseError}`);
}

// ---------- Knip ----------
const knip = read('knip-report.json');
if (knip && !knip.__parseError) {
  // Two shapes exist across knip versions: a flat { files, issues:{...} } and a
  // per-file issues array. Normalize both into category -> [labels].
  const cats = {
    'unused files': [],
    'unused exports': [],
    'unused types': [],
    'unused dependencies': [],
    'unused devDependencies': [],
    'unlisted dependencies': [],
    'unresolved imports': [],
    'unused binaries': [],
    'duplicate exports': [],
    'unused enum members': [],
    'unused class members': [],
  };
  for (const f of knip.files ?? []) {
    cats['unused files'].push(rel(f));
  }
  const pushFrom = (issue) => {
    const where = issue.file ? ` (${rel(issue.file)})` : '';
    const add = (key, arr) => (arr ?? []).forEach((x) => cats[key].push(`${nameOf(x)}${where}`));
    // Unused files arrive per-issue in the array shape and top-level in the flat one;
    // only the top-level spelling was read, so every unused file was silently dropped.
    // Pushed bare — the name already is the path, so `where` would just repeat it.
    (issue.files ?? []).forEach((x) => cats['unused files'].push(rel(nameOf(x))));
    add('unused exports', issue.exports);
    add('unused types', issue.types);
    add('unused dependencies', issue.dependencies);
    add('unused devDependencies', issue.devDependencies);
    add('unlisted dependencies', issue.unlisted);
    add('unresolved imports', issue.unresolved);
    add('unused binaries', issue.binaries);
    add('duplicate exports', issue.duplicates);
    (Object.values(issue.enumMembers ?? {}) ?? []).forEach((arr) =>
      (arr ?? []).forEach((x) => cats['unused enum members'].push(nameOf(x)))
    );
    (Object.values(issue.classMembers ?? {}) ?? []).forEach((arr) =>
      (arr ?? []).forEach((x) => cats['unused class members'].push(nameOf(x)))
    );
  };
  const { issues } = knip;
  if (Array.isArray(issues)) {
    issues.forEach(pushFrom);
  } else if (issues && typeof issues === 'object') {
    // flat shape: issues.exports is { 'src/a.ts': { foo: {...} } } etc.
    for (const [key, mapKey] of [
      ['unused exports', 'exports'],
      ['unused types', 'types'],
      ['unused dependencies', 'dependencies'],
      ['unused devDependencies', 'devDependencies'],
      ['unlisted dependencies', 'unlisted'],
      ['unresolved imports', 'unresolved'],
      ['unused binaries', 'binaries'],
    ]) {
      const node = issues[mapKey];
      if (!node) {
        continue;
      }
      if (Array.isArray(node)) {
        node.forEach((x) => cats[key].push(nameOf(x)));
      } else {
        for (const [file, members] of Object.entries(node)) {
          Object.keys(members ?? {}).forEach((m) => cats[key].push(`${m} (${rel(file)})`));
        }
      }
    }
  }
  const present = Object.entries(cats).filter(([, v]) => v.length);
  present.forEach(([k, v]) => v.forEach((x) => add('knip', k.replace(/ /g, '-'), x)));
  const count = present.reduce((n, [, v]) => n + v.length, 0);
  if (count) {
    totalFindings += count;
    const lines = present.map(([k, v]) => {
      const label = `${k}:`;
      return `  ${label.padEnd(24)} x${v.length}  ${cap(v)}`;
    });
    sections.push(
      `KNIP  ${count} finding(s)  [judgment needed — verify before deleting]\n${lines.join('\n')}`
    );
  }
} else if (knip?.__parseError) {
  sections.push(`KNIP  ⚠ could not parse report: ${knip.__parseError}`);
}

// ---------- JSCPD ----------
// Report is rebuilt by JscpdExecutor from jscpd v5's own json report: a lean
// { percentage, clones:[{ format, lines, firstFile:{name,start,end}, secondFile:{…} }] }
// (jscpd's heavy `fragment`/token/location data is dropped at the source).
const jscpd = read('jscpd-report.json');
if (jscpd && !jscpd.__parseError) {
  const dups = jscpd.clones ?? [];
  const pct = jscpd.percentage;
  for (const d of dups) {
    const a = d.firstFile ?? {};
    const b = d.secondFile ?? {};
    add(
      'jscpd',
      'clone',
      `${rel(a.name)}:${a.start ?? '?'}-${a.end ?? '?'} <=> ${rel(b.name)}:${b.start ?? '?'}-${b.end ?? '?'}`,
      `${d.lines ?? '?'} lines, ${d.format ?? '?'}`
    );
  }
  if (dups.length) {
    totalFindings += dups.length;
    const pctStr = typeof pct === 'number' ? `${pct.toFixed(2)}% duplication` : 'duplication';
    const lines = dups.slice(0, MAX).map((d) => {
      const a = d.firstFile ?? {};
      const b = d.secondFile ?? {};
      return `  ${rel(a.name)}:${a.start ?? '?'}-${a.end ?? '?'}  <=>  ${rel(b.name)}:${
        b.start ?? '?'
      }-${b.end ?? '?'}  (${d.lines ?? '?'} lines, ${d.format ?? '?'})`;
    });
    sections.push(
      `JSCPD  ${dups.length} clone(s), ${pctStr}  [extract shared code — verify both sites]\n${lines.join(
        '\n'
      )}${moreLine(dups.length, 'clones')}`
    );
  }
} else if (jscpd?.__parseError) {
  sections.push(`JSCPD  ⚠ could not parse report: ${jscpd.__parseError}`);
}

// ---------- outdated (advisory) ----------
// Report is written by OutdatedExecutor's --json path: @ladamczyk/outdated's schema v3
// verbatim. `packages` always lists the ok ones too, so they are filtered here.
// The section is advisory: its rows never count toward totalFindings and never reach --flat
// (check.mjs's baseline), only the `--only outdated` drill that bump uses.
// `blocked` is informational (latest needs a newer Node) — shown, never counted.
const outdatedReport = read('outdated-report.json');
if (outdatedReport && !outdatedReport.__parseError) {
  const pkgs = (outdatedReport.packages ?? []).filter((p) => !p.flags?.includes('ok'));
  // The fields `bump` plans from, so it never reads the report itself.
  const fields = [
    'current',
    'wanted',
    'latestInMajor',
    'latest',
    'deprecated',
    'lastPublish',
    'latestNode',
    'unknown',
    'repository',
  ];
  // An ok package is no finding, but bump needs its versions when a scan names it
  // as `via.direct`: `--file <name>` shows it, and nothing else does.
  for (const p of outdatedReport.packages ?? []) {
    const kv = fields
      .filter((k) => p[k] !== undefined && p[k] !== null && p[k] !== '')
      .map((k) => `${k}=${typeof p[k] === 'object' ? (p[k].url ?? JSON.stringify(p[k])) : p[k]}`);
    add(
      'outdated',
      (p.flags ?? []).join(','),
      p.name,
      [p.majorBump ? 'majorBump' : '', ...kv].filter(Boolean).join(' ')
    );
  }
  const has = (flag) => pkgs.filter((p) => p.flags?.includes(flag));
  const upgrade = (p) => `${p.name} ${p.current}->${p.latest}`;
  const outdated = has('outdated');
  const groups = [
    ['major', outdated.filter((p) => p.majorBump).map(upgrade)],
    ['minor/patch', outdated.filter((p) => !p.majorBump).map(upgrade)],
    ['deprecated', has('deprecated').map((p) => `${p.name}: ${p.deprecated}`)],
    ['stale', has('stale').map((p) => `${p.name} (last release ${p.lastPublish?.slice(0, 10)})`)],
    ['unknown', has('unknown').map((p) => `${p.name}: ${p.unknown}`)],
    ['blocked', has('blocked').map((p) => `${p.name} (latest needs node ${p.latestNode})`)],
  ].filter(([, items]) => items.length);
  const total = pkgs.filter((p) => p.flags?.some((f) => f !== 'blocked')).length;
  if (groups.length) {
    const lines = groups.map(
      ([name, items]) => `  ${name.padEnd(11)} x${items.length}  ${cap(items)}`
    );
    sections.push(
      `OUTDATED  ${total} package(s) need attention  [judgment needed — check changelogs before major bumps]\n  advisory — never a gate finding\n${lines.join('\n')}`
    );
  }
} else if (outdatedReport?.__parseError) {
  sections.push(`OUTDATED  ⚠ could not parse report: ${outdatedReport.__parseError}`);
}

// ---------- check-engine (advisory) ----------
// @ladamczyk/check-engine's Report verbatim.
const checkEngine = read('check-engine-report.json');
if (checkEngine && !checkEngine.__parseError) {
  const failing = (checkEngine.workspaces ?? []).filter((w) => w.status === 'fail');
  failing.forEach((w) => add('check-engine', w.status, w.path, w.reason));
  if (failing.length) {
    const lines = failing.slice(0, MAX).map((w) => `\n  ${w.path}  ${w.reason}`);
    sections.push(
      `CHECK-ENGINE  ${failing.length} workspace(s) failing\n  advisory — never a gate finding${lines.join('')}${moreLine(failing.length, 'workspaces')}`
    );
  }
} else if (checkEngine?.__parseError) {
  sections.push(`CHECK-ENGINE  ⚠ could not parse report: ${checkEngine.__parseError}`);
}

// ---------- check-target (advisory) ----------
// @ladamczyk/check-target's result verbatim.
const checkTarget = read('check-target-report.json');
if (checkTarget && !checkTarget.__parseError) {
  const { checkStatus, suggestedTarget } = checkTarget;
  // no-tsconfig and no-browserslist mean the check was skipped, so they stay quiet like ok.
  if (['unsafe', 'lagging'].includes(checkStatus?.status)) {
    const suggested = suggestedTarget ? `\n  suggested ${suggestedTarget}` : '';
    sections.push(
      `CHECK-TARGET\n  advisory — never a gate finding\n  ${checkStatus.status}  ${checkStatus.message}${suggested}`
    );
  }
} else if (checkTarget?.__parseError) {
  sections.push(`CHECK-TARGET  ⚠ could not parse report: ${checkTarget.__parseError}`);
}

// ---------- Stylelint (optional) ----------
// Report is written by StylelintExecutor's JS-API path: an array of
// { source, warnings:[{ rule, severity:'error'|'warning', line, fixable }] }.
// `fixable` comes from stylelint's rule metadata (the json formatter omits it).
const stylelint = read('stylelint-report.json');
if (Array.isArray(stylelint)) {
  const byRule = new Map();
  let count = 0;
  let errors = 0;
  let fixable = 0;
  for (const file of stylelint) {
    const fp = rel(file.source);
    for (const w of file.warnings ?? []) {
      count++;
      const isErr = w.severity === 'error';
      if (isErr) {
        errors++;
      }
      if (w.fixable) {
        fixable++;
      }
      const g = byRule.get(w.rule) ?? { count: 0, errors: 0, locs: [], fixable: 0 };
      g.count++;
      if (isErr) {
        g.errors++;
      }
      if (w.fixable) {
        g.fixable++;
      }
      g.locs.push(`${fp}:${w.line ?? '?'}`);
      byRule.set(w.rule, g);
      add(
        'stylelint',
        w.rule,
        `${fp}:${w.line ?? '?'}`,
        `${isErr ? 'error' : 'warn'}${w.fixable ? ' fixable' : ''} ${w.text ?? ''}`.trim()
      );
    }
  }
  const warnings = count - errors;
  if (count) {
    totalFindings += count;
    const lines = [...byRule.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([rule, g]) => {
        const tag = severityTag(g);
        const fix = fixableLabel(g);
        return `  ${String(rule).padEnd(38)} x${String(g.count).padEnd(3)} ${tag.padEnd(8)} ${fix.padEnd(
          12
        )} ${cap(g.locs)}`;
      });
    sections.push(
      `STYLELINT  ${count} problem(s) / ${byRule.size} rule(s)  ` +
        `(${errors} error, ${warnings} warn, ${fixable} auto-fixable)\n${lines.join('\n')}`
    );
  }
}

// ---------- Structurelint (optional) ----------
const structurelint = read('structurelint-report.json');
if (structurelint && !structurelint.__parseError) {
  const violations = structurelint.violations ?? [];
  const byType = new Map(); // 'unexpected' | 'missing' -> { count, locs: [] }
  for (const v of violations) {
    const type = v.type ?? '(unknown)';
    const g = byType.get(type) ?? { count: 0, locs: [] };
    g.count++;
    g.locs.push(v.path ? rel(v.path) : '(root)');
    byType.set(type, g);
    add('structurelint', type, v.path ? rel(v.path) : '(root)', v.message ?? '');
  }
  if (violations.length) {
    totalFindings += violations.length;
    const lines = [...byType.entries()].map(
      ([type, g]) => `  ${type.padEnd(12)} x${String(g.count).padEnd(3)} ${cap(g.locs)}`
    );
    sections.push(
      `STRUCTURELINT  ${violations.length} violation(s) in ${rel(structurelint.root) || '.'}  [not auto-fixable — move/rename/create by hand]\n${lines.join(
        '\n'
      )}`
    );
  }
} else if (structurelint?.__parseError) {
  sections.push(`STRUCTURELINT  ⚠ could not parse report: ${structurelint.__parseError}`);
}

// ---------- Skillslint (optional) ----------
const skillslint = read('skillslint-report.json');
if (skillslint && !skillslint.__parseError) {
  // Two finding kinds: textlint prose problems (per file) and skills whose
  // quality scores fall below the configured threshold.
  const byRule = new Map(); // ruleId -> { count, errors, locs:[] }
  let textErrors = 0;
  let textWarnings = 0;
  for (const file of skillslint.textlint ?? []) {
    const fp = rel(file.filePath);
    for (const m of file.messages ?? []) {
      const rule = m.ruleId ?? '(text)';
      const isErr = m.severity === 2;
      if (isErr) {
        textErrors++;
      } else {
        textWarnings++;
      }
      const g = byRule.get(rule) ?? { count: 0, errors: 0, locs: [] };
      g.count++;
      if (isErr) {
        g.errors++;
      }
      g.locs.push(`${fp}:${m.line ?? '?'}`);
      byRule.set(rule, g);
      add(
        'skillslint',
        rule,
        `${fp}:${m.line ?? '?'}`,
        `${isErr ? 'error' : 'warn'} ${m.message ?? ''}`.trim()
      );
    }
  }
  const textTotal = textErrors + textWarnings;
  const failingSkills = (skillslint.skills ?? []).filter((s) => !s.passed);
  failingSkills.forEach((s) =>
    add('skillslint', 'below-threshold', `/${s.name}`, `overall ${s.scores?.overall ?? '?'}`)
  );
  const count = textTotal + failingSkills.length;
  if (count) {
    totalFindings += count;
    const lines = [];
    if (textTotal) {
      lines.push(
        `  textlint  ${textTotal} problem(s) / ${byRule.size} rule(s)  (${textErrors} error, ${textWarnings} warn)`
      );
      for (const [rule, g] of [...byRule.entries()].sort((a, b) => b[1].count - a[1].count)) {
        const tag = severityTag(g);
        lines.push(
          `    ${String(rule).padEnd(36)} x${String(g.count).padEnd(3)} ${tag.padEnd(8)} ${cap(g.locs)}`
        );
      }
    }
    for (const s of failingSkills) {
      const below = ['overall', 'structure', 'clarity', 'specificity', 'advanced']
        .map((d) => `${d} ${s.scores?.[d] ?? '?'}`)
        .join(', ');
      lines.push(`  /${s.name}  below threshold  (${below})`);
    }
    sections.push(
      `SKILLSLINT  ${count} finding(s)  [textlint auto-fixable via qoq --fix; low scores need rewriting]\n${lines.join(
        '\n'
      )}`
    );
  }
} else if (skillslint?.__parseError) {
  sections.push(`SKILLSLINT  ⚠ could not parse report: ${skillslint.__parseError}`);
}

// ---------- Justify-disable (optional) ----------
const justifyDisable = read('justify-disable-report.json');
if (justifyDisable && !justifyDisable.__parseError) {
  const violations = justifyDisable.violations ?? [];
  const byRule = new Map(); // rule -> { count, errors, locs: [] }
  let errors = 0;
  for (const v of violations) {
    const isErr = v.severity === 'error';
    if (isErr) {
      errors++;
    }
    const g = byRule.get(v.rule) ?? { count: 0, errors: 0, locs: [] };
    g.count++;
    if (isErr) {
      g.errors++;
    }
    g.locs.push(`${rel(v.path)}:${v.line ?? '?'}`);
    byRule.set(v.rule, g);
    add(
      'justify-disable',
      v.rule,
      `${rel(v.path)}:${v.line ?? '?'}`,
      `${isErr ? 'error' : 'warn'} ${v.message ?? ''}`.trim()
    );
  }
  if (violations.length) {
    // Warns count too, on purpose: the severity knob is the user's choice of how loud, and `/qoq fix` is meant to work warn findings as well.
    totalFindings += violations.length;
    const lines = [...byRule.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(
        ([rule, g]) =>
          `  ${String(rule).padEnd(38)} x${String(g.count).padEnd(3)} ${severityTag(g).padEnd(8)} ${cap(g.locs)}`
      );
    sections.push(
      `JUSTIFY-DISABLE  ${violations.length} violation(s) / ${byRule.size} rule(s)  ` +
        `(${errors} error, ${violations.length - errors} warn)  [not auto-fixable — add a \`@todo <reason>\` comment on the line above the directive, or remove the directive]\n${lines.join('\n')}`
    );
  }
} else if (justifyDisable?.__parseError) {
  sections.push(`JUSTIFY-DISABLE  ⚠ could not parse report: ${justifyDisable.__parseError}`);
}

// ---------- Drill-down ----------
if (drill) {
  const scanLines = [];
  if (onlyTool === 'scan') {
    // Read only on request: scan is a separate subcommand, never part of --check.
    const scan = read('scan-report.json');
    if (scan?.__parseError) {
      process.stderr.write(`⚠ could not parse scan-report.json: ${scan.__parseError}\n`);
      process.exit(2);
    }
    if (scan) {
      const reason = scan.reason ? ` reason=${scan.reason}` : '';
      scanLines.push(`scan status=${scan.status}${reason}`);
      for (const f of scan.findings ?? []) {
        const via = (f.via ?? [])
          .map((v) => [`${v.manifest}:${v.direct}`, v.parent].filter(Boolean).join('>'))
          .join(',');
        add(
          'scan',
          f.severity,
          `${f.package}@${f.version}`,
          [
            f.id,
            `fix=${f.fixVersion ?? 'none'}`,
            f.dev ? 'dev' : '',
            via ? `via=${via}` : '',
            f.url ?? '',
          ]
            .filter(Boolean)
            .join(' ')
        );
      }
    }
  }
  if (reportsFound === 0) {
    process.stderr.write(`No *-report.json found in ${reportDir}.\n`);
    process.exit(2);
  }
  const hits = flat.filter(
    (f) =>
      (f.rule !== 'ok' || onlyRule === 'ok' || f.loc === onlyFile) &&
      (onlyTool ? f.tool === onlyTool : !ADVISORY.has(f.tool)) &&
      (!onlyRule || f.rule === onlyRule) &&
      (!onlyFile ||
        f.loc === onlyFile ||
        f.loc.startsWith(`${onlyFile}:`) ||
        f.loc.includes(` ${onlyFile}:`) ||
        f.loc.includes(`(${onlyFile})`))
  );
  const out = [
    ...scanLines,
    ...hits.map((f) => [f.tool, f.rule, f.loc, f.msg].filter(Boolean).join(' ')),
  ];
  const findings = hits.filter((f) => f.rule !== 'ok' && !ADVISORY.has(f.tool)).length;
  process.stdout.write(`${out.join('\n')}${out.length ? '\n' : ''}${findings} finding(s)\n`);
  process.exit(findings ? 1 : 0);
}

if (reportsFound === 0) {
  // No report files at all — qoq likely never ran (or wrote elsewhere). Don't
  // claim "clean": that would let a caller skip fixes that do exist.
  const msg = `No *-report.json found in ${reportDir}. Run \`qoq --check --json\` first — --json is what writes them, and they land in the CLI's default report dir.`;
  process.stderr.write(`=== QoQ DIGEST ===\n⚠ ${msg}\n`);
  process.exit(2);
}

if (!sections.length) {
  process.stdout.write('=== QoQ DIGEST ===\nNo findings — all tools clean. ✅\n');
} else {
  process.stdout.write(
    `=== QoQ DIGEST (${reportDir}) ===\n\n${sections.join('\n\n')}\n\nTOTAL: ${totalFindings} finding(s)\n`
  );
}

process.exit(totalFindings > 0 ? 1 : 0);
