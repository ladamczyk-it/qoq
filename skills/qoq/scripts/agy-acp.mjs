#!/usr/bin/env node
// The default transport for agy: `agy acp` over stdio. agy-bridge.mjs (the IPC
// daemon over `agy -p`) stays as the `future.unstable_skill_agy_transport: 'ipc'`
// opt-out, to compare the two. Same payload on stdin, same envelope on stdout,
// so agy-validate.mjs and agy.md's verdict table don't care which one ran.
//
//   node agy-acp.mjs --session <name> send --stdin < payload.json
//   node agy-acp.mjs --session <name> reset | close
//
// No daemon: each send spawns `agy acp`, runs one JSON-RPC prompt turn over
// stdio (NDJSON) and exits. A follow-up on the same session `session/load`s the
// sessionId the last send filed under /tmp/claude-agy-acp-<session>.json;
// reset and close delete that file, so the next send starts cold.
//
// Read-only the same two ways the bridge is: plan mode, set per session, and
// agy's own allowlist. Headless `agy -p` runs an allowlisted command unasked;
// `agy acp` asks the client even for those, so the client answers as -p would:
// allow once a single unchained command whose head is on the allowlist (the
// probe already refused any allowlist that could write), reject the rest. A
// rejection is a denied action, so an empty answer after it is ACTION_DENIED.
// The client advertises no fs or terminal capability.
//
// The helpers between the two `--- copied` lines are agy-bridge.mjs's, copied
// because the bridge is a byte copy of the ipc project's and runs on import.

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const PROTOCOL_VERSION = 1;
const AGY_BIN = process.env.AGY_BIN || 'agy';
const DEFAULT_AGY_MODE = process.env.AGY_MODE || 'plan';
const DEFAULT_JOB_TIMEOUT_MS = Number(process.env.AGY_TIMEOUT_MS || 900000);
// agy -p takes `--model gemini-4-neon-high`; ACP splits it into two config options.
const EFFORTS = ['low', 'medium', 'high', 'xhigh'];

// --- copied from agy-bridge.mjs (normalizeSkills … classifyAgyError)

function normalizeSkills(rawSkills) {
  if (!rawSkills) {
    return [];
  }
  const list = Array.isArray(rawSkills) ? rawSkills : String(rawSkills).split(',');
  return list.map((s) => String(s).trim().replace(/^\/+/, '')).filter(Boolean);
}

function normalizeDirs(rawDirs) {
  if (!rawDirs) {
    return [];
  }
  const list = Array.isArray(rawDirs) ? rawDirs : [rawDirs];
  return list
    .flatMap((item) => String(item).split(','))
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => path.resolve(d));
}

const AGY_SKILLS_DIRS = (
  process.env.AGY_SKILLS_DIR ||
  ['antigravity-cli/skills', 'config/skills']
    .map((d) => path.join(process.env.HOME || '', '.gemini', d))
    .join(path.delimiter)
).split(path.delimiter);

const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(process.env.HOME || '', '.claude');

function findSkill(dir, name, depth) {
  let entries;
  try {
    entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== 'deprecated');
  } catch {
    return null;
  }
  const here = entries.find(
    (e) => e.name === name && fs.existsSync(path.join(dir, name, 'SKILL.md'))
  );
  if (here) {
    return path.join(dir, name);
  }
  if (depth === 0) {
    return null;
  }
  for (const e of entries) {
    const hit = findSkill(path.join(dir, e.name), name, depth - 1);
    if (hit) {
      return hit;
    }
  }
  return null;
}

function claudeSkillDir(name) {
  const own = path.join(CLAUDE_DIR, 'skills', name);
  if (fs.existsSync(path.join(own, 'SKILL.md'))) {
    return own;
  }
  let plugins;
  try {
    plugins =
      JSON.parse(
        fs.readFileSync(path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json'), 'utf8')
      ).plugins ?? {};
  } catch {
    return null;
  }
  const installs = Object.values(plugins)
    .flat()
    .sort((a, b) => String(b.lastUpdated ?? '').localeCompare(String(a.lastUpdated ?? '')));
  for (const { installPath } of installs) {
    const hit = installPath && findSkill(path.join(installPath, 'skills'), name, 2);
    if (hit) {
      return hit;
    }
  }
  return null;
}

function linkSkill(name) {
  const source = claudeSkillDir(name);
  if (!source) {
    return null;
  }
  const target = path.join(AGY_SKILLS_DIRS[0], name);
  try {
    if (fs.lstatSync(target).isSymbolicLink()) {
      fs.rmSync(target);
    }
  } catch {
    // Nothing there yet.
  }
  try {
    fs.mkdirSync(AGY_SKILLS_DIRS[0], { recursive: true });
    fs.symlinkSync(source, target);
  } catch {
    return null;
  }
  return fs.realpathSync(target);
}

function resolveSkillDirs(skills) {
  const found = [];
  const missing = [];
  const linked = [];
  for (const name of skills) {
    const dir = AGY_SKILLS_DIRS.map((root) => path.join(root, name)).find((d) => fs.existsSync(d));
    const link = dir ? null : linkSkill(name);
    if (dir) {
      found.push(fs.realpathSync(dir));
    } else if (link) {
      found.push(link);
      linked.push(name);
    } else {
      missing.push(name);
    }
  }
  return { found, missing, linked };
}

function allowedCommands() {
  try {
    const settingsPath = path.join(
      process.env.HOME || '',
      '.gemini',
      'antigravity-cli',
      'settings.json'
    );
    const allow = JSON.parse(fs.readFileSync(settingsPath, 'utf8')).permissions?.allow || [];
    return allow.flatMap((rule) => rule.match(/^command\((.+)\)$/)?.slice(1) ?? []);
  } catch {
    return [];
  }
}

function buildCompiledPrompt({ prompt, skills, desiredOutput, cwd, addDirs }) {
  const parts = [];

  // agy only expands a slash command when it is the very first token of the prompt.
  if (skills.length > 0) {
    parts.push(skills.map((s) => `/${s}`).join(' '));
  }

  const approvedExternal =
    addDirs && addDirs.length > 0
      ? `\nApproved additional readable paths: ${addDirs.join(', ')}`
      : '';

  parts.push(
    `[WORKSPACE & ADVISORY POLICY]\nWorkspace CWD: ${cwd}${approvedExternal}\nRole: Advisory / read-only exploration, code review, web search, and solution proposals. Do NOT edit, write, or delete any files.\nTool rule: This is a headless run: any denied action ends your turn with no answer. Read file contents with read_file. The only shell commands allowed are single, unchained, read-only commands starting with one of: ${allowedCommands().join(', ') || '(none)'}. The command must literally begin with that prefix: no git -C, cd, env vars or other flags in front (you already run in the Workspace CWD). Never chain commands with &&, ||, ;, | or redirects. List a directory (e.g. ls -la <dir>) before reading files rather than guessing paths, and never read inside .git. You may use subagents, but wait for their results before you reply. Never start background tasks or schedules: the run ends as soon as you reply, and anything still running is lost.\nExternal read rule: Stay within the Workspace CWD (and any approved additional paths above). If you need to read any file outside those directories, do NOT guess or read it silently — stop and respond ONLY with valid JSON using this exact schema so Claude Code can ask the user explicitly:\n{\n  "status": "needs_external_read_permission",\n  "requestedPaths": ["/absolute/path/outside/cwd"],\n  "reason": "Why reading this path is needed",\n  "partialFindings": "Optional summary gathered so far"\n}`
  );

  if (skills.length > 0) {
    parts.push(
      `[REQUIRED SKILLS]\nActivate and follow these skills in order: ${skills.join(', ')}. Read each skill's instructions before acting.`
    );
  }

  parts.push(`[TASK]\n${prompt}`);

  if (desiredOutput !== undefined && desiredOutput !== null && desiredOutput !== '') {
    const exampleText =
      typeof desiredOutput === 'string' ? desiredOutput : JSON.stringify(desiredOutput, null, 2);
    parts.push(
      `[DESIRED OUTPUT FORMAT]\nRespond ONLY with valid JSON matching this exact structure (no extra commentary or markdown prose outside JSON):\n${exampleText}`
    );
  }

  return parts.join('\n\n');
}

function extractStructuredOutput(rawResponse) {
  if (typeof rawResponse !== 'string') {
    return { outputFormat: 'text', output: '' };
  }
  const trimmed = rawResponse.trim();
  if (!trimmed) {
    return { outputFormat: 'text', output: '' };
  }

  const candidates = [trimmed];
  // The bridge's fence regex backtracks; slicing between the fences reads the same.
  if (trimmed.startsWith('```') && trimmed.endsWith('```') && trimmed.length > 6) {
    candidates.push(trimmed.slice(trimmed.indexOf('\n') + 1, -3).trim());
  }
  const lastLine = trimmed.slice(trimmed.lastIndexOf('\n') + 1).trim();
  if (lastLine.startsWith('{') || lastLine.startsWith('[')) {
    candidates.push(lastLine);
  }

  for (const candidate of candidates) {
    try {
      return { outputFormat: 'json', output: JSON.parse(candidate) };
    } catch {
      // Fall through to text if not valid JSON.
    }
  }

  return { outputFormat: 'text', output: rawResponse };
}

function classifyAgyError({
  message,
  stderr = '',
  finishedReason = '',
  errCode = '',
  timedOut = false,
}) {
  const combined = `${message || ''} ${stderr || ''} ${finishedReason || ''}`.toLowerCase();

  if (errCode === 'ENOENT') {
    return {
      code: 'BINARY_NOT_FOUND',
      retryable: false,
      suggestedAction: 'check_agy_install',
      message: message || `Executable not found: ${AGY_BIN}`,
    };
  }
  if (timedOut) {
    return {
      code: 'TIMEOUT',
      retryable: true,
      suggestedAction: 'retry_or_increase_timeout',
      message: message || 'Antigravity CLI turn timed out',
    };
  }
  if (
    /token|context.?length|context window|max.?tokens|too long|prompt is too large|exceeds.*limit/.test(
      combined
    )
  ) {
    return {
      code: 'TOKEN_LIMIT_EXCEEDED',
      retryable: false,
      suggestedAction: 'reset_and_shrink_prompt',
      message: message || stderr.trim() || 'Token or context limit exceeded',
    };
  }
  if (/429|rate.?limit|quota|resource.?exhausted|too many requests/.test(combined)) {
    return {
      code: 'RATE_LIMIT',
      retryable: true,
      suggestedAction: 'retry_with_backoff',
      message: message || stderr.trim() || 'Rate limit or quota exhausted',
    };
  }
  if (
    /econnreset|etimedout|enotfound|econnrefused|eai_again|socket hang up|network|connection (lost|reset|refused|closed)|offline|unavailable|fetch failed/.test(
      combined
    )
  ) {
    return {
      code: 'NETWORK_ERROR',
      retryable: true,
      suggestedAction: 'retry_same_session',
      message: message || stderr.trim() || 'Network connection error',
    };
  }
  if (
    /401|403|unauthenticated|unauthorized|invalid api key|auth|login|credential|permission denied/.test(
      combined
    )
  ) {
    return {
      code: 'AUTH_ERROR',
      retryable: false,
      suggestedAction: 'reauthenticate_agy',
      message: message || stderr.trim() || 'Authentication or permission error',
    };
  }
  if (/500|502|503|504|api error|internal error|overloaded|server error/.test(combined)) {
    return {
      code: 'API_ERROR',
      retryable: true,
      suggestedAction: 'retry_with_backoff',
      message: message || stderr.trim() || 'Upstream API error',
    };
  }

  return {
    code: 'AGY_ERROR',
    retryable: false,
    suggestedAction: 'inspect_error_or_reset',
    message: message || stderr.trim() || 'Antigravity CLI execution failed',
  };
}

// --- copied end

// A shell request agy -p would have run unasked: one command, no chaining or
// redirects, starting with an allowlisted head (`ls` covers `ls -la`, not `lsof`).
const allowlisted = (tool) => {
  const command = String(tool.title ?? '').trim();
  if (tool.name !== 'run_command' && tool.kind !== 'execute') {
    return false;
  }
  if (!command || /[;&|<>`$()\n]/.test(command)) {
    return false;
  }
  return allowedCommands().some((head) => command === head || command.startsWith(`${head} `));
};

const args = process.argv.slice(2);
const sessionAt = args.indexOf('--session');
const session = (sessionAt >= 0 ? args[sessionAt + 1] : 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
const [cmd = 'send'] = args.filter((_, i) => i !== sessionAt && i !== sessionAt + 1);
const STATE = `/tmp/claude-agy-acp-${session}.json`;

const readState = () => {
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8')).sessionId ?? null;
  } catch {
    return null;
  }
};

const envelope = (fields) => ({
  ok: !fields.error,
  command: cmd,
  protocolVersion: PROTOCOL_VERSION,
  transport: 'acp',
  ...fields,
});

const print = (env) => {
  process.stdout.write(`${JSON.stringify(env, null, 2)}\n`);
  if (env.status === 'error') {
    process.exitCode = 1;
  }
};

const readStdin = async () => {
  let data = '';
  for await (const chunk of process.stdin) {
    data += chunk;
  }
  return data;
};

// The answer to one session/request_permission; a rejection joins deniedActions.
const permissionOutcome = ({ toolCall: tool = {}, options = [] }, job) => {
  const allow = allowlisted(tool) && options.find((o) => o.kind === 'allow_once');
  if (!allow) {
    job.deniedActions.push({
      action: tool.name ?? tool.kind ?? 'unknown',
      display_name: tool.title ?? tool.name ?? 'unknown',
    });
  }
  const pick =
    allow ||
    options.find((o) => o.kind === 'reject_once') ||
    options.find((o) => o.kind?.startsWith('reject'));
  return pick ? { outcome: 'selected', optionId: pick.optionId } : { outcome: 'cancelled' };
};

const configSets = ({ mode, model, effort }) => {
  const sets = [['mode', mode]];
  const split = model?.match(new RegExp(`^(.+)-(${EFFORTS.join('|')})$`));
  if (model) {
    sets.push(['model', split ? split[1] : model]);
  }
  const level = effort || split?.[2];
  if (level) {
    sets.push(['thought_level', level]);
  }
  return sets;
};

/**
 * One prompt turn over `agy acp`. Resolves the job fields the envelope needs;
 * never rejects, every failure is an errorInfo.
 */
const runTurn = (payload) =>
  new Promise((resolve) => {
    const job = {
      deniedActions: [],
      response: '',
      usage: null,
      agyConversationId: null,
      cancelReason: null,
    };
    const fail = (status, errorInfo) => {
      job.status = status;
      job.errorInfo = errorInfo;
      job.error = errorInfo?.message ?? null;
    };

    if (!fs.existsSync(payload.cwd) || !fs.statSync(payload.cwd).isDirectory()) {
      fail('error', {
        code: 'INVALID_CWD',
        retryable: false,
        suggestedAction: 'pass_valid_cwd',
        message: `Workspace directory does not exist: ${payload.cwd}`,
      });
      resolve(job);
      return;
    }

    const readable = [...new Set([...payload.addDirs, ...payload.skillDirs])];
    const child = spawn(AGY_BIN, ['acp', ...readable.flatMap((d) => ['--add-dir', d])], {
      cwd: payload.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    child.stdin.on('error', () => undefined); // EPIPE after a crash: close reports it.
    let stderr = '';
    let settled = false;
    let timedOut = false;
    let collecting = false;
    let nextId = 0;
    const pending = new Map();

    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      if (!child.killed) {
        child.kill('SIGTERM');
      }
      resolve(job);
    };
    const send = (msg) => {
      if (child.stdin.writable) {
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);
      }
    };
    const call = (method, params) =>
      new Promise((ok, ko) => {
        const id = nextId++;
        pending.set(id, { ok, ko });
        send({ id, method, params });
      });

    const timeoutMs = Number.isFinite(payload.timeoutMs)
      ? payload.timeoutMs
      : DEFAULT_JOB_TIMEOUT_MS;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            if (job.agyConversationId) {
              send({ method: 'session/cancel', params: { sessionId: job.agyConversationId } });
            }
            setTimeout(() => child.kill('SIGKILL'), 1500).unref();
          }, timeoutMs)
        : null;

    child.stderr.on('data', (d) => {
      stderr += d;
    });
    child.on('error', (err) => {
      fail('error', classifyAgyError({ message: err.message, stderr, errCode: err.code }));
      finish();
    });
    child.on('close', (code, signal) => {
      if (settled) {
        return;
      }
      const detail = stderr.trim() ? `: ${stderr.trim()}` : '';
      fail(
        'error',
        classifyAgyError({
          message: timedOut
            ? `Antigravity CLI turn timed out after ${timeoutMs}ms`
            : `agy exited code=${code} signal=${signal}${detail}`,
          stderr,
          timedOut,
        })
      );
      finish();
    });

    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return; // Not JSON-RPC: the close handler reports the exit.
      }
      if (msg.id !== undefined && !msg.method) {
        const waiter = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) {
          waiter?.ko(msg.error);
        } else {
          waiter?.ok(msg.result);
        }
      } else if (msg.method === 'session/update') {
        const u = msg.params.update;
        // session/load replays the history as updates: only this turn's text counts.
        if (collecting && u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') {
          job.response += u.content.text;
        }
      } else if (msg.method === 'session/request_permission') {
        send({ id: msg.id, result: { outcome: permissionOutcome(msg.params, job) } });
      } else if (msg.id !== undefined) {
        // fs/* and terminal/* were never advertised.
        send({ id: msg.id, error: { code: -32601, message: `${msg.method} is not offered` } });
      }
    });

    (async () => {
      await call('initialize', {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {},
        clientInfo: { name: 'qoq-agy-acp', version: '1' },
      });
      const prior = readState();
      if (prior) {
        await call('session/load', { sessionId: prior, cwd: payload.cwd, mcpServers: [] });
        job.agyConversationId = prior;
      } else {
        const { sessionId } = await call('session/new', { cwd: payload.cwd, mcpServers: [] });
        job.agyConversationId = sessionId;
      }
      fs.writeFileSync(STATE, JSON.stringify({ sessionId: job.agyConversationId }), {
        mode: 0o600,
      });
      for (const [configId, value] of configSets(payload)) {
        await call('session/set_config_option', {
          sessionId: job.agyConversationId,
          configId,
          value,
        });
      }
      collecting = true;
      const text = buildCompiledPrompt({ ...payload, addDirs: readable });
      const result = await call('session/prompt', {
        sessionId: job.agyConversationId,
        prompt: [{ type: 'text', text }],
      });
      job.usage = result.usage ? { ...result.usage, total_tokens: result.usage.totalTokens } : null;
      if (result.stopReason === 'cancelled' && timedOut) {
        fail('error', classifyAgyError({ message: `timed out after ${timeoutMs}ms`, timedOut }));
      } else if (result.stopReason === 'cancelled') {
        job.status = 'cancelled';
      } else if (result.stopReason !== 'end_turn') {
        fail('error', classifyAgyError({ message: `agy stopped: ${result.stopReason}` }));
      } else if (!job.response.trim()) {
        // Same as the bridge: an empty answer after a refusal is a denial, not "no findings".
        fail(
          'error',
          job.deniedActions.length
            ? {
                code: 'ACTION_DENIED',
                retryable: false,
                suggestedAction: 'rephrase_read_only_or_add_dir',
                message: `agy stopped after denied actions: ${job.deniedActions.map((d) => d.action).join(', ')}`,
              }
            : {
                code: 'EMPTY_RESPONSE',
                retryable: true,
                suggestedAction: 'retry_same_session',
                message: 'agy finished without a response',
              }
        );
      } else {
        job.status = 'done';
      }
      finish();
    })().catch((err) => {
      fail('error', classifyAgyError({ message: err?.message ?? String(err), stderr, timedOut }));
      finish();
    });
  });

const sendCommand = async () => {
  const raw = (await readStdin()).trim();
  if (!raw) {
    throw new Error('--stdin specified but stdin was empty');
  }
  const payload = JSON.parse(raw);
  if (!payload.prompt || !String(payload.prompt).trim()) {
    throw new Error('A non-empty prompt is required');
  }
  payload.skills = normalizeSkills(payload.skills);
  payload.cwd = path.resolve(payload.cwd || process.cwd());
  payload.mode = payload.mode || DEFAULT_AGY_MODE;
  payload.addDirs = normalizeDirs([
    ...(payload.addDirs || []),
    ...(payload.allowExternalPaths || []),
  ]);
  const skills = resolveSkillDirs(payload.skills);
  payload.skillDirs = skills.found;

  const job = await runTurn(payload);
  const parsed = extractStructuredOutput(job.response);
  const permission =
    job.status === 'done' &&
    parsed.outputFormat === 'json' &&
    parsed.output?.status === 'needs_external_read_permission' &&
    Array.isArray(parsed.output?.requestedPaths);

  print(
    envelope({
      ok: job.status !== 'error',
      jobId: randomUUID(),
      status: permission ? 'needs_permission' : job.status,
      cwd: payload.cwd,
      mode: payload.mode,
      addDirs: payload.addDirs,
      agyConversationId: job.agyConversationId,
      skillsRequested: payload.skills,
      skillsMissing: skills.missing,
      skillsLinked: skills.linked,
      deniedActions: job.deniedActions,
      outputFormat: parsed.outputFormat,
      output: parsed.output,
      rawResponse: job.response,
      permissionRequest: permission
        ? {
            type: 'external_read',
            cwd: payload.cwd,
            requestedPaths: parsed.output.requestedPaths,
            reason: parsed.output.reason || 'Requested read access outside workspace directory',
            partialFindings: parsed.output.partialFindings ?? null,
          }
        : null,
      cancelReason: job.cancelReason,
      usage: job.usage,
      error: job.error ?? null,
      errorInfo: job.errorInfo ?? null,
    })
  );
};

try {
  if (cmd === 'send') {
    await sendCommand();
  } else if (cmd === 'reset' || cmd === 'close') {
    fs.rmSync(STATE, { force: true });
    print(envelope({ status: cmd === 'reset' ? 'reset' : 'closed', agyConversationId: null }));
  } else {
    throw new Error('Usage: node agy-acp.mjs --session <name> <send --stdin|reset|close>');
  }
} catch (err) {
  print(envelope({ status: 'error', error: err.message }));
}
