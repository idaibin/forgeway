import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { inspectVideo, launchHeadless, record, runRecordingActions } from "../../skills/forgeway/tooling/browser/index.mjs";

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

function recordingFixture(t, mode = "normal", { unavailable = false, sessionCloseError = false } = {}) {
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
      if (method === "Page.stopScreenRecording") return { stream: "synthetic-stream" };
      if (method === "IO.read") return { data: "synthetic-video", eof: true };
      if (method === "IO.close" && mode === "already-closed") finish();
      return {};
    },
    close: () => { sessionClosed = true; if (sessionCloseError) throw Error("synthetic session close error"); }
  };
  const options = {
    recordingSupported: async () => !unavailable,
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
  test(`recording ${mode} cleanup fails explicitly and retains the owned profile`, { timeout: 3000 }, async t => {
    const f = recordingFixture(t, mode);
    await assert.rejects(record(f.flags, f.options), error => {
      assert.equal(error.code, "BROWSER_CLEANUP_FAILED");
      assert.equal(error.exitCode, 3);
      assert.equal(error.cleanupDiagnostics.cleanup_confirmed, false);
      assert.equal(error.cleanupDiagnostics.profile_removed, false);
      if (["error", "throw", "remove-error"].includes(mode)) assert.ok(error.cleanupDiagnostics.errors.length > 0);
      return true;
    });
    assert.equal(existsSync(f.profile), true);
    assert.equal(f.removed, false);
    assert.equal(f.sessionClosed, true);
    assert.deepEqual(f.signals, ["exit-only", "remove-error"].includes(mode) ? ["SIGTERM"] : ["SIGTERM", "SIGKILL"]);
  });
}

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
