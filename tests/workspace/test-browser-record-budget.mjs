import assert from "node:assert/strict";
import { test } from "node:test";
import { runRecordingActions } from "../../skills/forgeway/tooling/browser/index.mjs";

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
