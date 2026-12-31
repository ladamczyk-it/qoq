#!/usr/bin/env node
// PreToolUse guard for every Bash call in a session running this skill (SKILL.md's
// frontmatter hook). Four rules:
//   - no glob read of a plan directory's files: it pulls later milestones into
//     the run (execute.md, Loading and resuming).
//   - the gate's check runs through check.mjs, never npx qoq --check or
//     npm run qoq:check by hand (fix.md, The check). check.mjs spawns the latter
//     itself, outside the Bash tool, so it never meets this hook.
//   - npx (and npm exec / npm x, which are npx under another name) is for qoq
//     only. Anything else runs as the project's own script, verbatim.
//   - node runs a script file, never inline code (-e, -p). A speed bump, not a
//     boundary: a script written to disk still runs.
//
// It judges the commands that run, not text that mentions one: quoted arguments,
// comments and heredoc bodies are skipped, while `$(…)`, backticks, `bash -c`,
// `eval` and a heredoc fed to a shell are read as commands.
//
// Reads the hook payload on stdin; exit 0 allows, exit 2 blocks with the reason
// on stderr.

import { dirname, join } from 'node:path';

import { segments } from './agent-guard.mjs';

// From argv, not import.meta.url: that resolves a symlinked skill to a path
// `allowed-tools` doesn't approve.
const CHECK = join(dirname(process.argv[1]), 'check.mjs');

const SHELL = /(^|[\s;&|(`/])(?:ba|z|da)?sh(?=\s|$)/;
const HEREDOC = /(?<!<)<<(?!<)-?[ \t]*(['"]?)([\w-]+)\1/;
const DOUBLE_QUOTED = String.raw`"(?:\\.|[^"\\])*"`;
const WORD = new RegExp(String.raw`(?:${DOUBLE_QUOTED}|'[^']*'|\\.|[^\s"'\\])+|\S+`, 'g');

const through = (text, char, from) => {
  const at = text.indexOf(char, from);
  return at === -1 ? text.length : at;
};

// Where the `)` closing the `$(` before `from` is.
const closingParen = (text, from) => {
  let depth = 1;
  let end = from;
  for (; end < text.length; end++) {
    depth += Number(text[end] === '(') - Number(text[end] === ')');
    if (!depth) {
      break;
    }
  }
  return end;
};

const substitution = (text, i) => {
  if (text[i] === '`') {
    const end = through(text, '`', i + 1);
    return { keep: '_', end, inner: text.slice(i + 1, end) };
  }
  if (!text.startsWith('$(', i)) {
    return undefined;
  }
  const end = closingParen(text, i + 2);
  return { keep: '_', end, inner: text.slice(i + 2, end) };
};

// Text a shell reads as data outside double quotes: a single-quoted span, a comment.
const literal = (text, i, out) => {
  if (text[i] === "'") {
    const end = through(text, "'", i + 1);
    return { keep: text.slice(i, end + 1), end };
  }
  if (text[i] === '#' && /(^|[\s;&|(])$/.test(out)) {
    return { keep: '', end: through(text, '\n', i + 1) - 1 };
  }
  return undefined;
};

// The text with substitutions and comments taken out; each substitution goes to
// `nested`. In a heredoc body quotes and `#` are plain characters.
const unnest = (text, nested, inBody = false) => {
  let out = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') {
      out += text.slice(i, i + 2);
      i++;
      continue;
    }
    const span = (!quoted && !inBody && literal(text, i, out)) || substitution(text, i);
    if (span) {
      out += span.keep;
      i = span.end;
      if (span.inner !== undefined) {
        nested.push(span.inner);
      }
      continue;
    }
    quoted = quoted !== (text[i] === '"' && !inBody);
    out += text[i];
  }
  return out;
};

// Heredoc bodies are data, unless a shell reads them or they expand `$(…)`.
const takeHeredocs = (command, nested) => {
  const lines = command.split('\n');
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    kept.push(lines[i]);
    const [opener, quote, tag] = HEREDOC.exec(lines[i]) ?? [];
    const end = opener ? lines.findIndex((l, j) => j > i && l.trim() === tag) : -1;
    if (end === -1) {
      continue;
    }
    const body = lines.slice(i + 1, end).join('\n');
    if (SHELL.test(lines[i].replace(opener, ' '))) {
      nested.push(body);
    } else if (!quote) {
      unnest(body, nested, true);
    }
    i = end;
  }
  return kept.join('\n');
};

const unquote = (word) => {
  if (word.length > 1 && word.startsWith("'") && word.endsWith("'")) {
    return word.slice(1, -1);
  }
  if (word.length > 1 && word.startsWith('"') && word.endsWith('"')) {
    return word.slice(1, -1).replaceAll(/\\(["\\$`])/g, '$1');
  }
  return word;
};

// The script `bash -c` or `eval` would run out of these words.
const inlineScripts = (words) => {
  const scripts = [];
  const shell = words.findIndex((w) => SHELL.test(w));
  const flag = words.findIndex((w, i) => i > shell && /^-[a-z]*c$/.test(w));
  if (shell !== -1 && flag !== -1 && words[flag + 1]) {
    scripts.push(unquote(words[flag + 1]));
  }
  const evalAt = words.indexOf('eval');
  if (evalAt !== -1) {
    scripts.push(
      words
        .slice(evalAt + 1)
        .map(unquote)
        .join(' ')
    );
  }
  return scripts;
};

// Every command line `command` would run, one per segment, with quoted prose
// replaced by `_`.
const commandLines = (command) => {
  const nested = [];
  const script = takeHeredocs(command.replaceAll('\\\n', ' '), nested);
  const lines = segments(unnest(script, nested)).map((segment) => {
    const words = segment.match(WORD) ?? [];
    nested.push(...inlineScripts(words));
    return words
      .map(unquote)
      .map((w) => (/\s/.test(w) ? '_' : w))
      .join(' ');
  });
  return [...lines, ...nested.flatMap(commandLines)];
};

// shortcut: catches a reader over a `*` glob, the way it was seen to happen; files
// named one by one, a loop or `find -exec` pass. Widen if a run finds one.
const READER = /^(?:cat|head|tail|grep|rg|sed|awk|more|less|nl)\s/;
const isGlob = (word) => {
  const last = word.slice(word.lastIndexOf('/') + 1);
  return last === '*' || (last.includes('*') && last.endsWith('.md'));
};
const PLAN_DIR = /\.qoq\/plans(\/|$)/;
const globsPlan = (lines) => {
  const inside = lines.some((line) => /^(cd|pushd)\s/.test(line) && PLAN_DIR.test(line));
  return lines
    .filter((line) => READER.test(line))
    .some((line) => line.split(' ').some((w) => isGlob(w) && (inside || PLAN_DIR.test(w))));
};

let input = '';
process.stdin
  .on('data', (d) => (input += d))
  .on('end', () => {
    const command = JSON.parse(input || '{}').tool_input?.command ?? '';
    const lines = commandLines(command);
    const runs = (pattern) => lines.some((line) => pattern.test(line));
    if (globsPlan(lines)) {
      process.stderr.write(
        "qoq: nothing in this call ran. Don't glob a plan directory: it loads later milestones. Read index.md alone, get the next ticket from ticket-brief.mjs, and open a milestone file by name.\n"
      );
      process.exit(2);
    }
    if (
      runs(/(^|[\s;&|(`])(?:npx|npm\s+(?:exec|x))\s+(?:-{1,2}[\w-]+\s+)*qoq\s[^;&|]*--check\b/) ||
      runs(/(^|[\s;&|(`])npm\s+run(?:-script)?\s+qoq:check\b/)
    ) {
      process.stderr.write(
        `qoq: nothing in this call ran. Run the gate as its own call: node "${CHECK}" .qoq/reports (add --skip-knip <file>... for one ticket). Then rerun the rest without npm run qoq:check or npx qoq --check.\n`
      );
      process.exit(2);
    }
    if (runs(/(^|[\s;&|(`])(?:npx|npm\s+(?:exec|x))\s+(?:-{1,2}[\w-]+\s+)*(?!qoq(?:\s|$))[^\s-]/)) {
      process.stderr.write(
        'qoq: npx is for qoq and nothing else. Run the project script verbatim (npm test, npm run <script>); a project with no script for this is a question for the user.\n'
      );
      process.exit(2);
    }
    if (runs(/(^|[\s;&|(`])node\s+(?:-\S+\s+)*?(?:-[a-zA-Z]*[ep]|--eval|--print)(?=[\s=]|$)/)) {
      process.stderr.write(
        "qoq: node runs a script file here, never inline code (-e, -p). Use the skill's scripts or the project's own; anything else is a question for the user.\n"
      );
      process.exit(2);
    }
  });
