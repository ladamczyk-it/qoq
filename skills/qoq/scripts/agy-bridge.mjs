#!/usr/bin/env node
/**
 * Single-script IPC bridge (no MCP) between Claude Code (Skill/Bash) and Antigravity CLI (`agy`).
 *
 * Supports structured payloads (prompt + required skills + desiredOutput / jsonSchema)
 * and always emits a deterministic JSON envelope on stdout for Claude Code.
 *
 * Commands:
 *   node bridge.mjs status
 *   node bridge.mjs send [--skills a,b] [--desired-output json] [--json-schema json] <prompt>
 *   node bridge.mjs dispatch [--skills a,b] [--desired-output json] [--json-schema json] <prompt>
 *   node bridge.mjs send --stdin          (reads JSON { prompt, skills, desiredOutput, jsonSchema })
 *   node bridge.mjs dispatch --stdin
 *   node bridge.mjs watch [jobId]
 *   node bridge.mjs cancel [reason]
 *   node bridge.mjs reset
 *   node bridge.mjs close
 *   node bridge.mjs daemon
 */

import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const PROTOCOL_VERSION = 1;
const HANDSHAKE_TIMEOUT_MS = 5000;
const DEFAULT_HEARTBEAT_MS = Number(process.env.IPC_HEARTBEAT_MS || 60000);
const DEFAULT_JOB_TIMEOUT_MS = Number(process.env.AGY_TIMEOUT_MS || 600000);
const DEFAULT_IDLE_TTL_MS = 1800000; // 30 minutes
const IDLE_TTL_MS =
  process.env.IPC_IDLE_TTL_MS !== undefined
    ? Number(process.env.IPC_IDLE_TTL_MS)
    : DEFAULT_IDLE_TTL_MS;
const DEFAULT_AGY_MODE = process.env.AGY_MODE || "plan";
const MAX_JOB_EVENTS = 500;
const MAX_JOB_HISTORY = 50;
const AGY_BIN = process.env.AGY_BIN || "agy";
const SCRIPT_PATH = fileURLToPath(import.meta.url);

function extractGlobalSession(rawArgv) {
  let session = process.env.CLAUDE_AGY_IPC_SESSION || "default";
  const remaining = [];
  for (let i = 0; i < rawArgv.length; i += 1) {
    if (rawArgv[i] === "--session" && rawArgv[i + 1]) {
      session = rawArgv[i + 1];
      i += 1;
    } else {
      remaining.push(rawArgv[i]);
    }
  }
  const safeSession = session.replace(/[^a-zA-Z0-9._-]/g, "_") || "default";
  return {
    sessionName: safeSession,
    sockPath:
      process.env.CLAUDE_AGY_IPC_SOCK || `/tmp/claude-agy-ipc-${safeSession}.sock`,
    logPath:
      process.env.CLAUDE_AGY_IPC_LOG || `/tmp/claude-agy-ipc-${safeSession}.log`,
    remainingArgs: remaining,
  };
}

const CLI_CTX = extractGlobalSession(process.argv.slice(2));
const SOCK_PATH = CLI_CTX.sockPath;
const LOG_PATH = CLI_CTX.logPath;

function sendJsonLine(stream, payload) {
  if (!stream.writable || stream.destroyed) return false;
  stream.write(`${JSON.stringify(payload)}\n`);
  return true;
}

function attachNdjsonReader(stream, onMessage, onMalformed) {
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  rl.on("error", () => {});
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      onMessage(JSON.parse(trimmed));
    } catch (err) {
      if (onMalformed) onMalformed(err, trimmed);
    }
  });
  return rl;
}

function normalizeSkills(rawSkills) {
  if (!rawSkills) return [];
  const list = Array.isArray(rawSkills)
    ? rawSkills
    : String(rawSkills).split(",");
  return list
    .map((s) => String(s).trim().replace(/^\/+/, ""))
    .filter(Boolean);
}

function normalizeDirs(rawDirs) {
  if (!rawDirs) return [];
  const list = Array.isArray(rawDirs) ? rawDirs : [rawDirs];
  return list
    .flatMap((item) => String(item).split(","))
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => path.resolve(d));
}

// agy's skills dir holds symlinks into other trees (e.g. ~/.claude/plugins); headless agy
// denies reads outside the workspace, so each skill's real dir must be passed via --add-dir.
// agy expands skills from both its own dir and the shared ~/.gemini/config one.
const AGY_SKILLS_DIRS = (
  process.env.AGY_SKILLS_DIR ||
  ["antigravity-cli/skills", "config/skills"]
    .map((d) => path.join(process.env.HOME || "", ".gemini", d))
    .join(path.delimiter)
).split(path.delimiter);

// A skill agy lacks is linked in from what Claude Code has installed, so the
// Claude Code marketplace install is the whole setup. A plugin update moves its
// installPath and leaves the old link dangling: that reads as missing and is relinked.
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(process.env.HOME || "", ".claude");

function findSkill(dir, name, depth) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "deprecated");
  } catch {
    return null;
  }
  const here = entries.find((e) => e.name === name && fs.existsSync(path.join(dir, name, "SKILL.md")));
  if (here) return path.join(dir, name);
  if (depth === 0) return null;
  for (const e of entries) {
    const hit = findSkill(path.join(dir, e.name), name, depth - 1);
    if (hit) return hit;
  }
  return null;
}

function claudeSkillDir(name) {
  const own = path.join(CLAUDE_DIR, "skills", name);
  if (fs.existsSync(path.join(own, "SKILL.md"))) return own;
  let plugins = {};
  try {
    plugins = JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, "plugins", "installed_plugins.json"), "utf8")).plugins ?? {};
  } catch {
    return null;
  }
  // Newest install first: the cache keeps old versions, and their copies share names.
  const installs = Object.values(plugins)
    .flat()
    .sort((a, b) => String(b.lastUpdated ?? "").localeCompare(String(a.lastUpdated ?? "")));
  for (const { installPath } of installs) {
    const hit = installPath && findSkill(path.join(installPath, "skills"), name, 2);
    if (hit) return hit;
  }
  return null;
}

function linkSkill(name) {
  const source = claudeSkillDir(name);
  if (!source) return null;
  const target = path.join(AGY_SKILLS_DIRS[0], name);
  try {
    if (fs.lstatSync(target).isSymbolicLink()) fs.rmSync(target);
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

// Headless agy auto-denies shell commands outside the user's allowlist, so tell the model what it may run.
function allowedCommands() {
  try {
    const settingsPath = path.join(process.env.HOME || "", ".gemini", "antigravity-cli", "settings.json");
    const allow = JSON.parse(fs.readFileSync(settingsPath, "utf8")).permissions?.allow || [];
    return allow.flatMap((rule) => rule.match(/^command\((.+)\)$/)?.slice(1) ?? []);
  } catch {
    return [];
  }
}

function buildCompiledPrompt({ prompt, skills, desiredOutput, cwd, addDirs }) {
  const parts = [];

  // agy only expands a slash command when it is the very first token of the prompt.
  if (skills.length > 0) {
    parts.push(skills.map((s) => `/${s}`).join(" "));
  }

  const approvedExternal =
    addDirs && addDirs.length > 0
      ? `\nApproved additional readable paths: ${addDirs.join(", ")}`
      : "";

  parts.push(
    `[WORKSPACE & ADVISORY POLICY]\nWorkspace CWD: ${cwd}${approvedExternal}\nRole: Advisory / read-only exploration, code review, web search, and solution proposals. Do NOT edit, write, or delete any files.\nTool rule: This is a headless run: any denied action ends your turn with no answer. Read file contents with read_file. The only shell commands allowed are single, unchained, read-only commands starting with one of: ${allowedCommands().join(", ") || "(none)"}. The command must literally begin with that prefix: no git -C, cd, env vars or other flags in front (you already run in the Workspace CWD). Never chain commands with &&, ||, ;, | or redirects. List a directory (e.g. ls -la <dir>) before reading files rather than guessing paths, and never read inside .git. You may use subagents, but wait for their results before you reply. Never start background tasks or schedules: the run ends as soon as you reply, and anything still running is lost.\nExternal read rule: Stay within the Workspace CWD (and any approved additional paths above). If you need to read any file outside those directories, do NOT guess or read it silently — stop and respond ONLY with valid JSON using this exact schema so Claude Code can ask the user explicitly:\n{\n  "status": "needs_external_read_permission",\n  "requestedPaths": ["/absolute/path/outside/cwd"],\n  "reason": "Why reading this path is needed",\n  "partialFindings": "Optional summary gathered so far"\n}`
  );

  if (skills.length > 0) {
    parts.push(
      `[REQUIRED SKILLS]\nActivate and follow these skills in order: ${skills.join(", ")}. Read each skill's instructions before acting.`
    );
  }

  parts.push(`[TASK]\n${prompt}`);

  if (desiredOutput !== undefined && desiredOutput !== null && desiredOutput !== "") {
    const exampleText =
      typeof desiredOutput === "string"
        ? desiredOutput
        : JSON.stringify(desiredOutput, null, 2);
    parts.push(
      `[DESIRED OUTPUT FORMAT]\nRespond ONLY with valid JSON matching this exact structure (no extra commentary or markdown prose outside JSON):\n${exampleText}`
    );
  }

  return parts.join("\n\n");
}

function extractStructuredOutput(rawResponse) {
  if (typeof rawResponse !== "string") {
    return { outputFormat: "text", output: "" };
  }
  const trimmed = rawResponse.trim();
  if (!trimmed) {
    return { outputFormat: "text", output: "" };
  }

  const candidates = [trimmed];
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  if (fenceMatch) {
    candidates.push(fenceMatch[1].trim());
  }
  // With --json-schema, agy appends the schema-valid JSON as the last line after prose.
  const lastLine = trimmed.slice(trimmed.lastIndexOf("\n") + 1).trim();
  if (lastLine.startsWith("{") || lastLine.startsWith("[")) {
    candidates.push(lastLine);
  }

  for (const candidate of candidates) {
    try {
      return { outputFormat: "json", output: JSON.parse(candidate) };
    } catch {
      // Fall through to text if not valid JSON.
    }
  }

  return { outputFormat: "text", output: rawResponse };
}

function classifyAgyError({ message, stderr = "", finishedReason = "", errCode = "", timedOut = false }) {
  const combined = `${message || ""} ${stderr || ""} ${finishedReason || ""}`.toLowerCase();

  if (errCode === "ENOENT") {
    return {
      code: "BINARY_NOT_FOUND",
      retryable: false,
      suggestedAction: "check_agy_install",
      message: message || `Executable not found: ${AGY_BIN}`,
    };
  }
  if (timedOut) {
    return {
      code: "TIMEOUT",
      retryable: true,
      suggestedAction: "retry_or_increase_timeout",
      message: message || "Antigravity CLI turn timed out",
    };
  }
  if (/token|context.?length|context window|max.?tokens|too long|prompt is too large|exceeds.*limit/.test(combined)) {
    return {
      code: "TOKEN_LIMIT_EXCEEDED",
      retryable: false,
      suggestedAction: "reset_and_shrink_prompt",
      message: message || stderr.trim() || "Token or context limit exceeded",
    };
  }
  if (/429|rate.?limit|quota|resource.?exhausted|too many requests/.test(combined)) {
    return {
      code: "RATE_LIMIT",
      retryable: true,
      suggestedAction: "retry_with_backoff",
      message: message || stderr.trim() || "Rate limit or quota exhausted",
    };
  }
  if (/econnreset|etimedout|enotfound|econnrefused|eai_again|socket hang up|network|connection (lost|reset|refused|closed)|offline|unavailable|fetch failed/.test(combined)) {
    return {
      code: "NETWORK_ERROR",
      retryable: true,
      suggestedAction: "retry_same_session",
      message: message || stderr.trim() || "Network connection error",
    };
  }
  if (/401|403|unauthenticated|unauthorized|invalid api key|auth|login|credential|permission denied/.test(combined)) {
    return {
      code: "AUTH_ERROR",
      retryable: false,
      suggestedAction: "reauthenticate_agy",
      message: message || stderr.trim() || "Authentication or permission error",
    };
  }
  if (/500|502|503|504|api error|internal error|overloaded|server error/.test(combined)) {
    return {
      code: "API_ERROR",
      retryable: true,
      suggestedAction: "retry_with_backoff",
      message: message || stderr.trim() || "Upstream API error",
    };
  }

  return {
    code: "AGY_ERROR",
    retryable: false,
    suggestedAction: "inspect_error_or_reset",
    message: message || stderr.trim() || "Antigravity CLI execution failed",
  };
}

// ---------------------------------------------------------------------------
// 1. Persistent IPC Daemon (owns socket, job queue, agy child, and session ID)
// ---------------------------------------------------------------------------

function runDaemon() {
  fs.rmSync(SOCK_PATH, { force: true });

  const state = {
    agyConversationId: null,
    activeJobId: null,
    activeChild: null,
    latestJobId: null,
    queue: [],
    jobs: new Map(),
    clients: new Map(),
    idleTimer: null,
  };

  function refreshIdleTimer() {
    if (state.idleTimer) {
      clearTimeout(state.idleTimer);
      state.idleTimer = null;
    }
    if (IDLE_TTL_MS > 0 && !state.activeChild && state.queue.length === 0) {
      state.idleTimer = setTimeout(() => shutdownDaemon("idle_ttl"), IDLE_TTL_MS);
    }
  }

  function broadcastToJobWatchers(job, frame) {
    for (const subSocket of job.watchers) {
      if (subSocket.destroyed) {
        job.watchers.delete(subSocket);
        continue;
      }
      sendJsonLine(subSocket, frame);
    }
  }

  function pushJobEvent(job, ev) {
    job.totalEventCount += 1;
    job.events.push(ev);
    if (job.events.length > MAX_JOB_EVENTS) {
      job.events.shift();
    }
  }

  function pruneOldJobs() {
    if (state.jobs.size <= MAX_JOB_HISTORY) return;
    for (const [id, job] of state.jobs.entries()) {
      if (state.jobs.size <= MAX_JOB_HISTORY) break;
      if (id === state.activeJobId || id === state.latestJobId) continue;
      if (job.status === "done" || job.status === "cancelled" || job.status === "error") {
        state.jobs.delete(id);
      }
    }
  }

  function spawnAgyForJob(job) {
    return new Promise((resolve) => {
      const jobCwd = job.payload.cwd;
      try {
        if (!fs.existsSync(jobCwd) || !fs.statSync(jobCwd).isDirectory()) {
          job.status = "error";
          job.errorInfo = {
            code: "INVALID_CWD",
            retryable: false,
            suggestedAction: "pass_valid_cwd",
            message: `Workspace directory does not exist: ${jobCwd}`,
          };
          job.error = job.errorInfo.message;
          job.finishedAt = new Date().toISOString();
          resolve();
          return;
        }
      } catch (err) {
        job.status = "error";
        job.errorInfo = {
          code: "INVALID_CWD",
          retryable: false,
          suggestedAction: "pass_valid_cwd",
          message: err.message,
        };
        job.error = err.message;
        job.finishedAt = new Date().toISOString();
        resolve();
        return;
      }

      const readableDirs = [...new Set([...job.payload.addDirs, ...job.payload.skillDirs])];
      const compiledPrompt = buildCompiledPrompt({
        prompt: job.payload.prompt,
        skills: job.payload.skills,
        desiredOutput: job.payload.desiredOutput,
        cwd: jobCwd,
        addDirs: readableDirs,
      });

      const args = [
        "--output-format",
        "stream-json",
        "--mode",
        job.payload.mode || DEFAULT_AGY_MODE,
      ];
      if (job.payload.model) {
        args.push("--model", job.payload.model);
      }
      if (job.payload.effort) {
        args.push("--effort", job.payload.effort);
      }
      for (const dir of readableDirs) {
        args.push("--add-dir", dir);
      }
      if (state.agyConversationId) {
        args.push("--conversation", state.agyConversationId);
      }
      if (job.payload.jsonSchema) {
        const schemaArg =
          typeof job.payload.jsonSchema === "string"
            ? job.payload.jsonSchema
            : JSON.stringify(job.payload.jsonSchema);
        args.push("--json-schema", schemaArg);
      }
      args.push("-p", compiledPrompt);

      const child = spawn(AGY_BIN, args, {
        cwd: jobCwd,
        stdio: ["ignore", "pipe", "pipe"],
      });
      state.activeChild = child;

      let finalResult = null;
      let stderrBuf = "";
      let timedOut = false;
      let settled = false;
      let lastEventAt = Date.now();
      const startedMs = Date.now();

      const heartbeatMs =
        Number.isFinite(job.heartbeatMs) && job.heartbeatMs > 0
          ? job.heartbeatMs
          : DEFAULT_HEARTBEAT_MS;
      const heartbeatHandle =
        heartbeatMs > 0
          ? setInterval(() => {
              if (job.requireWatcher && job.watchers.size === 0) {
                cancelJobById(job.id, "caller_disconnected");
                return;
              }
              const now = Date.now();
              broadcastToJobWatchers(job, {
                type: "heartbeat",
                jobId: job.id,
                status: job.status,
                message: "still_working",
                elapsedMs: now - startedMs,
                lastEventAgeMs: now - lastEventAt,
                agyAlive: Boolean(state.activeChild && !state.activeChild.killed),
                ts: now,
              });
            }, heartbeatMs)
          : null;
      if (heartbeatHandle) heartbeatHandle.unref();

      const timeoutMs =
        Number.isFinite(job.payload.timeoutMs) && job.payload.timeoutMs >= 0
          ? job.payload.timeoutMs
          : DEFAULT_JOB_TIMEOUT_MS;
      const timeoutHandle =
        timeoutMs > 0
          ? setTimeout(() => {
              timedOut = true;
              if (!child.killed) {
                child.kill("SIGTERM");
                setTimeout(() => {
                  if (!child.killed) child.kill("SIGKILL");
                }, 1500).unref();
              }
            }, timeoutMs)
          : null;

      function finishOnce() {
        if (settled) return;
        settled = true;
        if (heartbeatHandle) clearInterval(heartbeatHandle);
        if (timeoutHandle) clearTimeout(timeoutHandle);
        state.activeChild = null;
        job.finishedAt = new Date().toISOString();
        resolve();
      }

      attachNdjsonReader(
        child.stdout,
        (ev) => {
          lastEventAt = Date.now();
          if (ev?.conversation_id) {
            state.agyConversationId = ev.conversation_id;
          }
          if (ev?.event === "result" && ev.result) {
            finalResult = ev.result;
            if (ev.result.conversation_id) {
              state.agyConversationId = ev.result.conversation_id;
            }
          }
          pushJobEvent(job, ev);
          broadcastToJobWatchers(job, {
            type: "job_event",
            jobId: job.id,
            event: ev,
          });
        },
        (_err, raw) => {
          const ev = { event: "raw_stdout", raw };
          pushJobEvent(job, ev);
          broadcastToJobWatchers(job, { type: "job_event", jobId: job.id, event: ev });
        }
      );

      child.stderr.on("data", (chunk) => {
        stderrBuf += chunk.toString();
      });

      child.on("error", (err) => {
        if (job.cancelRequested) {
          job.status = "cancelled";
        } else {
          job.status = "error";
          job.errorInfo = classifyAgyError({
            message: err.message,
            stderr: stderrBuf,
            errCode: err.code,
            timedOut,
          });
          job.error = job.errorInfo.message;
        }
        finishOnce();
      });

      child.on("close", (code, signal) => {
        if (job.cancelRequested) {
          job.status = "cancelled";
          job.result = finalResult;
        } else if (timedOut) {
          job.status = "error";
          job.result = finalResult;
          job.errorInfo = classifyAgyError({
            message: `Antigravity CLI turn timed out after ${timeoutMs}ms`,
            stderr: stderrBuf,
            timedOut: true,
          });
          job.error = job.errorInfo.message;
        } else if (finalResult) {
          job.status = finalResult.status === "ERROR" ? "error" : "done";
          job.result = finalResult;
          const denied = finalResult.denied_actions || [];
          if (job.status === "done" && !String(finalResult.response ?? "").trim()) {
            // agy ends the turn with an empty response after a headless permission denial.
            job.status = "error";
            job.errorInfo = denied.length
              ? {
                  code: "ACTION_DENIED",
                  retryable: false,
                  suggestedAction: "rephrase_read_only_or_add_dir",
                  message: `agy stopped after denied actions: ${denied.map((d) => d.action).join(", ")}`,
                }
              : {
                  code: "EMPTY_RESPONSE",
                  retryable: true,
                  suggestedAction: "retry_same_session",
                  message: "agy finished without a response",
                };
            job.error = job.errorInfo.message;
          } else if (job.status === "error") {
            job.errorInfo = classifyAgyError({
              message: finalResult.error || `agy reported ERROR (reason=${finalResult.finished_reason || "unknown"})`,
              stderr: stderrBuf,
              finishedReason: finalResult.finished_reason || "",
            });
            job.error = job.errorInfo.message;
          }
        } else {
          job.status = "error";
          job.errorInfo = classifyAgyError({
            message: `agy exited code=${code} signal=${signal}${stderrBuf.trim() ? `: ${stderrBuf.trim()}` : ""}`,
            stderr: stderrBuf,
          });
          job.error = job.errorInfo.message;
        }
        finishOnce();
      });
    });
  }

  function serializeJob(job) {
    const rawResponse = job.result?.response ?? "";
    const parsed = extractStructuredOutput(rawResponse);
    const isExtPermReq =
      job.status === "done" &&
      parsed.outputFormat === "json" &&
      parsed.output?.status === "needs_external_read_permission" &&
      Array.isArray(parsed.output?.requestedPaths);

    const effectiveStatus = isExtPermReq ? "needs_permission" : job.status;
    const permissionRequest = isExtPermReq
      ? {
          type: "external_read",
          cwd: job.payload.cwd,
          requestedPaths: parsed.output.requestedPaths,
          reason:
            parsed.output.reason ||
            "Requested read access outside workspace directory",
          partialFindings: parsed.output.partialFindings ?? null,
        }
      : null;

    return {
      id: job.id,
      status: effectiveStatus,
      cwd: job.payload.cwd,
      mode: job.payload.mode || DEFAULT_AGY_MODE,
      addDirs: job.payload.addDirs,
      agyConversationId: state.agyConversationId,
      skillsRequested: job.payload.skills,
      skillsMissing: job.payload.skillsMissing,
      skillsLinked: job.payload.skillsLinked,
      deniedActions: job.result?.denied_actions ?? [],
      desiredOutputProvided: job.payload.desiredOutput !== undefined && job.payload.desiredOutput !== null,
      jsonSchemaProvided: Boolean(job.payload.jsonSchema),
      outputFormat: parsed.outputFormat,
      output: parsed.output,
      rawResponse,
      permissionRequest,
      usage: job.result?.usage ?? null,
      cancelReason: job.cancelReason,
      error: job.error,
      errorInfo: job.errorInfo ?? null,
      eventCount: job.totalEventCount,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
    };
  }

  async function drainQueue() {
    if (state.activeJobId || state.queue.length === 0) {
      refreshIdleTimer();
      return;
    }

    const job = state.queue.shift();
    if (job.cancelRequested) {
      job.status = "cancelled";
      job.finishedAt = new Date().toISOString();
      broadcastToJobWatchers(job, { type: "job_finished", job: serializeJob(job) });
      drainQueue();
      return;
    }

    state.activeJobId = job.id;
    job.status = "running";
    job.startedAt = new Date().toISOString();
    refreshIdleTimer();

    await spawnAgyForJob(job);

    state.activeJobId = null;
    broadcastToJobWatchers(job, { type: "job_finished", job: serializeJob(job) });
    pruneOldJobs();
    drainQueue();
  }

  function cancelJobById(jobId, reason) {
    const job = state.jobs.get(jobId);
    if (!job || (job.status !== "queued" && job.status !== "running")) return false;
    job.cancelRequested = true;
    job.cancelReason = reason || "cancelled by orchestrator";

    const qIdx = state.queue.indexOf(job);
    if (qIdx !== -1) {
      state.queue.splice(qIdx, 1);
      job.status = "cancelled";
      job.finishedAt = new Date().toISOString();
      broadcastToJobWatchers(job, { type: "job_finished", job: serializeJob(job) });
      return true;
    }

    if (state.activeJobId === jobId && state.activeChild && !state.activeChild.killed) {
      const proc = state.activeChild;
      proc.kill("SIGTERM");
      setTimeout(() => {
        if (!proc.killed) proc.kill("SIGKILL");
      }, 1500).unref();
    }
    return true;
  }

  function cancelWork(reason) {
    const cancelledIds = [];

    for (const queued of [...state.queue]) {
      if (cancelJobById(queued.id, reason)) cancelledIds.push(queued.id);
    }

    if (state.activeJobId && cancelJobById(state.activeJobId, reason)) {
      cancelledIds.push(state.activeJobId);
    }

    return cancelledIds;
  }

  const server = net.createServer((socket) => {
    const connectionId = randomUUID();
    const client = {
      connectionId,
      socket,
      phase: "AWAITING_HELLO",
      clientInfo: null,
      connectedAt: new Date().toISOString(),
    };
    state.clients.set(connectionId, client);

    const handshakeTimer = setTimeout(() => {
      if (client.phase !== "READY") {
        sendJsonLine(socket, {
          type: "error",
          code: "HANDSHAKE_TIMEOUT",
          message: `Expected hello within ${HANDSHAKE_TIMEOUT_MS}ms`,
        });
        socket.destroy();
      }
    }, HANDSHAKE_TIMEOUT_MS);

    attachNdjsonReader(
      socket,
      (msg) => {
        refreshIdleTimer();

        if (client.phase === "AWAITING_HELLO") {
          if (msg?.type !== "hello") {
            sendJsonLine(socket, {
              type: "error",
              code: "HANDSHAKE_REQUIRED",
              message: "First frame must be { type: 'hello', protocolVersion: 1 }",
            });
            return;
          }
          if (msg.protocolVersion !== PROTOCOL_VERSION) {
            sendJsonLine(socket, {
              type: "error",
              code: "VERSION_MISMATCH",
              expected: PROTOCOL_VERSION,
              received: msg.protocolVersion ?? null,
            });
            socket.destroy();
            return;
          }

          clearTimeout(handshakeTimer);
          client.phase = "READY";
          client.clientInfo = {
            client: msg.client || "unknown",
            pid: msg.pid ?? null,
          };

          sendJsonLine(socket, {
            type: "hello_ack",
            protocolVersion: PROTOCOL_VERSION,
            connectionId,
            daemonPid: process.pid,
            agyConversationId: state.agyConversationId,
            activeJobId: state.activeJobId,
            latestJobId: state.latestJobId,
          });
          return;
        }

        const requestId = msg?.requestId ?? null;

        switch (msg?.type) {
          case "ping": {
            client.lastPingAt = Date.now();
            const activeJob = state.activeJobId ? state.jobs.get(state.activeJobId) : null;
            sendJsonLine(socket, {
              type: "pong",
              requestId,
              ts: client.lastPingAt,
              activeJobId: state.activeJobId,
              activeJobStatus: activeJob?.status ?? null,
            });
            break;
          }

          case "status":
            sendJsonLine(socket, {
              type: "status_result",
              requestId,
              sessionName: CLI_CTX.sessionName,
              sockPath: SOCK_PATH,
              logPath: LOG_PATH,
              idleTtlMs: IDLE_TTL_MS,
              daemonPid: process.pid,
              agyConversationId: state.agyConversationId,
              activeJobId: state.activeJobId,
              latestJobId: state.latestJobId,
              queued: state.queue.length,
              clients: state.clients.size,
            });
            break;

          case "dispatch": {
            const rawPayload = msg.payload || {};
            const promptText =
              typeof rawPayload.prompt === "string" ? rawPayload.prompt.trim() : "";
            if (!promptText) {
              sendJsonLine(socket, {
                type: "error",
                requestId,
                code: "INVALID_PAYLOAD",
                message: "payload.prompt must be a non-empty string",
              });
              return;
            }
            const jobId = randomUUID();
            const skills = normalizeSkills(rawPayload.skills);
            const skillLookup = resolveSkillDirs(skills);
            const job = {
              id: jobId,
              payload: {
                prompt: promptText,
                skills,
                skillDirs: skillLookup.found,
                skillsMissing: skillLookup.missing,
                skillsLinked: skillLookup.linked,
                desiredOutput: rawPayload.desiredOutput ?? null,
                jsonSchema: rawPayload.jsonSchema ?? null,
                cwd: path.resolve(rawPayload.cwd || process.cwd()),
                mode: rawPayload.mode || DEFAULT_AGY_MODE,
                model: rawPayload.model || null,
                effort: rawPayload.effort || null,
                addDirs: normalizeDirs([
                  ...(rawPayload.addDirs || []),
                  ...(rawPayload.allowExternalPaths || []),
                ]),
                timeoutMs: rawPayload.timeoutMs,
              },
              status: "queued",
              requireWatcher: Boolean(msg.requireWatcher),
              heartbeatMs:
                Number.isFinite(rawPayload.heartbeatMs) && rawPayload.heartbeatMs > 0
                  ? rawPayload.heartbeatMs
                  : DEFAULT_HEARTBEAT_MS,
              cancelRequested: false,
              cancelReason: null,
              events: [],
              totalEventCount: 0,
              result: null,
              error: null,
              errorInfo: null,
              watchers: new Set(),
              createdAt: new Date().toISOString(),
              startedAt: null,
              finishedAt: null,
            };
            if (msg.watch) {
              job.watchers.add(socket);
            }
            state.jobs.set(jobId, job);
            state.latestJobId = jobId;
            state.queue.push(job);
            sendJsonLine(socket, {
              type: "dispatched",
              requestId,
              job: serializeJob(job),
            });
            drainQueue();
            break;
          }

          case "watch": {
            const targetId = msg.jobId || state.activeJobId || state.latestJobId;
            const job = targetId ? state.jobs.get(targetId) : null;
            if (!job) {
              sendJsonLine(socket, {
                type: "error",
                requestId,
                code: "JOB_NOT_FOUND",
                message: "No matching job to watch",
              });
              return;
            }
            sendJsonLine(socket, {
              type: "watch_ack",
              requestId,
              job: serializeJob(job),
            });
            if (job.status === "queued" || job.status === "running") {
              job.watchers.add(socket);
            } else {
              sendJsonLine(socket, { type: "job_finished", job: serializeJob(job) });
            }
            break;
          }

          case "cancel": {
            const cancelledIds = cancelWork(msg.reason);
            sendJsonLine(socket, {
              type: "cancel_ack",
              requestId,
              cancelledIds,
              agyConversationId: state.agyConversationId,
            });
            break;
          }

          case "reset":
            cancelWork("session reset");
            state.agyConversationId = null;
            sendJsonLine(socket, { type: "reset_ack", requestId });
            break;

          case "shutdown":
            sendJsonLine(socket, { type: "shutdown_ack", requestId });
            shutdownDaemon("client_close");
            break;

          default:
            sendJsonLine(socket, {
              type: "error",
              requestId,
              code: "UNKNOWN_MESSAGE_TYPE",
              message: `Unsupported message type: ${msg?.type}`,
            });
        }
      },
      (err) => {
        sendJsonLine(socket, {
          type: "error",
          code: "MALFORMED_JSON",
          message: err.message,
        });
      }
    );

    socket.on("close", () => {
      clearTimeout(handshakeTimer);
      state.clients.delete(connectionId);
      for (const job of state.jobs.values()) {
        if (job.watchers.delete(socket)) {
          if (
            job.requireWatcher &&
            job.watchers.size === 0 &&
            (job.status === "queued" || job.status === "running")
          ) {
            cancelJobById(job.id, "caller_disconnected");
          }
        }
      }
    });
  });

  function shutdownDaemon(reason) {
    if (state.idleTimer) clearTimeout(state.idleTimer);
    cancelWork(`daemon shutdown: ${reason}`);
    server.close(() => {
      fs.rmSync(SOCK_PATH, { force: true });
      process.exit(0);
    });
    setTimeout(() => {
      fs.rmSync(SOCK_PATH, { force: true });
      process.exit(0);
    }, 2000).unref();
  }

  server.listen(SOCK_PATH, () => {
    try {
      fs.chmodSync(SOCK_PATH, 0o600);
    } catch {
      // Best-effort owner-only permissions.
    }
    refreshIdleTimer();
  });

  process.on("SIGINT", () => shutdownDaemon("SIGINT"));
  process.on("SIGTERM", () => shutdownDaemon("SIGTERM"));
}

// ---------------------------------------------------------------------------
// 2. Self-Bootstrapping IPC Client + Explicit Handshake
// ---------------------------------------------------------------------------

function tryConnectOnce(clientName) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(SOCK_PATH);
    const pending = new Map();
    const listeners = new Set();
    let handshaked = false;
    let closedByClient = false;

    socket.on("error", (err) => {
      if (!handshaked) {
        reject(err);
        return;
      }
      for (const entry of pending.values()) entry.reject(err);
      pending.clear();
      for (const fn of listeners) {
        fn({ type: "socket_error", error: err.message });
      }
    });

    socket.on("close", () => {
      if (!handshaked) return;
      for (const entry of pending.values()) {
        entry.reject(new Error("IPC_CONNECTION_LOST: daemon socket closed unexpectedly"));
      }
      pending.clear();
      if (!closedByClient) {
        for (const fn of listeners) {
          fn({ type: "socket_closed" });
        }
      }
    });

    attachNdjsonReader(socket, (msg) => {
      if (!handshaked) {
        if (msg.type === "hello_ack") {
          handshaked = true;
          resolve({
            helloAck: msg,
            request(payload) {
              const requestId = payload.requestId || randomUUID();
              return new Promise((res, rej) => {
                pending.set(requestId, { resolve: res, reject: rej });
                sendJsonLine(socket, { ...payload, requestId });
              });
            },
            onFrame(fn) {
              listeners.add(fn);
              return () => listeners.delete(fn);
            },
            close() {
              closedByClient = true;
              socket.end();
            },
          });
          return;
        }
        if (msg.type === "error") {
          socket.destroy();
          reject(new Error(`Handshake failed (${msg.code}): ${msg.message}`));
        }
        return;
      }

      if (msg.requestId && pending.has(msg.requestId)) {
        const entry = pending.get(msg.requestId);
        pending.delete(msg.requestId);
        if (msg.type === "error") {
          entry.reject(new Error(`${msg.code}: ${msg.message}`));
        } else {
          entry.resolve(msg);
        }
      }

      for (const fn of listeners) fn(msg);
    });

    socket.on("connect", () => {
      sendJsonLine(socket, {
        type: "hello",
        protocolVersion: PROTOCOL_VERSION,
        client: clientName,
        pid: process.pid,
      });
    });
  });
}

async function connectWithAutoDaemon({ clientName, autoStart = true }) {
  try {
    return await tryConnectOnce(clientName);
  } catch (err) {
    if (!autoStart || (err.code !== "ENOENT" && err.code !== "ECONNREFUSED")) {
      throw err;
    }
    if (err.code === "ECONNREFUSED") {
      fs.rmSync(SOCK_PATH, { force: true });
    }
    const logFd = fs.openSync(LOG_PATH, "a");
    const daemon = spawn(
      process.execPath,
      [SCRIPT_PATH, "daemon", "--session", CLI_CTX.sessionName],
      {
        detached: true,
        stdio: ["ignore", logFd, logFd],
        env: process.env,
      }
    );
    fs.closeSync(logFd);
    daemon.unref();

    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
      try {
        return await tryConnectOnce(clientName);
      } catch {
        // Retry until socket is ready.
      }
    }
    throw new Error(`Timed out waiting for IPC daemon on ${SOCK_PATH}`);
  }
}

// ---------------------------------------------------------------------------
// 3. Deterministic Payload Parsing & Output Envelope
// ---------------------------------------------------------------------------

function readStdinText() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

function parseJsonOrFile(value) {
  if (!value) return undefined;
  if (fs.existsSync(value) && fs.statSync(value).isFile()) {
    return JSON.parse(fs.readFileSync(value, "utf8"));
  }
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

async function parsePromptArgs(args) {
  let payload = {};
  const positional = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--stdin") {
      const raw = (await readStdinText()).trim();
      if (!raw) throw new Error("--stdin specified but stdin was empty");
      payload = { ...payload, ...JSON.parse(raw) };
    } else if (arg === "--payload") {
      payload = { ...payload, ...JSON.parse(args[++i] || "{}") };
    } else if (arg === "--payload-file") {
      payload = {
        ...payload,
        ...JSON.parse(fs.readFileSync(args[++i], "utf8")),
      };
    } else if (arg === "--skills") {
      payload.skills = normalizeSkills(args[++i]);
    } else if (arg === "--desired-output") {
      payload.desiredOutput = parseJsonOrFile(args[++i]);
    } else if (arg === "--json-schema") {
      payload.jsonSchema = parseJsonOrFile(args[++i]);
    } else if (arg === "--timeout-ms") {
      payload.timeoutMs = Number(args[++i]);
    } else if (arg === "--heartbeat-ms") {
      payload.heartbeatMs = Number(args[++i]);
    } else if (arg === "--cwd") {
      payload.cwd = args[++i];
    } else if (arg === "--mode") {
      payload.mode = args[++i];
    } else if (arg === "--model") {
      payload.model = args[++i];
    } else if (arg === "--add-dir") {
      payload.addDirs = [...(payload.addDirs || []), args[++i]];
    } else if (arg === "--prompt") {
      payload.prompt = args[++i];
    } else {
      positional.push(arg);
    }
  }

  if (!payload.prompt && positional.length > 0) {
    payload.prompt = positional.join(" ");
  }

  payload.skills = normalizeSkills(payload.skills);
  payload.cwd = path.resolve(payload.cwd || process.cwd());
  payload.mode = payload.mode || DEFAULT_AGY_MODE;
  payload.addDirs = normalizeDirs([
    ...(payload.addDirs || []),
    ...(payload.allowExternalPaths || []),
  ]);
  if (!payload.prompt || !String(payload.prompt).trim()) {
    throw new Error("A non-empty prompt is required");
  }
  return payload;
}

function buildEnvelope(command, fields) {
  return {
    ok: fields.error ? false : true,
    command,
    protocolVersion: PROTOCOL_VERSION,
    ...fields,
  };
}

function formatJobEnvelope(command, job) {
  return buildEnvelope(command, {
    ok: job.status !== "error",
    jobId: job.id,
    status: job.status,
    cwd: job.cwd,
    mode: job.mode,
    addDirs: job.addDirs,
    agyConversationId: job.agyConversationId,
    skillsRequested: job.skillsRequested,
    skillsMissing: job.skillsMissing,
    skillsLinked: job.skillsLinked,
    deniedActions: job.deniedActions,
    outputFormat: job.outputFormat,
    output: job.output,
    rawResponse: job.rawResponse,
    permissionRequest: job.permissionRequest ?? null,
    cancelReason: job.cancelReason,
    usage: job.usage,
    error: job.error,
    errorInfo: job.errorInfo ?? null,
  });
}

function waitForJobCompletion(client, jobId, heartbeatMs = DEFAULT_HEARTBEAT_MS) {
  return new Promise((resolve, reject) => {
    let pingInFlight = false;
    let settled = false;

    const cleanup = () => {
      if (pingTimer) clearInterval(pingTimer);
      off();
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const pingTimer =
      heartbeatMs > 0
        ? setInterval(async () => {
            if (pingInFlight || settled) return;
            pingInFlight = true;
            const ackTimeout = setTimeout(() => {
              fail(new Error("IPC_HEARTBEAT_TIMEOUT: daemon failed to answer ping"));
            }, Math.min(10000, Math.max(2000, heartbeatMs)));
            try {
              await client.request({ type: "ping", role: "watcher", jobId });
              clearTimeout(ackTimeout);
              console.error(`[keepalive] client->daemon ping ok (job=${jobId})`);
            } catch (err) {
              clearTimeout(ackTimeout);
              fail(err);
            } finally {
              pingInFlight = false;
            }
          }, heartbeatMs)
        : null;
    if (pingTimer) pingTimer.unref();

    const off = client.onFrame((msg) => {
      if (msg.type === "job_event" && msg.jobId === jobId) {
        console.error(`[event] ${JSON.stringify(msg.event)}`);
      } else if (msg.type === "heartbeat" && msg.jobId === jobId) {
        console.error(
          `[heartbeat] ${msg.message} job=${jobId} elapsedMs=${msg.elapsedMs} agyAlive=${msg.agyAlive}`
        );
      } else if (msg.type === "job_finished" && msg.job?.id === jobId) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(msg.job);
      } else if (msg.type === "socket_error") {
        fail(new Error(`IPC_CONNECTION_LOST: ${msg.error}`));
      } else if (msg.type === "socket_closed") {
        fail(new Error("IPC_CONNECTION_LOST: daemon socket closed unexpectedly"));
      }
    });
  });
}

async function main() {
  const [cmd = "status", ...rest] = CLI_CTX.remainingArgs;

  if (cmd === "daemon") {
    runDaemon();
    return;
  }

  if (cmd === "close") {
    let client;
    try {
      client = await connectWithAutoDaemon({
        clientName: "claude-skill-close",
        autoStart: false,
      });
    } catch (err) {
      if (err.code === "ENOENT" || err.code === "ECONNREFUSED") {
        console.log(
          JSON.stringify(
            buildEnvelope("close", { status: "closed", note: "daemon was not running" }),
            null,
            2
          )
        );
        return;
      }
      throw err;
    }
    await client.request({ type: "shutdown" });
    console.log(
      JSON.stringify(buildEnvelope("close", { status: "closed" }), null, 2)
    );
    client.close();
    return;
  }

  const client = await connectWithAutoDaemon({ clientName: `claude-skill-${cmd}` });

  try {
    if (cmd === "status") {
      const status = await client.request({ type: "status" });
      console.log(
        JSON.stringify(
          buildEnvelope("status", {
            status: "ready",
            sessionName: status.sessionName,
            sockPath: status.sockPath,
            logPath: status.logPath,
            idleTtlMs: status.idleTtlMs,
            daemonPid: status.daemonPid,
            agyConversationId: status.agyConversationId,
            activeJobId: status.activeJobId,
            latestJobId: status.latestJobId,
            queued: status.queued,
            clients: status.clients,
          }),
          null,
          2
        )
      );
    } else if (cmd === "dispatch") {
      const payload = await parsePromptArgs(rest);
      const res = await client.request({ type: "dispatch", payload, watch: false });
      console.log(JSON.stringify(formatJobEnvelope("dispatch", res.job), null, 2));
    } else if (cmd === "send") {
      const payload = await parsePromptArgs(rest);
      const hbMs =
        Number.isFinite(payload.heartbeatMs) && payload.heartbeatMs > 0
          ? payload.heartbeatMs
          : DEFAULT_HEARTBEAT_MS;
      const res = await client.request({
        type: "dispatch",
        payload,
        watch: true,
        requireWatcher: true,
      });
      const job = await waitForJobCompletion(client, res.job.id, hbMs);
      console.log(JSON.stringify(formatJobEnvelope("send", job), null, 2));
      if (job.status === "error") process.exitCode = 1;
    } else if (cmd === "watch") {
      let jobId;
      let hbMs = DEFAULT_HEARTBEAT_MS;
      for (let i = 0; i < rest.length; i += 1) {
        if (rest[i] === "--heartbeat-ms") {
          hbMs = Number(rest[++i]);
        } else if (!jobId) {
          jobId = rest[i];
        }
      }
      const ack = await client.request({ type: "watch", jobId });
      const job =
        ack.job.status === "queued" || ack.job.status === "running"
          ? await waitForJobCompletion(client, ack.job.id, hbMs)
          : ack.job;
      console.log(JSON.stringify(formatJobEnvelope("watch", job), null, 2));
      if (job.status === "error") process.exitCode = 1;
    } else if (cmd === "cancel") {
      const reason = rest.join(" ").trim() || "cancelled by orchestrator";
      const ack = await client.request({ type: "cancel", reason });
      console.log(
        JSON.stringify(
          buildEnvelope("cancel", {
            status: "cancelled",
            cancelledIds: ack.cancelledIds,
            agyConversationId: ack.agyConversationId,
            cancelReason: reason,
          }),
          null,
          2
        )
      );
    } else if (cmd === "reset") {
      await client.request({ type: "reset" });
      console.log(
        JSON.stringify(
          buildEnvelope("reset", { status: "reset", agyConversationId: null }),
          null,
          2
        )
      );
    } else {
      throw new Error(
        "Usage: node bridge.mjs <status|send|dispatch|watch|cancel|reset|close|daemon>"
      );
    }
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.log(
    JSON.stringify(
      buildEnvelope(CLI_CTX.remainingArgs[0] || "unknown", {
        status: "error",
        error: err.message,
      }),
      null,
      2
    )
  );
  process.exit(1);
});
