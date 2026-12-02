import assert from "node:assert/strict";
import { completeMaintenanceRetrospective, planMaintenanceRetrospective } from "../../skills/forgeway/tooling/maintenance/retrospective.mjs";

const request = {
  task_ref: "task:fixture", ledger_ref: "ledger:fixture", batch_ref: "batch:fixture",
  source_refs: ["source:fixture"],
  window: { start: "2026-11-29T00:00:00Z", end: "2026-12-01T00:00:00Z" },
};
const qualifyBatch = async ids => ({
  ...ids, qualification_ref: "auth:fixture", acceptance_ref: "acceptance:fixture",
  basis_sha256: "1".repeat(64), scope_sha256: "2".repeat(64),
  state: "completed", external_effects: "reconciled",
});
const record = (id, after, cursor) => ({
  record_ref: `record:${id}`, after, cursor, sha256: "3".repeat(64), bytes: 1,
});
const page = (records, prior = null) => async source_ref => ({
  source_ref, lineage: "lineage:fixture", revision: "rev:fixture", owner_ref: "owner:fixture",
  subject_kind: "project", after: prior?.anchor.cursor ?? null, base_anchor: prior?.anchor ?? null,
  through: "cursor:end", completeness: "partial", cursor_semantics: "stable-native-prefix",
  resume_token: "token:fixture", records,
});
const first = record(1, null, "cursor:z");
const second = record(2, "cursor:z", "cursor:a");
const accepted = await planMaintenanceRetrospective(request, { qualifyBatch, resolveSourceWindow: page([first, second]) });
assert.equal(accepted.sources[0].status, "partial");
assert.equal(accepted.proposed_checkpoint.sources[0].anchor.cursor, "cursor:a");
const persistedResultRef = "result:fixture";
const checkpoint = await completeMaintenanceRetrospective(accepted, {
  persistedResultRef,
  verifyResult: async () => ({ result_ref: persistedResultRef, review_key: accepted.review_key,
    read_set_sha256: accepted.read_set_sha256, result_sha256: "4".repeat(64) }),
});

for (const records of [
  [first, record(2, "cursor:z", "cursor:z")],
  [first, second, record(3, "cursor:a", "cursor:z")],
]) {
  const invalid = await planMaintenanceRetrospective(request, { qualifyBatch, resolveSourceWindow: page(records) });
  assert.equal(invalid.sources[0].status, "invalid");
  assert.deepEqual(invalid.proposed_checkpoint.sources, []);
}
const retained = await planMaintenanceRetrospective({ ...request, previous_result_ref: persistedResultRef }, {
  qualifyBatch, verifyCheckpoint: async () => checkpoint,
  resolveSourceWindow: page([record(3, "cursor:a", "cursor:next"),
    record(4, "cursor:next", "cursor:a")], checkpoint.sources[0]),
});
assert.equal(retained.sources[0].status, "invalid");
assert.deepEqual(retained.proposed_checkpoint.sources, checkpoint.sources);
console.log("verified opaque cursor order, repeated cursor rejection and retained checkpoint");

const shortDeadline = { ...request, timeout_ms: 30 };
let sourceSignal, releaseSource;
const delayedSource = new Promise(resolve => { releaseSource = resolve; });
const expired = await planMaintenanceRetrospective(shortDeadline, {
  qualifyBatch,
  resolveSourceWindow: async (id, { signal }) => {
    sourceSignal = signal;
    await delayedSource;
    return page([first])(id);
  },
});
assert.equal(sourceSignal?.aborted, true);
assert.equal(expired.status, "not-verified");
assert.equal(expired.proposed_checkpoint, null);
const expiredOutput = JSON.stringify(expired);
releaseSource();
await new Promise(resolve => setImmediate(resolve));
assert.equal(JSON.stringify(expired), expiredOutput);
await assert.rejects(completeMaintenanceRetrospective(expired, {
  persistedResultRef, verifyResult: () => assert.fail("expired plan cannot read back a result"),
}), { code: "MAINTENANCE_RETROSPECTIVE_RESULT_REQUIRED" });

const ready = await planMaintenanceRetrospective(shortDeadline, { qualifyBatch, resolveSourceWindow: page([first]) });
const readback = { result_ref: persistedResultRef, review_key: ready.review_key,
  read_set_sha256: ready.read_set_sha256, result_sha256: "4".repeat(64) };
let resultSignal, abortReplies = 0;
await assert.rejects(completeMaintenanceRetrospective(ready, {
  persistedResultRef,
  verifyResult: (_ref, { signal }) => {
    resultSignal = signal;
    return new Promise(resolve => signal.addEventListener("abort", () => {
      abortReplies += 1;
      resolve(readback);
    }, { once: true }));
  },
}), /result readback timeout/);
assert.equal(resultSignal?.aborted, true);
assert.equal(abortReplies, 1);
const retried = await completeMaintenanceRetrospective(ready, { persistedResultRef, verifyResult: () => readback });
assert.equal(retried.result_sha256, readback.result_sha256);
assert.equal(retried.sources[0].anchor.cursor, first.cursor);
console.log("verified source deadline, abort-time result rejection and successful readback retry");

// Remaining limits are shared across the entire read set, not per source.
const sources = ["source:a", "source:b", "source:c"];
const limitFresh = { ...request, source_refs: [...sources].reverse(), max_records: 3, max_bytes: 3 };
const sourceWindows = { "source:a": [first], "source:b": [{ ...first, bytes: 2 }], "source:c": [first] };
const attempted = [];
const bounded = await planMaintenanceRetrospective(limitFresh, {
  qualifyBatch,
  resolveSourceWindow: async (ref, options) => {
    attempted.push([ref, options.max_records, options.max_bytes]);
    return page(sourceWindows[ref])(ref);
  },
});
assert.deepEqual(attempted, [["source:a", 3, 3], ["source:b", 2, 2]]);
assert.deepEqual(bounded.sources.map(s => [s.source_ref, s.status]),
  [["source:a", "partial"], ["source:b", "partial"], ["source:c", "deferred-budget"]]);
assert.deepEqual(bounded.proposed_checkpoint.sources.map(s => s.source_ref), ["source:a", "source:b"]);

const baseline = await planMaintenanceRetrospective({ ...request, source_refs: sources }, {
  qualifyBatch, resolveSourceWindow: id => page([first])(id),
});
const baselineCheckpoint = await completeMaintenanceRetrospective(baseline, { persistedResultRef,
  verifyResult: () => ({ ...readback, review_key: baseline.review_key, read_set_sha256: baseline.read_set_sha256 }),
});
const seenResume = [];
const resumed = await planMaintenanceRetrospective({ ...limitFresh, max_records: 1, previous_result_ref: persistedResultRef }, {
  qualifyBatch, verifyCheckpoint: () => baselineCheckpoint,
  resolveSourceWindow: async (id, options) => {
    seenResume.push([id, options.max_records, options.max_bytes]);
    return page([record(2, "cursor:z", "cursor:next")], options.previous)(id);
  },
});
assert.deepEqual(seenResume, [["source:a", 1, 3]]);
assert.deepEqual(resumed.sources.map(s => s.status), ["partial", "deferred-budget", "deferred-budget"]);
assert.equal(resumed.proposed_checkpoint.sources[0].anchor.cursor, "cursor:next");
assert.deepEqual(resumed.proposed_checkpoint.sources.slice(1), baselineCheckpoint.sources.slice(1));
console.log("verified shared retrospective limits and untouched anchors when later sources are deferred");
