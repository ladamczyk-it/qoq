#!/usr/bin/env node
// Turns one agy-acp.mjs (or agy-bridge.mjs, same envelope) envelope into the
// one thing the main thread does next, so references/agy.md's fallback table is
// applied the same way every run rather than read by eye. Pipe the client into it:
//
//   node <skill>/scripts/agy-acp.mjs --session <s> send --payload-file <payload> \
//     | node <skill>/scripts/agy-validate.mjs \
//         --role sheriff|review-spec|review-standards|test-advisor|architect|explore [--mode <mode>] [--followup]
//         [--cwd <repo>]   (explore: where its excerpts are read from)
//         [--keep <file>]  (explore: holds the good items across the follow-up)
//
// `--followup` marks the answer to agy.md's one follow-up (or a resumed
// question or permission): whatever would earn another one is a fallback, so
// agy gets at most one second chance per call.
//
// stdout, always exit 0:
//   verdict: use | followup | ask | permission | fallback | downgrade
//   code: <errorInfo.code, or what failed validation>
//   reason: <one line>
//   conversation: <agyConversationId>   tokens: <n>
//   skills: <a requested skill that is stale, or whose loading can't be proven>   (only then)
//   ---
//   <the YAML block (use, explore's pack included), the whole prose return (use, architect),
//    the question (ask), or the requested paths (permission)>
//
// The YAML check is key presence and enum values, line by line, against each
// agent's **What you return** block — no YAML parser, since skill scripts
// import nothing. The architect returns prose: its four sections in order, with
// no file links, since what it cites lands in ticket Context. Explore returns a
// context pack (agy.md) of paths, ranges and anchor lines: this script finds
// each anchor and copies the excerpt off disk, so agy never has to quote and
// what the main thread reads is the file itself. The one follow-up asks only for
// the items that failed; any still failing are listed as `unverified:`.
// tests/skills/qoq/agy-validate.test.ts fails when an agent file's block and these tables
// drift apart.
// ponytail: no real YAML parse; vendor a parser if evals show a malformed return passing.

import { readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOP = {
  sheriff: [
    'status',
    'mode',
    'intent_judged',
    'findings',
    'resolved',
    'surviving',
    'skipped_covered',
    'question',
  ],
  reviewer: [
    'status',
    'axis',
    'mode',
    'intent_judged',
    'findings',
    'coverage',
    'resolved',
    'surviving',
    'skipped_covered',
    'security_noticed',
    'question',
  ],
  'test-advisor': ['status', 'cases', 'notes'],
};

const FINDING = {
  sheriff: [
    'id',
    'severity',
    'confidence',
    'category',
    'locations',
    'reason',
    'exploit',
    'question',
  ],
  reviewer: [
    'id',
    'severity',
    'confidence',
    'category',
    'locations',
    'plan_ref',
    'reason',
    'evidence',
    'question',
  ],
};

const CASE = ['id', 'source', 'input', 'expect', 'risk'];

export const ROLES = {
  sheriff: {
    agent: 'sheriff',
    id: /^S\d+$/,
    severity: ['critical', 'high', 'medium', 'low'],
    confidence: ['confirmed', 'ambiguous'],
    category: [
      'injection',
      'authn',
      'authz',
      'input',
      'secrets',
      'deserialization',
      'exposure',
      'trust-boundary',
      'other',
    ],
  },
  'review-spec': {
    agent: 'reviewer',
    axis: 'spec',
    id: /^R\d+$/,
    severity: ['high', 'medium', 'low'],
    confidence: ['confirmed', 'judgment'],
    category: ['correctness', 'scope', 'consistency', 'gap'],
  },
  'review-standards': {
    agent: 'reviewer',
    axis: 'standards',
    id: /^RS\d+$/,
    severity: ['medium', 'low'],
    confidence: ['confirmed', 'judgment'],
    category: ['standards', 'maintainability'],
  },
  'test-advisor': { agent: 'test-advisor', cases: true },
  architect: { sections: ['Contracts', 'Integration surface', 'Risks', 'Unknowns'] },
  explore: { pack: true },
};

export const REQUIRED = { TOP, FINDING, CASE };

const FAIL_FALLBACK = new Set([
  'EMPTY_RESPONSE',
  'TIMEOUT',
  'NETWORK_ERROR',
  'RATE_LIMIT',
  'API_ERROR',
  'TOKEN_LIMIT_EXCEEDED',
  'INVALID_CWD',
  'AGY_ERROR',
  'BAD_PAYLOAD',
]);
const FAIL_RUN = new Set(['AUTH_ERROR', 'BINARY_NOT_FOUND']);

const unquote = (value) => {
  const text = String(value ?? '').trim();
  const quoted = text.length > 1 && (text[0] === "'" || text[0] === '"') && text.at(-1) === text[0];
  return quoted ? text.slice(1, -1) : text;
};

// `key: value` on a line of its own, after any indent and a list item's `- `.
const scalar = (text, key) => {
  for (const raw of text.split('\n')) {
    let line = raw.trimStart();
    if (line.startsWith('- ')) {
      line = line.slice(2).trimStart();
    }
    if (line.startsWith(`${key}:`)) {
      return line.slice(key.length + 1).trim();
    }
  }
  return undefined;
};

// The last ```yaml fence: the agents end on it, after their prose.
export const lastYamlBlock = (text) => {
  const lines = String(text).split('\n');
  let block = null;
  let open = null;
  lines.forEach((line, index) => {
    const fence = line.trim();
    if (open === null && /^```ya?ml\b/.test(fence)) {
      open = index;
    } else if (open !== null && fence === '```') {
      block = lines.slice(open + 1, index).join('\n');
      open = null;
    }
  });
  return block;
};

const stripComment = (value) => {
  const hash = value.indexOf(' #');
  return (hash === -1 ? value : value.slice(0, hash)).trim();
};

const topLevel = (yaml) => {
  const keys = new Map();
  let current = null;
  for (const line of yaml.split('\n')) {
    const key = /^([a-z_]+):/.exec(line);
    if (key) {
      [, current] = key;
      keys.set(current, stripComment(line.slice(current.length + 1)));
    } else if (current) {
      keys.set(current, `${keys.get(current)}\n${line}`);
    }
  }
  return keys;
};

// Items of a block list, each starting at a `- id:` line.
const findingItems = (body) => {
  const items = [];
  for (const line of body.split('\n')) {
    if (line.trimStart().startsWith('- id:')) {
      items.push(line.trim());
    } else if (items.length > 0) {
      items[items.length - 1] += `\n${line}`;
    }
  }
  return items;
};

const checkTop = (top, role, mode) => {
  const missing = TOP[role.agent].filter((key) => !top.has(key));
  if (missing.length > 0) {
    return `missing ${missing.join(', ')}`;
  }
  const status = unquote(top.get('status'));
  if (!['clean', 'findings', 'question'].includes(status)) {
    return `status is ${status}`;
  }
  if (mode && unquote(top.get('mode')) !== mode) {
    return `mode is ${unquote(top.get('mode'))}, dispatched as ${mode}`;
  }
  if (role.axis && unquote(top.get('axis')) !== role.axis) {
    return `axis is ${unquote(top.get('axis'))}, dispatched as ${role.axis}`;
  }
  // qoq-sheriff.md: no intent to judge against in these modes.
  const judged = unquote(top.get('intent_judged'));
  if (role.agent === 'sheriff' && ['snapshot', 'diff'].includes(mode) && judged !== 'false') {
    return `intent_judged is ${judged} in mode ${mode}`;
  }
  if (status === 'question' && ['', 'null', '~'].includes(unquote(top.get('question')))) {
    return 'status question with no question';
  }
  return null;
};

const checkFinding = (item, role) => {
  const id = unquote(scalar(item, 'id'));
  const gone = FINDING[role.agent].filter((key) => scalar(item, key) === undefined);
  if (gone.length > 0) {
    return `${id || 'a finding'} is missing ${gone.join(', ')}`;
  }
  if (!role.id.test(id)) {
    return `id ${id} doesn't match ${role.id}`;
  }
  const bad = ['severity', 'confidence', 'category'].find(
    (field) => !role[field].includes(unquote(scalar(item, field)))
  );
  if (bad) {
    return `${id} has ${bad} ${unquote(scalar(item, bad))}`;
  }
  const isGap = unquote(scalar(item, 'category')) === 'gap';
  if (!isGap && !(item.includes('file:') && item.includes('anchor:'))) {
    return `${id} has a location with no file or anchor`;
  }
  return null;
};

// qoq-test-advisor.md: `suggested` with its cases, or `none` with an empty list.
const checkCases = (top) => {
  const missing = TOP['test-advisor'].filter((key) => !top.has(key));
  if (missing.length > 0) {
    return `missing ${missing.join(', ')}`;
  }
  const status = unquote(top.get('status'));
  const items = findingItems(top.get('cases'));
  if (status !== (items.length > 0 ? 'suggested' : 'none')) {
    return `status is ${status} with ${items.length} cases`;
  }
  for (const item of items) {
    const id = unquote(scalar(item, 'id'));
    const gone = CASE.filter((key) => !unquote(stripComment(scalar(item, key) ?? '')));
    if (gone.length > 0) {
      return `${id || 'a case'} is missing ${gone.join(', ')}`;
    }
    if (!/^C\d+$/.test(id)) {
      return `id ${id} doesn't match C<n>`;
    }
  }
  return null;
};

const FILE_LINK = /file:\/\/|\]\(\//;
// Only a location's own value: a finding can be about file:// URLs.
const LINKED_LOCATION = /(?:^|[\s{,])(?:file|path):\s*['"]?(?:\[|file:\/\/)/m;

// A section opens a line: `## Contracts`, `**Contracts**`, `Contracts:`.
/** @returns {string | null} what is wrong with the prose return, or null when it holds */
export const checkProse = (text, roleName) => {
  if (!String(text ?? '').trim()) {
    return 'an empty return';
  }
  if (FILE_LINK.test(text)) {
    return 'a location is a link, not a repo-relative path';
  }
  let from = 0;
  let previous = '';
  for (const name of ROLES[roleName].sections) {
    const heading = new RegExp(`^[ \\t]*(?:#{1,6}[ \\t]*|\\*\\*)?${name}\\b`, 'im');
    const at = text.slice(from).search(heading);
    if (at === -1) {
      return previous ? `no ${name} section after ${previous}` : `no ${name} section`;
    }
    from += at + name.length;
    previous = name;
  }
  return null;
};

const trimmed = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

// `key: value`, or the lines indented under `key: |`.
const blockScalar = (lines, key) => {
  const at = lines.findIndex((line) => new RegExp(`^\\s*${key}:`).test(line));
  if (at === -1) {
    return undefined;
  }
  const value = lines[at].slice(lines[at].indexOf(':') + 1).trim();
  if (!/^\|[-+]?$/.test(value)) {
    return value;
  }
  const indent = lines[at].search(/\S/);
  const block = [];
  for (const line of lines.slice(at + 1)) {
    if (line.trim() && line.search(/\S/) <= indent) {
      break;
    }
    block.push(line);
  }
  return block.join('\n');
};

const packItems = (body) =>
  findingItems(body.replaceAll(/^([ \t]*)- path:/gm, '$1- id:')).map((item) => {
    const lines = item.replace(/^- id:/, 'path:').split('\n');
    const head = lines.join('\n');
    return {
      path: unquote(scalar(head, 'path')),
      range: unquote(scalar(head, 'range')),
      why: scalar(head, 'why'),
      anchor: trimmed(blockScalar(lines, 'anchor') ?? '')[0],
    };
  });

// The file's lines, only when the path stays inside the repo after symlinks:
// what is read here is printed into the pack.
const repoFile = (cwd, path) => {
  if (!path || isAbsolute(path)) {
    return null;
  }
  try {
    const file = realpathSync(join(cwd, path));
    const inside = relative(realpathSync(cwd), file);
    return inside === '..' || inside.startsWith(`..${sep}`)
      ? null
      : readFileSync(file, 'utf8').replace(/\n$/, '').split('\n');
  } catch {
    return null;
  }
};

// The anchor as written, or without the quotes YAML put round it.
const spellings = (anchor) => {
  const bare = unquote(anchor);
  return new Set([anchor, bare, bare.replaceAll("''", "'"), bare.replaceAll(/\\(["\\])/g, '$1')]);
};

// An item with its range moved to where the anchor is, nearest the stated start,
// and the excerpt read from disk; or what is wrong with it.
const slice = (item, cwd) => {
  const { path, range, why, anchor } = item;
  if (!path || !range || !why || !anchor) {
    return { wrong: `${path || 'an item'} is missing path, range, why or anchor` };
  }
  const file = repoFile(cwd, path);
  if (!file) {
    return { wrong: `${path} isn't a file in the repo` };
  }
  const [start, end = start] = range.split('-').map(Number);
  if (!(start >= 1 && end >= start)) {
    return { wrong: `${path}:${range} isn't a line range` };
  }
  const wanted = spellings(anchor);
  const [found] = file
    .flatMap((line, index) => (wanted.has(line.trim()) ? [index + 1] : []))
    .toSorted((a, b) => Math.abs(a - start) - Math.abs(b - start));
  if (!found) {
    return { wrong: `${path}:${range} has an anchor that isn't a line of the file` };
  }
  const last = Math.min(found + end - start, file.length);
  return { path, range: `${found}-${last}`, why, excerpt: file.slice(found - 1, last) };
};

const printPack = ({ located, conventions, tests }, unverified) =>
  [
    'located:',
    ...located.flatMap((item) => [
      `  - path: ${item.path}`,
      `    range: ${item.range}`,
      `    why: ${item.why}`,
      '    excerpt: |',
      ...item.excerpt.map((line) => `      ${line}`),
    ]),
    ...(unverified.length > 0 ? ['unverified:', ...unverified.map((path) => `  - ${path}`)] : []),
    `conventions: ${conventions}`,
    `tests: ${tests}`,
  ].join('\n');

/**
 * explore's pack, sliced from disk. `kept` is what an earlier reply already got
 * right, so this one need only hold the items that failed.
 * @returns {{ wrong: string } | { pack: object, bad: object[] }}
 */
export const readPack = (yaml, cwd, kept) => {
  if (LINKED_LOCATION.test(yaml)) {
    return { wrong: 'a location is a link, not a repo-relative path' };
  }
  const top = topLevel(yaml);
  const missing = (kept ? ['located'] : ['located', 'conventions', 'tests']).filter(
    (key) => !top.has(key)
  );
  if (missing.length > 0) {
    return { wrong: `missing ${missing.join(', ')}` };
  }
  if (!cwd) {
    return { wrong: 'no --cwd to read the excerpts from' };
  }
  const items = packItems(top.get('located')).map((item) => ({ item, ...slice(item, cwd) }));
  const located = [...(kept?.located ?? [])];
  const isNew = (item) =>
    !located.some((old) => old.path === item.path && old.range === item.range);
  // What this reply adds: a kept item repeated back answers nothing.
  const added = items.filter((item) => item.wrong || isNew(item));
  located.push(...added.filter((item) => !item.wrong));
  const bad = [
    // Asked for again and left out: still unverified.
    ...(kept?.bad ?? []).filter((old) => !added.some(({ item }) => item.path === old.path)),
    ...items.filter((item) => item.wrong).map(({ item, wrong }) => ({ path: item.path, wrong })),
  ];
  const block = (key) => kept?.[key] ?? top.get(key);
  return { pack: { located, conventions: block('conventions'), tests: block('tests') }, bad };
};

const readKept = (keep) => {
  try {
    return JSON.parse(readFileSync(keep, 'utf8'));
  } catch {
    return undefined;
  }
};

const classifyPack = (yaml, envelope, { cwd, followup, keep }, retry) => {
  const kept = followup && keep ? readKept(keep) : undefined;
  if (keep) {
    rmSync(keep, { force: true });
  }
  // With items already kept, a reply that can't be read loses only the ones asked for.
  let read =
    yaml === null
      ? { wrong: 'no ```yaml block at the end of the return' }
      : readPack(yaml, cwd, kept);
  if (read.wrong && kept?.located.length > 0) {
    read = { pack: kept, bad: kept.bad };
  }
  const { wrong, pack, bad } = read;
  if (wrong) {
    return retry('MALFORMED', wrong);
  }
  const why = bad.map((item) => item.wrong).join('; ');
  if (bad.length > 0 && (!followup || pack.located.length === 0)) {
    if (!followup && keep) {
      writeFileSync(keep, JSON.stringify({ ...pack, bad }));
    }
    return retry('MALFORMED', why);
  }
  const unverified = [...new Set(bad.map((item) => item.path))].filter((path) =>
    repoFile(cwd, path)
  );
  const reason = bad.length > 0 ? `the pack validates, but for: ${why}` : 'the pack validates';
  return out('use', 'OK', reason, envelope, printPack(pack, unverified));
};

// The two slips agy makes that a YAML parser refuses and a line reader doesn't:
// a plain value holding `: `, and `\'` inside single quotes. One follow-up fixes
// them; letting them through hands a strict reader an unparseable block.
// A single-quoted value whose quote closes before the line's end: `\'` taken
// for an escape. `''` is YAML's escape, so a backslash before one is fine.
const closesEarly = (value) => {
  if (!value.startsWith("'")) {
    return false;
  }
  for (let i = 1; i < value.length; i += 1) {
    if (value[i] === "'") {
      if (value[i + 1] === "'") {
        i += 1;
      } else {
        return !/^[\s,}\]]*(#.*)?$/.test(value.slice(i + 1));
      }
    }
  }
  return false;
};

/** @returns {string | null} the first slip, or null */
export const yamlSlip = (yaml) => {
  for (const [index, line] of yaml.split('\n').entries()) {
    const value = line.match(/^\s*(?:- )?[A-Za-z_]+: (.+)$/)?.[1]?.trim();
    if (!value) {
      continue;
    }
    const plain = !/^['"{[|>&*!#]/.test(value);
    if ((plain && value.split(' #')[0].includes(': ')) || closesEarly(value)) {
      return `line ${index + 1} isn't valid YAML: quote a value that holds ': ', and double a ' inside single quotes`;
    }
  }
  return null;
};

/** @returns {string | null} what is wrong with the block, or null when it holds */
export const checkYaml = (yaml, roleName, mode) => {
  const role = ROLES[roleName];
  if (LINKED_LOCATION.test(yaml)) {
    return 'a location is a link, not a repo-relative path';
  }
  const slip = yamlSlip(yaml);
  if (slip) {
    return slip;
  }
  const top = topLevel(yaml);
  if (role.cases) {
    return checkCases(top);
  }
  const problem = checkTop(top, role, mode);
  if (problem) {
    return problem;
  }

  const status = unquote(top.get('status'));
  const items = findingItems(top.get('findings'));
  if (status === 'clean' && items.length > 0) {
    return 'status clean with findings';
  }
  if (status === 'findings' && items.length === 0) {
    return 'status findings with none listed';
  }
  for (const item of items) {
    const wrong = checkFinding(item, role);
    if (wrong) {
      return wrong;
    }
  }
  return null;
};

const skillNotes = ({ skillsUnknown = [], skillsStale = [] }) => {
  const notes = [
    ...skillsUnknown.map((name) => `${name} load unknown`),
    ...skillsStale.map((s) => `${s.name} stale at ${s.path}, installed ${s.installed}`),
  ];
  return notes.length > 0 ? [`skills: ${notes.join('; ')}`] : [];
};

const out = (verdict, code, reason, envelope = {}, body = '') =>
  [
    `verdict: ${verdict}`,
    `code: ${code}`,
    `reason: ${reason}`,
    `conversation: ${envelope.agyConversationId ?? 'none'}   tokens: ${envelope.usage?.total_tokens ?? 'unknown'}`,
    ...skillNotes(envelope),
    '---',
    body,
  ].join('\n');

const classifyDone = (envelope, options, retry) => {
  const { role, mode, followup } = options;
  // Before the return itself: a judgment made without its skill isn't the role's.
  const unread = envelope.skillsNotLoaded ?? [];
  if (unread.length > 0) {
    return retry('SKILL_NOT_LOADED', `agy never read SKILL.md of: ${unread.join(', ')}`);
  }
  if (ROLES[role].sections) {
    const wrong = checkProse(envelope.rawResponse, role);
    return wrong
      ? retry('MALFORMED', wrong)
      : out('use', 'OK', 'the return validates', envelope, envelope.rawResponse.trim());
  }
  const yaml = lastYamlBlock(envelope.rawResponse);
  if (ROLES[role].pack) {
    return classifyPack(yaml, envelope, options, retry);
  }
  if (yaml === null) {
    return retry('MALFORMED', 'no ```yaml block at the end of the return');
  }
  const problem = checkYaml(yaml, role, mode);
  if (problem) {
    return retry('MALFORMED', problem);
  }
  const top = topLevel(yaml);
  const status = unquote(top.get('status'));
  if (status !== 'question') {
    // A refused call goes back to the model over ACP, which can still answer clean.
    return envelope.deniedActions?.length > 0 && ['clean', 'none'].includes(status)
      ? classifyError({ ...envelope, errorInfo: { code: 'ACTION_DENIED' } }, retry)
      : out('use', 'OK', 'the return validates', envelope, yaml);
  }
  return followup
    ? out('fallback', 'QUESTION', 'asked again after the answer', envelope)
    : out('ask', 'QUESTION', 'agy needs an answer first', envelope, unquote(top.get('question')));
};

const classifyPermission = (envelope, followup) =>
  followup
    ? out('fallback', 'NEEDS_PERMISSION', 'asked for paths again after the answer', envelope)
    : out(
        'permission',
        'NEEDS_PERMISSION',
        envelope.permissionRequest?.reason ?? 'agy wants to read outside the repo',
        envelope,
        (envelope.permissionRequest?.requestedPaths ?? []).join('\n')
      );

const classifyError = (envelope, retry) => {
  const code = envelope.errorInfo?.code;
  if (!code) {
    // main()'s catch in the bridge: it couldn't reach or start its daemon.
    return out('downgrade', 'BRIDGE_FAILURE', envelope.error ?? 'the bridge failed', envelope);
  }
  if (code === 'ACTION_DENIED') {
    const denied = (envelope.deniedActions ?? []).map((d) => d.action).join(', ');
    return retry(code, `denied: ${denied || 'an action'} — never read as no findings`);
  }
  if (FAIL_RUN.has(code)) {
    return out('downgrade', code, envelope.errorInfo.message ?? code, envelope);
  }
  if (FAIL_FALLBACK.has(code)) {
    return out('fallback', code, envelope.errorInfo.message ?? code, envelope);
  }
  return null;
};

const parse = (stdout) => {
  try {
    const envelope = JSON.parse(stdout);
    return envelope && typeof envelope === 'object' ? envelope : null;
  } catch {
    return null;
  }
};

/** One envelope (the bridge's whole stdout) → the next step, per agy.md's table. */
export const classify = (stdout, { role, mode, followup = false, cwd, keep }) => {
  const envelope = parse(stdout);
  if (!envelope) {
    return out('downgrade', 'BRIDGE_FAILURE', 'the bridge printed no JSON envelope');
  }

  const retry = (code, reason) =>
    followup
      ? out('fallback', code, `${reason}, after the one follow-up`, envelope)
      : out('followup', code, reason, envelope);

  const verdict = {
    done: () => classifyDone(envelope, { role, mode, followup, cwd, keep }, retry),
    needs_permission: () => classifyPermission(envelope, followup),
    cancelled: () => out('fallback', 'CANCELLED', envelope.cancelReason ?? 'cancelled', envelope),
    error: () => classifyError(envelope, retry),
  }[envelope.status]?.();

  // Anything not listed — an unknown code, a job still queued — is a failure, never a success.
  const unknown = envelope.errorInfo?.code ?? envelope.status ?? 'none';
  return (
    verdict ?? out('fallback', `UNKNOWN:${unknown}`, "an outcome the table doesn't list", envelope)
  );
};

// Through the .claude/skills/qoq symlink argv[1] isn't this file's path, and a
// script that compared them raw would silently do nothing.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const index = args.indexOf(`--${name}`);
    return index === -1 ? undefined : args[index + 1];
  };
  const role = flag('role');
  if (!ROLES[role]) {
    process.stdout.write(
      out('fallback', 'USAGE', `--role must be one of ${Object.keys(ROLES).join(', ')}`)
    );
  } else {
    let stdin = '';
    try {
      stdin = readFileSync(0, 'utf8');
    } catch {
      // nothing piped: the bridge never ran
    }
    process.stdout.write(
      `${classify(stdin, { role, mode: flag('mode'), followup: args.includes('--followup'), cwd: flag('cwd'), keep: flag('keep') })}\n`
    );
  }
}
