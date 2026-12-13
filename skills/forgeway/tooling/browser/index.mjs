import { mockCommand } from './mock/index.mjs';
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { link, open, unlink } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { constants as osConstants, tmpdir } from "node:os";
import path from "node:path";
import { CdpSession, delay, discoverTargets, endpointUrl, evaluate, executeStep } from "./cdp.mjs";
import { flowFingerprint, validateBrowserFlow } from "./flow.mjs";

function fail(message, code = "BROWSER_INPUT_INVALID", exitCode = 2) {
  const error = new Error(message);
  error.code = code;
  error.exitCode = exitCode;
  throw error;
}

function one(flags, key) {
  const value = flags[key];
  if (value === undefined) return undefined;
  if (value === true || value.length !== 1) fail(`--${key} requires exactly one value`);
  return value[0];
}

function allow(flags, names) {
  for (const key of Object.keys(flags)) if (!names.includes(key)) fail(`unsupported browser option: --${key}`);
}

function readFlow(file) {
  if (!file) fail("--flow is required");
  const bytes = readFileSync(file);
  return { flow: validateBrowserFlow(JSON.parse(bytes.toString("utf8"))), sha256: flowFingerprint(bytes) };
}

// Dependency overrides are an internal deterministic-fixture seam, never CLI options.
export async function launchHeadless(chrome, {
  spawnChild = spawn, targets = discoverTargets,
  connect = (url) => CdpSession.connect(url), cleanupWaitMs = 1000, pollWaitMs = 100,
  removeProfile = (profile) => rmSync(profile, { recursive: true, force: true })
} = {}) {
  if (!chrome || !existsSync(chrome)) fail("--chrome must name an installed Chrome executable");
  const tailLimit = 16 * 1024;
  const pollMs = Number.isInteger(pollWaitMs) ? Math.min(100, Math.max(1, pollWaitMs)) : 100;
  const cleanupMs = Number.isInteger(cleanupWaitMs) ? Math.min(1000, Math.max(1, cleanupWaitMs)) : 1000;
  const spawnCodes = new Set(["EACCES", "ENOENT", "EAGAIN", "ENOMEM", "EMFILE", "ENFILE", "ENOTDIR", "EISDIR", "EINVAL", "EPERM"]);
  const messages = {
    BROWSER_LAUNCH_FAILED: "isolated Chrome launch failed",
    BROWSER_TARGET_AMBIGUOUS: "isolated Chrome target identity is ambiguous",
    BROWSER_ENDPOINT_INVALID: "isolated Chrome endpoint is invalid",
    BROWSER_RUNTIME_FAILED: "isolated Chrome launch runtime failed",
    BROWSER_CDP_TIMEOUT: "isolated Chrome CDP connection timed out",
    BROWSER_CDP_ERROR: "isolated Chrome CDP connection failed"
  };
  let child, profile, pendingSession, failure, failureStage, spawnCode = null, exitCode = null, signal = null;
  let stage = "profile", spawned = false, exited = false, closed = false, timeout = false, drainIncomplete = false;
  let capturing = true, stderrBytes = 0, tail = Buffer.alloc(0);
  let resolveFailure, resolveClose;
  const failed = new Promise((resolve) => { resolveFailure = resolve; });
  const settled = new Promise((resolve) => { resolveClose = resolve; });
  const launchError = (message) => Object.assign(new Error(message), { code: "BROWSER_LAUNCH_FAILED", exitCode: 3 });
  const noteFailure = (cause, phase = stage) => {
    if (failure || !capturing) return;
    failure = cause; failureStage = phase; resolveFailure(cause);
  };
  const observe = (operation) => Promise.race([operation, failed.then((cause) => { throw cause; })]);
  const checkFailure = () => { if (failure) throw failure; };
  const closePendingSession = () => {
    const session = pendingSession;
    pendingSession = undefined;
    try { session?.close(); } catch {} // Cleanup must not replace the launch failure.
  };
  const stopCapture = () => { capturing = false; tail = Buffer.alloc(0); };
  const stats = (cleanupConfirmed) => ({
    stage: failureStage ?? stage, spawn_code: spawnCode, exit_code: exitCode, signal,
    timeout, stderr_bytes: stderrBytes, stderr_tail_bytes: tail.length,
    stderr_truncated: stderrBytes > tailLimit, cleanup_confirmed: cleanupConfirmed
  });
  const recordExit = (code, killedBy) => {
    exitCode = Number.isInteger(code) && code >= 0 && code <= 255 ? code : null;
    signal = killedBy == null ? null : Object.hasOwn(osConstants.signals, killedBy) ? killedBy : "UNKNOWN";
  };
  const boundedWait = async (event, milliseconds, fallback) => {
    let timer;
    try { return await Promise.race([event, new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), milliseconds); })]); }
    finally { clearTimeout(timer); }
  };
  const waitForClose = () => closed ? Promise.resolve(true) : boundedWait(settled.then(() => true), cleanupMs, false);
  const knownLive = () => child && Number.isInteger(child.pid) && child.pid > 0 && child.exitCode === null && child.signalCode === null && !exited && !closed && spawnCode === null;
  const cleanupErrors = [];
  let disposal;
  const cleanupOwned = () => disposal ??= (async () => {
    const terminate = (signal) => {
      try { child.kill(signal); } catch { cleanupErrors.push(`isolated Chrome ${signal} failed`); }
    };
    if (child && !closed) {
      if (knownLive()) terminate("SIGTERM");
      await waitForClose();
      if (knownLive()) { terminate("SIGKILL"); await waitForClose(); }
      // An exit event alone does not confirm that child stdio is drained.
      if (exited && !closed) { drainIncomplete = true; child.stderr?.destroy(); }
    }
    let profileRemoved = !profile;
    if ((!child || closed) && !drainIncomplete && profile) {
      try { removeProfile(profile); profileRemoved = true; }
      catch { cleanupErrors.push("isolated Chrome profile removal failed"); }
    }
    return Object.freeze({
      cleanup_confirmed: (!child || closed) && !drainIncomplete && profileRemoved && !cleanupErrors.length,
      exit_confirmed: !child || exited || closed, close_confirmed: !child || closed,
      profile_removed: profileRemoved, errors: [...cleanupErrors]
    });
  })();
  const dispose = async () => {
    const diagnostic = await cleanupOwned();
    if (!diagnostic.cleanup_confirmed) {
      const error = new Error(`isolated Chrome cleanup unconfirmed ${JSON.stringify(diagnostic)}`);
      error.code = "BROWSER_CLEANUP_FAILED"; error.exitCode = 3; error.cleanupDiagnostics = diagnostic;
      throw error;
    }
    return diagnostic;
  };
  try {
    profile = mkdtempSync(path.join(tmpdir(), "forgeway-browser-"));
    stage = "spawn";
    try {
      child = spawnChild(chrome, ["--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    } catch (cause) {
      spawnCode = spawnCodes.has(cause.code) ? cause.code : "UNKNOWN";
      throw cause;
    }
    child.once("spawn", () => { spawned = true; });
    // Keep error handled even if the process emits a later cleanup error.
    child.on("error", (cause) => {
      if (!capturing) cleanupErrors.push("isolated Chrome process error");
      if (!failure && !spawned) spawnCode = spawnCodes.has(cause.code) ? cause.code : "UNKNOWN";
      noteFailure(cause, spawned ? stage : "spawn");
    });
    child.once("exit", (code, killedBy) => {
      if (closed) return;
      exited = true; recordExit(code, killedBy);
      noteFailure(launchError("isolated Chrome exited before CDP was ready"));
    });
    child.once("close", (code, killedBy) => {
      closed = true;
      if (!exited) recordExit(code, killedBy);
      resolveClose();
      noteFailure(launchError("isolated Chrome closed before CDP was ready"));
    });
    child.stderr.on("error", (cause) => noteFailure(cause));
    child.stderr.on("data", (chunk) => {
      if (!capturing) return; // Continue consuming after launch; never capture page activity.
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      stderrBytes = Math.min(Number.MAX_SAFE_INTEGER, stderrBytes + bytes.length);
      if (bytes.length >= tailLimit) tail = Buffer.from(bytes.subarray(bytes.length - tailLimit));
      else tail = Buffer.concat([tail.subarray(Math.max(0, tail.length - (tailLimit - bytes.length))), bytes]);
    });
    stage = "port-file";
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let index = 0; index < 100 && !existsSync(portFile); index += 1) {
      checkFailure();
      await boundedWait(failed.then((cause) => { throw cause; }), pollMs);
    }
    checkFailure();
    if (!existsSync(portFile)) { timeout = true; throw launchError("isolated Chrome did not expose CDP"); }
    const port = Number(readFileSync(portFile, "utf8").split("\n")[0]);
    const endpoint = `http://127.0.0.1:${port}`;
    stage = "target-discovery";
    const pages = await observe(targets(endpoint));
    checkFailure();
    if (pages.length !== 1) fail("isolated Chrome target identity is ambiguous", "BROWSER_TARGET_AMBIGUOUS", 3);
    stage = "cdp-connect";
    const opening = Promise.resolve(connect(pages[0].webSocketDebuggerUrl)).then((session) => {
      pendingSession = session;
      if (failure) { closePendingSession(); throw failure; }
      return session;
    });
    const session = await observe(opening);
    checkFailure();
    stage = "ready";
    stopCapture();
    pendingSession = undefined; // Transfer ownership only on successful return.
    return { endpoint, target: pages[0], session, child, profile, dispose, launchDiagnostics: stats(null) };
  } catch (cause) {
    noteFailure(cause);
    closePendingSession();
    const cleanup = await cleanupOwned();
    const diagnostic = Object.freeze(stats(cleanup.cleanup_confirmed));
    stopCapture();
    const code = Object.hasOwn(messages, failure.code) ? failure.code : "BROWSER_LAUNCH_FAILED";
    const error = new Error(`${messages[code]} ${JSON.stringify(diagnostic)}`, { cause: failure });
    error.code = code; error.exitCode = 3; error.launchDiagnostics = diagnostic;
    throw error;
  }
}

async function saveRecording(session, handle, output) {
  let bytes = 0;
  const hash = createHash("sha256");
  for (let index = 0; index < 100000; index += 1) {
    const chunk = await session.send("IO.read", { handle, size: 1048576 });
    const data = chunk.base64Encoded ? Buffer.from(chunk.data, "base64") : Buffer.from(chunk.data ?? "", "utf8");
    bytes += data.length;
    if (bytes > 2_000_000_000) fail("recording exceeds 2 GB limit", "BROWSER_RECORDING_TOO_LARGE", 3);
    if (data.length) {
      await output.writeFile(data);
      hash.update(data);
    }
    if (chunk.eof) return hash.digest("hex");
  }
  fail("recording stream did not finish", "BROWSER_RECORDING_INCOMPLETE", 3);
}

export function inspectVideo(file, probe = execFileSync) {
  const raw = probe("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_frames", "-show_entries", "format=duration,size:stream=codec_name,width,height:frame=best_effort_timestamp_time", "-of", "json", file], { encoding: "utf8", maxBuffer: 20_000_000 });
  const data = JSON.parse(raw);
  const video = data.streams?.find((stream) => stream.width && stream.height);
  const duration = Number(data.format?.duration);
  const times = data.frames?.map((frame) => Number(frame.best_effort_timestamp_time)).filter(Number.isFinite) ?? [];
  const frames = times.length;
  if (!video || !Number.isFinite(duration) || duration <= 0 || !Number.isInteger(frames) || frames < 2) fail("MP4 playback verification failed", "BROWSER_VIDEO_INVALID", 3);
  const gaps = times.slice(1).map((time, index) => (time - times[index]) * 1000).sort((a, b) => a - b);
  return { duration_seconds: duration, frames, measured_fps: Number((frames / duration).toFixed(2)), p95_frame_gap_ms: Number(gaps[Math.ceil(gaps.length * 0.95) - 1].toFixed(1)), max_frame_gap_ms: Number(gaps.at(-1).toFixed(1)), width: video.width, height: video.height, codec: video.codec_name, bytes: Number(data.format.size) };
}

export async function runRecordingActions(steps, maxDurationMs, execute, now = () => performance.now()) {
  const startedAt = now();
  const actions = [];
  for (const [index, step] of steps.entries()) {
    const actionStarted = now();
    if (actionStarted - startedAt > maxDurationMs) fail("flow exceeded max_duration_ms", "BROWSER_FLOW_TIMEOUT", 3);
    await execute(step);
    const actionFinished = now();
    if (actionFinished - startedAt > maxDurationMs) fail("flow exceeded max_duration_ms", "BROWSER_FLOW_TIMEOUT", 3);
    actions.push({ index, action: step.action, elapsed_ms: Math.round(actionFinished - actionStarted) });
  }
  return actions;
}

// Internal fixture overrides never become browser CLI flags.
export async function record(flags, {
  launchBrowser = launchHeadless, inspect = inspectVideo
} = {}) {
  allow(flags, ["flow", "out", "endpoint", "target-id", "launch-headless", "chrome", "compact", "json"]);
  const { flow, sha256 } = readFlow(one(flags, "flow"));
  const out = one(flags, "out");
  if (!out || path.extname(out).toLowerCase() !== ".mp4" || existsSync(out)) fail("--out must be a new MP4 path");
  if (!existsSync(path.dirname(path.resolve(out)))) fail("output parent directory does not exist");
  const launch = flags["launch-headless"] === true;
  if (launch === !!one(flags, "endpoint")) fail("choose exactly one of --endpoint or --launch-headless");
  if (launch && one(flags, "target-id")) fail("--target-id applies only to --endpoint");
  if (!launch && one(flags, "chrome")) fail("--chrome applies only to --launch-headless");
  let owned;
  let session;
  let target;
  let started = false;
  let result;
  let primary;
  const cleanup = [];
  const streams = new Set();
  const rememberStream = (response) => {
    if (response?.stream) streams.add(response.stream);
    return response?.stream;
  };
  const attempt = async (step, run) => {
    try { return await run(); } catch { cleanup.push(step); }
  };
  const temporary = path.resolve(out) + `.partial-${randomUUID()}`;
  let temporaryCreated = false;
  let published = false;
  const recordingError = (error) => {
    if (published) {
      const { path, sha256, bytes } = result.video;
      error.retainedVideo = { path, sha256, bytes };
    }
    return error;
  };
  try {
    if (launch) {
      owned = await launchBrowser(one(flags, "chrome"));
      ({ session, target } = owned);
    } else {
      const id = one(flags, "target-id");
      if (!id) fail("--target-id is required for an existing Chrome");
      const targets = await discoverTargets(one(flags, "endpoint"));
      target = targets.find((item) => item.id === id);
      if (!target) fail("target ID is not present in this Chrome", "BROWSER_TARGET_MISSING", 3);
      if (target.url !== flow.target_url) fail("target URL differs from the fixed flow", "BROWSER_TARGET_MISMATCH", 3);
      session = await CdpSession.connect(target.webSocketDebuggerUrl);
    }
    await session.send("Page.enable");
    await session.send("Runtime.enable");
    if (owned) {
      await session.send("Page.navigate", { url: flow.target_url });
      const until = Date.now() + 10000;
      while (await evaluate(session, "location.href") !== flow.target_url) {
        if (Date.now() >= until) fail("page navigation did not reach the fixed URL", "BROWSER_TARGET_MISMATCH", 3);
        await delay(50);
      }
    }
    const actual = await evaluate(session, "location.href");
    if (actual !== flow.target_url) fail("page URL differs from the fixed flow", "BROWSER_TARGET_MISMATCH", 3);
    if (flow.expected_viewport) {
      const viewport = await evaluate(session, "({width:innerWidth,height:innerHeight})");
      if (viewport.width !== flow.expected_viewport.width || viewport.height !== flow.expected_viewport.height) fail("effective viewport differs from the fixed flow", "BROWSER_VIEWPORT_MISMATCH", 3);
    }
    const cursor = { x: null, y: null };
    for (const step of flow.preflight ?? []) await executeStep(session, step, cursor);
    let start;
    // Method dispatch gives an authoritative capability result without relying on /json/protocol.
    try {
      start = await session.send("Page.startScreenRecording", { audio: flow.capture.audio, maxWidth: flow.capture.max_width, maxHeight: flow.capture.max_height, frameRate: flow.capture.frame_rate });
    } catch (error) {
      if (error.code === "BROWSER_CDP_ERROR" && error.protocolCode === -32601) {
        fail("this Chrome does not expose native screen recording", "BROWSER_RECORDING_UNAVAILABLE", 3);
      }
      throw error;
    }
    const startHandle = rememberStream(start);
    started = true;
    let actions;
    let actionError;
    try {
      actions = await runRecordingActions(flow.steps, flow.max_duration_ms, (step) => executeStep(session, step, cursor));
    } catch (error) { actionError = error; }
    let stop;
    try { stop = await session.send("Page.stopScreenRecording"); started = false; }
    catch (error) {
      if (!actionError) throw error;
      cleanup.push("stop_recording");
    }
    const handle = rememberStream(stop) ?? startHandle;
    if (actionError) {
      if (!handle && stop) cleanup.push("missing_stream");
      throw actionError;
    }
    if (!handle) fail("native recording returned no stream", "BROWSER_RECORDING_INCOMPLETE", 3);
    let output;
    let videoSha256;
    try {
      output = await open(temporary, "wx", 0o600);
      temporaryCreated = true;
      videoSha256 = await saveRecording(session, handle, output);
    }
    catch (error) {
      if (output) await attempt("close_partial", () => output.close());
      throw error;
    }
    await output.close();
    const video = inspect(temporary);
    if (video.duration_seconds > flow.max_duration_ms / 1000 + 2) fail("recording duration exceeds the fixed flow", "BROWSER_VIDEO_INVALID", 3);
    const smooth = video.measured_fps >= flow.capture.min_fps && video.p95_frame_gap_ms <= 100 && video.max_frame_gap_ms <= 500;
    result = { schema_version: "forgeway-browser-recording/1", status: smooth ? "pass" : "partial", target_id: target.id, target_url_sha256: flowFingerprint(Buffer.from(flow.target_url)), flow_sha256: sha256, action_count: actions.length, actions, video: { ...video, path: path.resolve(out), sha256: videoSha256, min_fps: flow.capture.min_fps, smoothness_verified: smooth }, authorizes_delivery: false };
  } catch (error) { primary = error; }
  if (started) {
    await attempt("stop_retry", async () => rememberStream(await session.send("Page.stopScreenRecording")));
  }
  for (const handle of streams) await attempt("close_stream", () => session.send("IO.close", { handle }));
  const teardownErrors = [];
  const teardown = async (run) => { try { await run(); } catch (error) { teardownErrors.push(error); } };
  if (session) await teardown(() => session.close());
  // The launcher confirms the owned process closed before cleaning its profile.
  if (owned) await teardown(() => owned.dispose());
  // A cleanup failure does not invalidate a complete, inspected recording.
  if (!primary && result) {
    try { await link(temporary, out); published = true; } catch (error) { primary = error; }
  }
  if (temporaryCreated) await attempt("remove_partial", async () => {
    try { await unlink(temporary); } catch (error) { if (error.code !== "ENOENT") throw error; }
  });
  if (teardownErrors.length) {
    const failures = primary ? [primary, ...teardownErrors] : teardownErrors;
    const detail = [...failures.map(error => `${error.code ? error.code + ": " : ""}${error.message}`),
      ...(cleanup.length ? [`recording cleanup: ${cleanup.join(", ")}`] : [])].join("; ");
    const error = new AggregateError(failures, `browser recording cleanup failed: ${detail}`, { cause: failures[0] });
    error.code = "BROWSER_CLEANUP_FAILED";
    error.exitCode = 3;
    error.cleanupDiagnostics = teardownErrors.find(item => item.cleanupDiagnostics)?.cleanupDiagnostics;
    throw recordingError(error);
  }
  if (primary) {
    // Capture and publication have already started; preserve the underlying error code.
    primary.exitCode ??= 3;
    if (cleanup.length) {
      primary.message += ` (recording cleanup: ${cleanup.join(", ")})`;
    }
    throw recordingError(primary);
  }
  if (cleanup.some((step) => step !== "remove_partial")) {
    throw recordingError(Object.assign(new Error(`recording cleanup failed: ${cleanup.join(", ")}`), {
      code: "BROWSER_RECORDING_CLEANUP_FAILED", exitCode: 3
    }));
  }
  if (cleanup.length) result.cleanup_warning = cleanup;
  return result;
}

// A present launcher can still be broken. Keep version probes bounded and
// keep their stderr out of the CLI contract.
function readProbeVersion(command, arg, firstLine = false) {
  try {
    const output = execFileSync(command, [arg], {
      encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      timeout: 2000, maxBuffer: 64 * 1024, killSignal: "SIGKILL"
    });
    return (firstLine ? output.split("\n")[0] : output).trim() || null;
  } catch { return null; }
}

export async function browserCommand(action, flags, positionals) {
  if (action === "mock") return mockCommand(positionals[2], flags, positionals);
  if (positionals.length !== 2) fail("unexpected browser command arguments");
  if (action === "validate") {
    allow(flags, ["flow", "compact", "json"]);
    const { flow, sha256 } = readFlow(one(flags, "flow"));
    return { schema_version: "forgeway-browser-flow-check/1", valid: true, flow_sha256: sha256, preflight_count: flow.preflight?.length ?? 0, step_count: flow.steps.length };
  }
  if (action === "doctor") {
    allow(flags, ["endpoint", "chrome", "compact", "json"]);
    const endpoint = one(flags, "endpoint");
    const chrome = one(flags, "chrome");
    const ffprobe = readProbeVersion("ffprobe", "-version", true);
    const chromeVersion = chrome && existsSync(chrome) ? readProbeVersion(chrome, "--version") : null;
    let connection = null;
    if (endpoint) {
      // Target discovery is read-only. A browser can reject or crash on protocol
      // schema discovery, and probing an active page would change its state.
      const probe = { reachable: false, targets: 0, native_recording: false, native_recording_status: "not_checked" };
      try { connection = { ...probe, reachable: true, targets: (await discoverTargets(endpoint, { redirect: "error" })).length }; }
      catch { connection = probe; }
    }
    return { schema_version: "forgeway-browser-doctor/2", ffprobe, chrome: chromeVersion, connection, launch_prerequisites_present: !!(ffprobe && chromeVersion), ready_for_existing: !!(ffprobe && connection?.native_recording) };
  }
  if (action === "targets") {
    allow(flags, ["endpoint", "compact", "json"]);
    const endpoint = one(flags, "endpoint");
    if (!endpoint) fail("--endpoint is required");
    return { schema_version: "forgeway-browser-targets/1", targets: (await discoverTargets(endpoint)).map(({ id, title, url }) => ({ id, title, url })) };
  }
  if (action === "record") return record(flags);
  fail(`unknown browser command: ${action}`);
}
