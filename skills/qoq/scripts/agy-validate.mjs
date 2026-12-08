#!/usr/bin/env node
// Turns one agy-acp.mjs (or agy-bridge.mjs, same envelope) envelope into the
// one thing the main thread does next, so references/agy.md's fallback table is
// applied the same way every run rather than read by eye. Pipe the client into it:
//
//   node <skill>/scripts/agy-acp.mjs --session <s> send --stdin < <payload> \
//     | node <skill>/scripts/agy-validate.mjs \
//         --role sheriff|review-spec|review-standards|architect|explore [--mode <mode>] [--followup]
//         [--cwd <repo>]   (explore: where its excerpts are checked)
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
//   ---
//   <the YAML block (use, explore's pack included), the whole prose return (use, architect),
//    the question (ask), or the requested paths (permission)>
//
// The YAML check is key presence and enum values, line by line, against each
// agent's **What you return** block — no YAML parser, since skill scripts
// import nothing. The architect returns prose: its four sections in order, with
// no file links, since what it cites lands in ticket Context. Explore returns a
// context pack (agy.md), and every excerpt in it must be in its file at its
// range: a pack that passes is read as true, which is what lets the main thread
// skip re-reading what it quotes.
// agy-validate.node-test.mjs fails when an agent file's block and these tables
// drift apart.
// ponytail: no real YAML parse; vendor a parser if evals show a malformed return passing.

import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, normalize } from 'node:path';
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
  architect: { sections: ['Contracts', 'Integration surface', 'Risks', 'Unknowns'] },
  explore: { pack: true },
};

export const REQUIRED = { TOP, FINDING };

const FAIL_FALLBACK = new Set([
  'EMPTY_RESPONSE',
  'TIMEOUT',
  'NETWORK_ERROR',
  'RATE_LIMIT',
  'API_ERROR',
  'TOKEN_LIMIT_EXCEEDED',
  'INVALID_CWD',
  'AGY_ERROR',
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

// The `located` items, each `{ path, range, excerpt }`; `excerpt: |` takes the
// lines indented under it.
const packItems = (body) =>
  findingItems(body.replaceAll(/^([ \t]*)- path:/gm, '$1- id:')).map((item) => {
    const lines = item.replace(/^- id:/, 'path:').split('\n');
    const at = lines.findIndex((line) => /^\s*excerpt:/.test(line));
    let excerpt = at === -1 ? undefined : unquote(lines[at].replace(/^\s*excerpt:/, ''));
    if (excerpt === '|' || excerpt === '|-') {
      const indent = lines[at].search(/\S/);
      const block = [];
      for (const line of lines.slice(at + 1)) {
        if (line.trim() && line.search(/\S/) <= indent) {
          break;
        }
        block.push(line);
      }
      excerpt = block.join('\n');
    }
    const head = lines.join('\n');
    return { path: unquote(scalar(head, 'path')), range: unquote(scalar(head, 'range')), excerpt };
  });

const trimmed = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

// Every non-blank excerpt line, in order, inside the cited range of the file.
const checkExcerpt = ({ path, range, excerpt }, cwd) => {
  if (!path || !range || excerpt === undefined) {
    return `${path || 'an item'} is missing path, range or excerpt`;
  }
  if (isAbsolute(path) || normalize(path).startsWith('..')) {
    return `${path} is not repo-relative`;
  }
  const [start, end = start] = range.split('-').map(Number);
  let file;
  try {
    file = readFileSync(join(cwd, path), 'utf8').split('\n');
  } catch {
    return `${path} doesn't exist`;
  }
  if (!(start >= 1 && end >= start && end <= file.length)) {
    return `${path}:${range} is outside the file`;
  }
  const want = trimmed(excerpt);
  const have = trimmed(file.slice(start - 1, end).join('\n'));
  let next = 0;
  for (const line of have) {
    if (line === want[next]) {
      next += 1;
    }
  }
  return want.length > 0 && next === want.length
    ? null
    : `${path}:${range} doesn't contain its excerpt verbatim`;
};

/** @returns {string | null} what is wrong with explore's pack, or null when it holds */
export const checkPack = (yaml, cwd) => {
  if (LINKED_LOCATION.test(yaml)) {
    return 'a location is a link, not a repo-relative path';
  }
  const top = topLevel(yaml);
  const missing = ['located', 'conventions', 'tests'].filter((key) => !top.has(key));
  if (missing.length > 0) {
    return `missing ${missing.join(', ')}`;
  }
  if (!cwd) {
    return 'no --cwd to check the excerpts against';
  }
  for (const item of packItems(top.get('located'))) {
    const wrong = checkExcerpt(item, cwd);
    if (wrong) {
      return wrong;
    }
  }
  return null;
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

const out = (verdict, code, reason, envelope = {}, body = '') =>
  [
    `verdict: ${verdict}`,
    `code: ${code}`,
    `reason: ${reason}`,
    `conversation: ${envelope.agyConversationId ?? 'none'}   tokens: ${envelope.usage?.total_tokens ?? 'unknown'}`,
    '---',
    body,
  ].join('\n');

const classifyDone = (envelope, { role, mode, followup, cwd }, retry) => {
  if (ROLES[role].sections) {
    const wrong = checkProse(envelope.rawResponse, role);
    return wrong
      ? retry('MALFORMED', wrong)
      : out('use', 'OK', 'the return validates', envelope, envelope.rawResponse.trim());
  }
  const yaml = lastYamlBlock(envelope.rawResponse);
  if (yaml === null) {
    return retry('MALFORMED', 'no ```yaml block at the end of the return');
  }
  if (ROLES[role].pack) {
    const wrong = checkPack(yaml, cwd);
    return wrong
      ? retry('MALFORMED', wrong)
      : out('use', 'OK', 'the pack validates', envelope, yaml);
  }
  const problem = checkYaml(yaml, role, mode);
  if (problem) {
    return retry('MALFORMED', problem);
  }
  const top = topLevel(yaml);
  if (unquote(top.get('status')) !== 'question') {
    return out('use', 'OK', 'the return validates', envelope, yaml);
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
export const classify = (stdout, { role, mode, followup = false, cwd }) => {
  const envelope = parse(stdout);
  if (!envelope) {
    return out('downgrade', 'BRIDGE_FAILURE', 'the bridge printed no JSON envelope');
  }

  const retry = (code, reason) =>
    followup
      ? out('fallback', code, `${reason}, after the one follow-up`, envelope)
      : out('followup', code, reason, envelope);

  const verdict = {
    done: () => classifyDone(envelope, { role, mode, followup, cwd }, retry),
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
      `${classify(stdin, { role, mode: flag('mode'), followup: args.includes('--followup'), cwd: flag('cwd') })}\n`
    );
  }
}
