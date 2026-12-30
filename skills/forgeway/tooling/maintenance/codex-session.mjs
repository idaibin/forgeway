// Supplemental local evidence only. Never export a loadObserver from a transcript.
import path from "node:path";
import { assert, digest, hash } from "./common.mjs";

const uuid = value => typeof value === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/u.test(value);
const missing = reason => ({ status: "Not verified", reason });
export function noSession(reason) {
  return { discovery: missing(reason), entry_read: missing(reason), capability: missing(reason) };
}

export function validateSessionLog(filename, root) {
  assert(root && typeof filename === "string" && path.isAbsolute(filename) &&
    !filename.split(/[\\/]/u).includes("..") && /^rollout-[\w-]+\.jsonl$/u.test(path.basename(filename)), "MAINTENANCE_INPUT_INVALID");
}

// Match a single literal invocation. Never interpret shell text or search arbitrary output.
function matches(command, program, file, suffix = "") {
  if (!Array.isArray(command) || command.length !== 3 ||
      !["/bin/zsh", "/bin/bash", "/bin/sh"].includes(command[0]) || !["-lc", "-c"].includes(command[1])) return false;
  const forms = [];
  if (!file.includes("'")) forms.push("'" + file + "'");
  if (!/["$`\\]/u.test(file)) forms.push('"' + file + '"');
  if (/^\/[\w./-]+$/u.test(file)) forms.push(file);
  return forms.some(form => command[2] === program + " " + form + suffix);
}

function validation(output) {
  try {
    const { ok, schemas, validated_cases, errors } = JSON.parse(output);
    if (ok === true && Array.isArray(errors) && errors.length === 0 &&
        [schemas, validated_cases].every(n => Number.isSafeInteger(n) && n > 0))
      return { status: "recorded", schemas, validated_cases };
  } catch { /* A partial or unrelated output cannot establish a successful check. */ }
  return missing("validation-output-invalid");
}

function* records(data) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let count = 0;
  for (let offset = 0; offset < data.length;) {
    const end = data.indexOf(10, offset);
    assert(end > offset && ++count <= 100000, "session-incomplete");
    yield JSON.parse(decoder.decode(data.subarray(offset, end)));
    offset = end + 1;
  }
}

function currentTurn(data, sessionId, installed, since) {
  const rows = records(data);
  const first = rows.next().value, meta = first.payload;
  if (first.type !== "session_meta" || meta.id !== sessionId || meta.session_id !== sessionId ||
      meta.originator !== "Codex Desktop" || meta.source !== "vscode") return noSession("session-identity-mismatch");
  const started = Date.parse(meta.timestamp), now = Date.now();
  if (!(started >= since && started <= now)) return noSession("session-outside-installation");

  const entry = path.join(installed.root, "SKILL.md");
  const validator = path.join(installed.root, "tooling/validate.mjs");
  const key = JSON.stringify(["host", "host", entry]);
  let turn, context, signals;
  for (const { type, payload: p } of rows) {
    if (type === "session_meta") return noSession("session-identity-mismatch");
    if (type === "event_msg" && p.type === "task_started") {
      turn = p.turn_id;
      context = false;
      signals = noSession("session-evidence-absent");
    }
    if (!uuid(turn)) continue;
    if (type === "turn_context") {
      if (p.turn_id !== turn) return noSession("session-turn-mismatch");
      context = true;
    }
    if (type === "world_state" && (p.full || p.state?.host_skills)) {
      const catalog = p.state?.host_skills;
      signals.discovery = catalog?.version === 1 && catalog.instructionsSent === true && catalog.entries?.[key]?.shown === true
        ? { status: "recorded" } : missing("catalog-entry-not-shown");
    }
    if (type !== "event_msg") continue;
    if (["task_complete", "turn_aborted"].includes(p.type)) { turn = null; continue; }
    const item = p.item;
    if (!context || p.type !== "item_completed" || item?.type !== "CommandExecution" ||
        p.thread_id !== sessionId || p.turn_id !== turn) continue;
    const output = item.aggregated_output;
    const success = item.status === "completed" && item.exit_code === 0 && typeof output === "string" &&
      Number.isSafeInteger(p.started_at_ms) && Number.isSafeInteger(p.completed_at_ms) &&
      started <= p.started_at_ms && p.started_at_ms <= p.completed_at_ms && p.completed_at_ms <= now;
    if (matches(item.command, "cat", entry)) {
      const expected = installed.files["SKILL.md"]?.sha256;
      signals.entry_read = success && output.length && digest(output) === expected
        ? { status: "recorded", sha256: expected } : missing("entry-read-failed-or-different");
    }
    if (matches(item.command, "node", validator, " --all"))
      signals.capability = success && installed.files["tooling/validate.mjs"]
        ? validation(output) : missing("validation-not-completed");
  }
  if (!uuid(turn) || !context) return noSession("session-active-turn-required");
  return { ...signals, session_ref: hash([sessionId, turn]) };
}

export async function readCodexSession(filename, sessionId, installed, since, read) {
  if (!uuid(sessionId) || !path.basename(filename).endsWith("-" + sessionId + ".jsonl"))
    return noSession("session-identity-mismatch");
  try {
    const { data } = await read(path.dirname(filename), path.basename(filename), { count: 0, bytes: 0 });
    return currentTurn(data, sessionId, installed, since);
  } catch { return noSession("session-unreadable-or-invalid"); }
}
