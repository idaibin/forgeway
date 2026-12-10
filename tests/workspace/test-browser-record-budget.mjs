import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { CdpSession, executeStep } from "../../skills/forgeway/tooling/browser/cdp.mjs";
import { browserCommand, inspectVideo, launchHeadless, record, runRecordingActions } from "../../skills/forgeway/tooling/browser/index.mjs";

function run(durations, maxDurationMs) {
  let time = 50;
  const executed = [];
  const steps = durations.map((_, index) => ({ action: index === 0 ? "click" : "wait" }));
  const result = runRecordingActions(steps, maxDurationMs, async (step) => {
    executed.push(step.action);
    time += durations[executed.length - 1];
  }, () => time);
  return { result, executed };
}

const timeout = { code: "BROWSER_FLOW_TIMEOUT", exitCode: 3 };

test("a successful final wait that exceeds the action budget rejects the recording", async () => {
  const { result, executed } = run([250, 751], 1000);
  await assert.rejects(result, timeout);
  assert.deepEqual(executed, ["click", "wait"]);
});

test("an over-budget action does not start the next action", async () => {
  const { result, executed } = run([1001, 1], 1000);
  await assert.rejects(result, timeout);
  assert.deepEqual(executed, ["click"]);
});

test("actions finishing exactly within the budget keep their receipts", async () => {
  const { result } = run([100, 900], 1000);
  assert.deepEqual(await result, [
    { index: 0, action: "click", elapsed_ms: 100 },
    { index: 1, action: "wait", elapsed_ms: 900 },
  ]);
});

test("recording smoothness only counts frames from the primary video stream", () => {
  const format = { duration: "2", size: "4096" };
  const video = { codec_name: "av1", width: 320, height: 240 };
  const timestamps = (count, every) => Array.from({ length: count }, (_, i) => ({
    best_effort_timestamp_time: (i * every).toFixed(6),
  }));
  const videoFrames = timestamps(16, 0.125);
  const audioFrames = timestamps(94, 0.021333);
  const allFrames = [...videoFrames, ...audioFrames].sort(
    (a, b) => Number(a.best_effort_timestamp_time) - Number(b.best_effort_timestamp_time),
  );
  const result = inspectVideo("test.mp4", (command, args) => {
    assert.equal(command, "ffprobe");
    const selector = args.includes("-select_streams") ? args[args.indexOf("-select_streams") + 1] : null;
    assert.ok(selector === null || selector === "v:0");
    return JSON.stringify({
      format,
      streams: selector ? [video] : [video, { codec_name: "aac" }],
      frames: selector ? videoFrames : allFrames,
    });
  });
  assert.equal(result.frames, 16);
  assert.equal(result.measured_fps, 8);
  assert.equal(result.p95_frame_gap_ms, 125);
  assert.equal(result.max_frame_gap_ms, 125);
});

function recordingFixture(t, mode = "normal", { unavailable = false, sessionCloseError = false, streamCloseError = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), "forgeway-record-fixture-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const url = "data:text/html,synthetic-recording";
  const flow = {
    schema_version: "forgeway-browser-flow/1", target_url: url, max_duration_ms: 1000,
    capture: { frame_rate: 30, min_fps: 20, max_width: 320, max_height: 240, audio: false },
    steps: [{ action: "pause", duration_ms: 0 }]
  };
  const flowFile = join(root, "flow.json"), out = join(root, "capture.mp4");
  writeFileSync(flowFile, JSON.stringify(flow));
  const child = Object.assign(new EventEmitter(), { pid: 42, exitCode: null, signalCode: null, stderr: new PassThrough() });
  const signals = [], commands = [];
  let profile, closed = false, sessionClosed = false, removed = false, signalTime, timer;
  t.after(() => { clearTimeout(timer); child.stderr.destroy(); if (profile) rmSync(profile, { recursive: true, force: true }); });
  const finish = () => {
    child.exitCode = 0; child.emit("exit", 0, null);
    if (mode !== "exit-only") { closed = true; child.stderr.end(); child.emit("close", 0, null); }
  };
  child.kill = signal => {
    assert.equal(existsSync(profile), true, "profile must exist while its process can still run");
    signals.push(signal); signalTime ??= performance.now();
    if (mode === "error") child.emit("error", Error("synthetic kill error"));
    else if (mode === "throw") throw Error("synthetic kill throw");
    else if (mode === "slow") timer = setTimeout(finish, 350);
    else if (mode === "normal" || mode === "exit-only" || mode === "session-error" || mode === "remove-error") queueMicrotask(finish);
    else if (mode === "escalate" && signal === "SIGKILL") queueMicrotask(finish);
    return true;
  };
  const session = {
    send: async method => {
      commands.push(method);
      if (method === "Runtime.evaluate") return { result: { value: url } };
      if (method === "Page.startScreenRecording" && unavailable) throw Object.assign(Error("method unavailable"), { code: "BROWSER_CDP_ERROR", protocolCode: -32601 });
      if (method === "Page.stopScreenRecording") return { stream: "synthetic-stream" };
      if (method === "IO.read") return { data: "synthetic-video", eof: true };
      if (method === "IO.close" && mode === "already-closed") finish();
      if (method === "IO.close" && streamCloseError) throw Error("synthetic stream close error");
      return {};
    },
    close: () => { sessionClosed = true; if (sessionCloseError) throw Error("synthetic session close error"); }
  };
  const options = {
    inspect: file => {
      assert.equal(readFileSync(file, "utf8"), "synthetic-video");
      return { duration_seconds: 1, frames: 30, measured_fps: 30, p95_frame_gap_ms: 33.3, max_frame_gap_ms: 34, width: 320, height: 240, codec: "synthetic", bytes: 15 };
    },
    launchBrowser: chrome => launchHeadless(chrome, {
      cleanupWaitMs: mode === "slow" ? 500 : 20, pollWaitMs: 1,
      spawnChild(_exe, args) {
        profile = args.find(arg => arg.startsWith("--user-data-dir=")).slice("--user-data-dir=".length);
        queueMicrotask(() => { child.emit("spawn"); writeFileSync(join(profile, "DevToolsActivePort"), "1234\n"); });
        return child;
      },
      targets: async () => [{ id: "synthetic-target", webSocketDebuggerUrl: "ws://127.0.0.1:1234/devtools/page/test" }],
      connect: async () => session,
      removeProfile: value => {
        assert.equal(closed, true, "deletion requires a close acknowledgement");
        assert.equal(value, profile);
        if (mode === "remove-error") throw Error("synthetic removal failure");
        rmSync(value, { recursive: true, force: true }); removed = true;
      }
    })
  };
  const flags = { flow: [flowFile], out: [out], "launch-headless": true, chrome: [process.execPath] };
  return { flags, options, signals, commands, out, root, get profile() { return profile; }, get closed() { return closed; }, get removed() { return removed; }, get sessionClosed() { return sessionClosed; }, get signalTime() { return signalTime; } };
}

test("normal recording verifies the artifact and waits for its owned browser close", async t => {
  const f = recordingFixture(t);
  const result = await record(f.flags, f.options);
  assert.equal(result.status, "pass");
  assert.equal(result.action_count, 1);
  assert.equal(result.video.path, f.out);
  assert.equal(result.video.sha256, createHash("sha256").update("synthetic-video").digest("hex"));
  assert.equal(readFileSync(f.out, "utf8"), "synthetic-video");
  assert.equal(f.commands.filter(command => command === "Page.stopScreenRecording").length, 1);
  assert.equal(f.sessionClosed, true);
  assert.equal(f.closed, true);
  assert.equal(f.removed, true);
  assert.equal(existsSync(f.profile), false);
  assert.deepEqual(f.signals, ["SIGTERM"]);
  assert.equal(readdirSync(f.root).some(file => file.includes(".partial-")), false);
});

test("recording does not remove a slow-exiting browser profile after the old 300ms delay", { timeout: 3000 }, async t => {
  const f = recordingFixture(t, "slow");
  const result = await record(f.flags, f.options);
  assert.equal(result.status, "pass");
  assert.ok(performance.now() - f.signalTime >= 340);
  assert.equal(f.closed, true);
  assert.equal(f.removed, true);
  assert.deepEqual(f.signals, ["SIGTERM"]);
});

test("recording escalates only its still-live owned child and confirms close", async t => {
  const f = recordingFixture(t, "escalate");
  assert.equal((await record(f.flags, f.options)).status, "pass");
  assert.deepEqual(f.signals, ["SIGTERM", "SIGKILL"]);
  assert.equal(f.closed, true);
  assert.equal(f.removed, true);
});

for (const mode of ["never", "error", "throw", "exit-only", "remove-error"]) {
  test(`recording ${mode} cleanup fails explicitly and retains the owned profile and verified video`, { timeout: 3000 }, async t => {
    const f = recordingFixture(t, mode);
    await assert.rejects(record(f.flags, f.options), error => {
      assert.equal(error.code, "BROWSER_CLEANUP_FAILED");
      assert.equal(error.exitCode, 3);
      assert.equal(error.cleanupDiagnostics.cleanup_confirmed, false);
      assert.equal(error.cleanupDiagnostics.profile_removed, false);
      if (["error", "throw", "remove-error"].includes(mode)) assert.ok(error.cleanupDiagnostics.errors.length > 0);
      assert.equal(readFileSync(f.out, "utf8"), "synthetic-video");
      assert.deepEqual(error.retainedVideo, {
        path: f.out,
        sha256: createHash("sha256").update(readFileSync(f.out)).digest("hex"),
        bytes: Buffer.byteLength("synthetic-video")
      });
      return true;
    });
    assert.equal(existsSync(f.profile), true);
    assert.equal(f.removed, false);
    assert.equal(f.sessionClosed, true);
    assert.equal(readdirSync(f.root).some(file => file.includes(".partial-")), false);
    assert.deepEqual(f.signals, ["exit-only", "remove-error"].includes(mode) ? ["SIGTERM"] : ["SIGTERM", "SIGKILL"]);
  });
}

for (const streamCloseError of [false, true]) {
  test(`session cleanup failure retains verified video with stream failure=${streamCloseError}`, async t => {
    const f = recordingFixture(t, "session-error", { sessionCloseError: true, streamCloseError });
    await assert.rejects(record(f.flags, f.options), error => {
      assert.equal(error.code, "BROWSER_CLEANUP_FAILED");
      assert.equal(error.exitCode, 3);
      assert.match(error.message, /synthetic session close error/);
      if (streamCloseError) assert.match(error.message, /close_stream/);
      assert.equal(error.retainedVideo.path, f.out);
      assert.equal(error.retainedVideo.sha256, createHash("sha256").update(readFileSync(f.out)).digest("hex"));
      return true;
    });
    assert.equal(readFileSync(f.out, "utf8"), "synthetic-video");
    assert.equal(f.closed, true);
    assert.equal(f.removed, true);
  });
}

test("stream cleanup failure keeps the verified video and still fails", async t => {
  const f = recordingFixture(t, "normal", { streamCloseError: true });
  await assert.rejects(record(f.flags, f.options), error => {
    assert.equal(error.code, "BROWSER_RECORDING_CLEANUP_FAILED");
    assert.equal(error.exitCode, 3);
    assert.match(error.message, /close_stream/);
    assert.equal(error.retainedVideo.path, f.out);
    assert.equal(readFileSync(f.out, "utf8"), "synthetic-video");
    return true;
  });
});

test("publication conflict preserves the other file without claiming it as recorded evidence", async t => {
  const f = recordingFixture(t);
  const inspect = f.options.inspect;
  f.options.inspect = file => {
    const result = inspect(file);
    writeFileSync(f.out, "another writer's video");
    return result;
  };
  await assert.rejects(record(f.flags, f.options), error => {
    assert.equal(error.code, "EEXIST");
    assert.equal(error.retainedVideo, undefined);
    return true;
  });
  assert.equal(readFileSync(f.out, "utf8"), "another writer's video");
  assert.equal(readdirSync(f.root).some(file => file.includes(".partial-")), false);
});

test("failed video inspection removes its temporary file without a retained artifact claim", async t => {
  const f = recordingFixture(t);
  const invalid = Object.assign(Error("synthetic invalid video"), { code: "BROWSER_VIDEO_INVALID" });
  f.options.inspect = () => { throw invalid; };
  await assert.rejects(record(f.flags, f.options), error => error === invalid && error.retainedVideo === undefined);
  assert.equal(existsSync(f.out), false);
  assert.deepEqual(readdirSync(f.root), ["flow.json"]);
});

test("the CLI reports retained video metadata on stderr while cleanup exits nonzero", async t => {
  const f = recordingFixture(t);
  const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));
  const cdp = new URL("../../skills/forgeway/tooling/browser/cdp.mjs", import.meta.url).href;
  const script = `
    import childProcess from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    import { CdpSession } from ${JSON.stringify(cdp)};
    const url = "data:text/html,synthetic-recording";
    childProcess.execFileSync = () => JSON.stringify({
      format: { duration: "1", size: "15" },
      streams: [{ codec_name: "synthetic", width: 320, height: 240 }],
      frames: Array.from({ length: 30 }, (_, i) => ({ best_effort_timestamp_time: i / 30 }))
    });
    syncBuiltinESMExports();
    globalThis.fetch = async () => ({ ok: true, json: async () => [
      { type: "page", id: "fixture", url, webSocketDebuggerUrl: "ws://127.0.0.1:1234/devtools/page/fixture" }
    ] });
    CdpSession.connect = async () => ({
      async send(method) {
        if (method === "Runtime.evaluate") return { result: { value: url } };
        if (method === "Page.stopScreenRecording") return { stream: "fixture" };
        if (method === "IO.read") return { data: "synthetic-video", eof: true };
        return {};
      },
      close() { throw Error("synthetic session close error"); }
    });
    process.argv = ${JSON.stringify([process.execPath, cli, "browser", "record", "--endpoint", "http://127.0.0.1:1234", "--target-id", "fixture", "--flow", f.flags.flow[0], "--out", f.out])};
    await import(${JSON.stringify(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url).href)});
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", script], {
    encoding: "utf8", timeout: 15000, env: { ...process.env, NODE_NO_WARNINGS: "1" }
  });
  assert.equal(result.status, 3, result.stderr);
  assert.equal(result.stdout, "");
  const report = JSON.parse(result.stderr);
  assert.equal(report.schema_version, "forgeway-cli/1");
  assert.equal(report.error.code, "BROWSER_CLEANUP_FAILED");
  assert.deepEqual(report.error.retained_video, {
    path: f.out,
    sha256: createHash("sha256").update("synthetic-video").digest("hex"),
    bytes: Buffer.byteLength("synthetic-video")
  });
  assert.equal(readFileSync(report.error.retained_video.path, "utf8"), "synthetic-video");
});

test("an owned process that closed during recording is not signalled again", async t => {
  const f = recordingFixture(t, "already-closed");
  assert.equal((await record(f.flags, f.options)).status, "pass");
  assert.equal(f.removed, true);
  assert.deepEqual(f.signals, []);
});

test("a recording failure still closes its owner and retains the original failure", async t => {
  const f = recordingFixture(t, "normal", { unavailable: true });
  await assert.rejects(record(f.flags, f.options), { code: "BROWSER_RECORDING_UNAVAILABLE" });
  assert.equal(f.removed, true);
  assert.equal(existsSync(f.out), false);
});

test("session cleanup errors do not skip owned-process cleanup or hide recording failures", async t => {
  const f = recordingFixture(t, "session-error", { unavailable: true, sessionCloseError: true });
  await assert.rejects(record(f.flags, f.options), error => {
    assert.equal(error.code, "BROWSER_CLEANUP_FAILED");
    assert.equal(error.cause.code, "BROWSER_RECORDING_UNAVAILABLE");
    assert.match(error.message, /BROWSER_RECORDING_UNAVAILABLE: this Chrome does not expose native screen recording/);
    assert.match(error.message, /session close error/);
    assert.match(error.errors[1].message, /session close error/);
    return true;
  });
  assert.equal(f.closed, true);
  assert.equal(f.removed, true);
});

function pointerFixture({ blocked = false, blockOnMove = false } = {}) {
  const events = [];
  const child = {};
  const element = {
    getBoundingClientRect: () => ({ x: 10, y: 15, width: 40, height: 10 }),
    matches: () => false,
    contains: node => node === child,
  };
  const context = {
    document: {
      querySelector: selector => selector === "#target" ? element : null,
      elementFromPoint: (x, y) => !blocked && x === 30 && y === 20 ? child : {},
    },
    getComputedStyle: () => ({ visibility: "visible", display: "block" }),
  };
  const session = {
    async send(method, params) {
      if (method === "Runtime.evaluate") return { result: { value: runInNewContext(params.expression, context) } };
      assert.equal(method, "Input.dispatchMouseEvent");
      assert.equal(params.x, 30);
      assert.equal(params.y, 20);
      events.push(params.type);
      if (blockOnMove && params.type === "mouseMoved") blocked = true;
    },
  };
  return { events, run: (action = "click") => executeStep(session, { action, selector: "#target", duration_ms: 0 }, { x: null, y: null }) };
}

test("recording does not dispatch a click or hover onto an obstructing element", async () => {
  const fixture = pointerFixture({ blocked: true });
  await assert.rejects(fixture.run(), { code: "BROWSER_TARGET_NOT_ACTIONABLE" });
  await assert.rejects(fixture.run("hover"), { code: "BROWSER_TARGET_NOT_ACTIONABLE" });
  assert.deepEqual(fixture.events, []);
});

test("recording accepts a nested hit and checks again after moving the pointer", async () => {
  const normal = pointerFixture();
  await normal.run();
  assert.deepEqual(normal.events, ["mouseMoved", "mousePressed", "mouseReleased"]);
  const blocked = pointerFixture({ blockOnMove: true });
  await assert.rejects(blocked.run(), { code: "BROWSER_TARGET_NOT_ACTIONABLE" });
  assert.deepEqual(blocked.events, ["mouseMoved"]);
});


function streamFixture(t, { startError, startResult, stopResult, rejectStop, firstStopError, readError, closeError, loseOutputDir, forbidProtocol = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "forgeway-record-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const flow = join(dir, "flow.json");
  const outputDir = loseOutputDir ? join(dir, "output") : dir;
  if (loseOutputDir) mkdirSync(outputDir);
  const output = join(outputDir, "result.mp4");
  const targetUrl = "http://localhost/record-fixture";
  const endpoint = "http://127.0.0.1:1234";
  const commands = [];
  const closedStreams = [];
  let stops = 0;
  const requests = [];
  writeFileSync(flow, JSON.stringify({
    schema_version: "forgeway-browser-flow/1", target_url: targetUrl,
    capture: { audio: false, max_width: 320, max_height: 240, frame_rate: 12, min_fps: 8 },
    steps: readError || loseOutputDir || firstStopError ? [{ action: "pause", duration_ms: 1 }] : [{ action: "assert", selector: "#missing", state: "visible" }], max_duration_ms: 1000
  }));
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(url);
    if (url.endsWith("/json/list")) return { ok: true, json: async () => [
      { type: "page", id: "test", url: targetUrl, webSocketDebuggerUrl: "ws://127.0.0.1:1234/devtools/page/test" }
    ] };
    if (forbidProtocol) throw new Error("protocol introspection unavailable");
    return { ok: true, json: async () => ({
      domains: [{ domain: "Page", commands: [{ name: "startScreenRecording" }, { name: "stopScreenRecording" }] }]
    }) };
  });
  t.mock.method(CdpSession, "connect", async () => ({
    async send(method, params) {
      commands.push(method);
      if (method === "Runtime.evaluate") return { result: { value: params.expression === "location.href" ? targetUrl : { visible: false } } };
      if (method === "Page.startScreenRecording") {
        if (startError) throw startError;
        return startResult ?? {};
      }
      if (method === "Page.stopScreenRecording") {
        if (++stops === 1 && firstStopError) throw firstStopError;
        if (rejectStop) throw new Error("forced stop failure");
        if (loseOutputDir) rmSync(outputDir, { recursive: true, force: true });
        return stopResult ?? {};
      }
      if (method === "IO.read" && readError) throw readError;
      if (method === "IO.close") {
        closedStreams.push(params.handle);
        if (closeError) throw closeError;
      }
      return {};
    },
    close() { commands.push("close"); }
  }));
  return { output, dir, commands, requests, closedStreams, run: () => browserCommand("record", {
    endpoint: [endpoint], "target-id": ["test"], flow: [flow], out: [output]
  }, ["browser", "record"]) };
}

test("recording tests native method availability without requesting protocol JSON", async (t) => {
  const error = Object.assign(new Error("method unavailable"), { code: "BROWSER_CDP_ERROR", protocolCode: -32601 });
  const f = streamFixture(t, { startError: error, forbidProtocol: true });
  await assert.rejects(f.run, { code: "BROWSER_RECORDING_UNAVAILABLE", exitCode: 3 });
  assert.equal(f.requests.length, 1);
  assert.equal(f.commands.includes("Page.startScreenRecording"), true);
  assert.equal(f.commands.at(-1), "close");
  assert.equal(existsSync(f.output), false);
});

test("a recording start transport failure keeps its original classification", async (t) => {
  const error = Object.assign(new Error("connection closed"), { code: "BROWSER_RUNTIME_FAILED" });
  const f = streamFixture(t, { startError: error, forbidProtocol: true });
  await assert.rejects(f.run, (actual) => actual === error);
  assert.equal(f.commands.at(-1), "close");
  assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
});

for (const [mode, step] of [["reject", "stop_recording"], ["no stream", "missing_stream"]]) {
  test(`action failure remains primary when recording stop has ${mode}`, async (t) => {
    const f = streamFixture(t, { rejectStop: mode === "reject" });
    await assert.rejects(f.run, { code: "BROWSER_ASSERTION_FAILED", message: new RegExp(step) });
    assert.equal(f.commands.at(-1), "close");
    assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
  });
}

test("failed stream reads close the stream before detaching and preserve the original failure", async (t) => {
  const readError = Object.assign(new Error("forced read failure"), { code: "FORCED_READ_FAILURE" });
  const f = streamFixture(t, { stopResult: { stream: "recorded" }, readError, closeError: new Error("forced close failure") });
  await assert.rejects(f.run, (actual) => actual === readError && actual.message.includes("close_stream"));
  assert.deepEqual(f.commands.slice(-3), ["IO.read", "IO.close", "close"]);
  assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
});

test("losing the output directory rejects normally and releases the received browser stream", async (t) => {
  const f = streamFixture(t, { stopResult: { stream: "recorded" }, loseOutputDir: true });
  await assert.rejects(f.run, { code: "ENOENT", syscall: "open", exitCode: 3 });
  assert.deepEqual(f.commands.slice(-3), ["Page.stopScreenRecording", "IO.close", "close"]);
  assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
});

test("failed initial stop closes all known streams once after retry", async (t) => {
  for (const [stopResult, expected] of [[{}, ["start"]], [{ stream: "start" }, ["start"]], [{ stream: "stop" }, ["start", "stop"]]]) {
    await t.test(JSON.stringify(stopResult), async (sub) => {
      const firstStopError = new Error("forced initial stop failure");
      const f = streamFixture(sub, { startResult: { stream: "start" }, stopResult, firstStopError });
      await assert.rejects(f.run, (actual) => actual === firstStopError);
      assert.equal(f.commands.filter((method) => method === "Page.stopScreenRecording").length, 2);
      assert.deepEqual(f.closedStreams, expected);
      assert.equal(f.commands.at(-1), "close");
      assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
    });
  }
});

test("CDP preserves the numeric method error from the actual response envelope", async () => {
  const socket = new EventTarget();
  socket.readyState = WebSocket.OPEN;
  socket.send = (raw) => {
    const { id } = JSON.parse(raw);
    socket.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ id, error: { code: -32601, message: "method not found" } }) }));
  };
  const session = new CdpSession(socket);
  await assert.rejects(session.send("Page.startScreenRecording"), { code: "BROWSER_CDP_ERROR", protocolCode: -32601 });
});
