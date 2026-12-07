import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { CdpSession, executeStep } from "../../skills/forgeway/tooling/browser/cdp.mjs";
import { browserCommand, inspectVideo, runRecordingActions } from "../../skills/forgeway/tooling/browser/index.mjs";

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


function recordingFixture(t, { startError, startResult, stopResult, rejectStop, firstStopError, readError, closeError, loseOutputDir, forbidProtocol = false } = {}) {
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
  const f = recordingFixture(t, { startError: error, forbidProtocol: true });
  await assert.rejects(f.run, { code: "BROWSER_RECORDING_UNAVAILABLE", exitCode: 3 });
  assert.equal(f.requests.length, 1);
  assert.equal(f.commands.includes("Page.startScreenRecording"), true);
  assert.equal(f.commands.at(-1), "close");
  assert.equal(existsSync(f.output), false);
});

test("a recording start transport failure keeps its original classification", async (t) => {
  const error = Object.assign(new Error("connection closed"), { code: "BROWSER_RUNTIME_FAILED" });
  const f = recordingFixture(t, { startError: error, forbidProtocol: true });
  await assert.rejects(f.run, (actual) => actual === error);
  assert.equal(f.commands.at(-1), "close");
  assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
});

for (const [mode, step] of [["reject", "stop_recording"], ["no stream", "missing_stream"]]) {
  test(`action failure remains primary when recording stop has ${mode}`, async (t) => {
    const f = recordingFixture(t, { rejectStop: mode === "reject" });
    await assert.rejects(f.run, { code: "BROWSER_ASSERTION_FAILED", message: new RegExp(step) });
    assert.equal(f.commands.at(-1), "close");
    assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
  });
}

test("failed stream reads close the stream before detaching and preserve the original failure", async (t) => {
  const readError = Object.assign(new Error("forced read failure"), { code: "FORCED_READ_FAILURE" });
  const f = recordingFixture(t, { stopResult: { stream: "recorded" }, readError, closeError: new Error("forced close failure") });
  await assert.rejects(f.run, (actual) => actual === readError && actual.message.includes("close_stream"));
  assert.deepEqual(f.commands.slice(-3), ["IO.read", "IO.close", "close"]);
  assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
});

test("losing the output directory rejects normally and releases the received browser stream", async (t) => {
  const f = recordingFixture(t, { stopResult: { stream: "recorded" }, loseOutputDir: true });
  await assert.rejects(f.run, { code: "ENOENT", syscall: "open", exitCode: 3 });
  assert.deepEqual(f.commands.slice(-3), ["Page.stopScreenRecording", "IO.close", "close"]);
  assert.deepEqual(readdirSync(f.dir), ["flow.json"]);
});

test("failed initial stop closes all known streams once after retry", async (t) => {
  for (const [stopResult, expected] of [[{}, ["start"]], [{ stream: "start" }, ["start"]], [{ stream: "stop" }, ["start", "stop"]]]) {
    await t.test(JSON.stringify(stopResult), async (sub) => {
      const firstStopError = new Error("forced initial stop failure");
      const f = recordingFixture(sub, { startResult: { stream: "start" }, stopResult, firstStopError });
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
