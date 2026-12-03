import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectVideo, runRecordingActions } from "../../skills/forgeway/tooling/browser/index.mjs";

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
