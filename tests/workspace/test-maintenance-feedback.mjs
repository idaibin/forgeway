import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createDeliveryStore, createPackageManifest } from "../../skills/forgeway/tooling/delivery/index.mjs";
import { hash } from "../../skills/forgeway/tooling/maintenance/common.mjs";
import {
  createMaintenanceFeedbackReader, reviewMaintenanceFeedback
} from "../../skills/forgeway/tooling/maintenance/feedback.mjs";

const window = { start: "2026-01-01T00:00:00Z", end: "2026-01-02T00:00:00Z" };
const source = { id: "fixture:source", revision: "1".repeat(40), sha256: "2".repeat(64) };
const qualifyRun = (run) => ({ state: "completed", run_sha256: hash(run), qualification_ref: "fixture:closed" });
const qualifyObservation = (obs) => ({
  observation_sha256: hash(obs), qualification_ref: "fixture:observed", source,
  task_ref: "fixture:task", acceptance_ref: "fixture:checks", scenario_ref: "fixture:case",
  host_ref: "fixture:host", model_ref: "fixture:model", lane: "standalone:review",
  category: "quality", untrusted_extra: "fixture-private-content",
  measurements: { input_tokens: { measurement_ref: "fixture:tokens", value: 42 } }
});

function makeFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "forgeway-feedback-"));
  const filename = join(dir, "graph.sqlite");
  const writable = createDeliveryStore({
    filename, now: () => Date.parse("2026-01-01T12:00:00Z"),
    authorizeObservation: () => ({ granted: true, receipt: "fixture:local" })
  });
  let request;
  try {
    const pkg = writable.registerPackage(createPackageManifest({
      repository_id: "fixture:local", files: [], basis: { head_sha: source.revision }
    }));
    const { run_id } = writable.createRun({
      capability_id: "fixture", input_basis_package_id: pkg.package_id,
      policy: { policy_id: "fixture", version: 1, failure_behavior: {
        missing: "not-verified", negative: "unsatisfied", stale: "stale"
      }, predicates: {} }
    });
    const a = writable.createAttempt({ run_id, status: "succeeded", result_package_id: pkg.package_id });
    const result = writable.recordObservation({
      run_id, attempt_id: a.attempt_id, result_package_id: pkg.package_id,
      kind: "review-finding", claim_refs: ["fixture:claim"],
      producer: { capability_id: "repository.change.review", capability_version: "1", session_id: "fixture:session" },
      collector: { id: "fixture", version: "1" },
      permission: { mode: "read-only", granted: true, authorization_ref: "fixture:local" },
      payload: {
        target_ref: "fixture:claim", subject_package_id: pkg.package_id, reviewed_package_id: pkg.package_id,
        finding_count: 0, blocking_count: 0, summary: "fixture-private-content"
      }
    });
    assert.equal(result.validation.eligible, true);
    request = { run_ids: [run_id], observation_ids: [result.observation_id], window };
  } finally { writable.close(); }
  const before = readFileSync(filename);
  const store = createDeliveryStore({ filename, readOnly: true, copySnapshot: true });
  t.after(() => {
    try {
      store.close();
      assert.deepEqual(readFileSync(filename), before, "original SQLite bytes");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  const reader = (overrides) => createMaintenanceFeedbackReader({ store, qualifyRun, qualifyObservation, ...overrides });
  return { reader, request };
}

test("qualified feedback reports only exact references and measures on a copied SQLite graph", async (t) => {
  const { request, reader } = makeFixture(t);
  const id = request.observation_ids[0];
  const result = await reviewMaintenanceFeedback({ ...request, observation_ids: [id, id] }, { reader: reader() });
  assert.equal(result.duplicate_observation_count, 1);
  assert.equal(result.authorizes_execution, false);
  assert.equal(result.denominator, null);
  assert.equal(result.rates, null);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].quality, "satisfied");
  assert.deepEqual(result.groups[0].binding.source, source);
  assert.deepEqual(result.groups[0].observation_refs, [id]);
  assert.equal(result.groups[0].measurements.input_tokens, 42);
  assert.equal(result.groups[0].measurements.cost_usd, null);
  assert.equal(result.qualifications.find(({ record_ref }) => record_ref === id)?.qualification_ref, "fixture:observed");
  assert.ok(!JSON.stringify(result).includes("fixture-private-content"));
});

test("self-declared readers and writable stores cannot qualify feedback", async (t) => {
  const { request } = makeFixture(t);
  const writable = createDeliveryStore();
  try {
    assert.throws(() => createMaintenanceFeedbackReader({ store: writable, qualifyRun, qualifyObservation }),
      { code: "MAINTENANCE_FEEDBACK_HOST_READER_REQUIRED" });
  } finally { writable.close(); }
  await assert.rejects(reviewMaintenanceFeedback(request, { reader: { kind: "host-qualified-read-only-feedback" } }),
    { code: "MAINTENANCE_FEEDBACK_HOST_READER_REQUIRED" });
});

test("a host qualification for the wrong Run hash cannot admit attempts or Observations", async (t) => {
  const { request, reader } = makeFixture(t);
  let observationCalls = 0;
  const result = await reviewMaintenanceFeedback(request, {
    reader: reader({
      qualifyRun: (run) => ({ ...qualifyRun(run), run_sha256: "0".repeat(64) }),
      qualifyObservation: (obs) => { observationCalls += 1; return qualifyObservation(obs); }
    })
  });
  assert.equal(result.status, "not-verified");
  assert.equal(observationCalls, 0);
  assert.deepEqual(result.qualifications, []);
  assert.deepEqual(result.attempts, []);
  assert.deepEqual(result.groups, []);
  assert.ok(result.rejected.some(({ ref, reason }) => ref === request.run_ids[0] && reason === "completed-task-qualification-missing"));
});

test("a host qualification for the wrong Observation hash cannot enter aggregates", async (t) => {
  const { request, reader } = makeFixture(t);
  const result = await reviewMaintenanceFeedback(request, {
    reader: reader({ qualifyObservation: (obs) => ({ ...qualifyObservation(obs), observation_sha256: "0".repeat(64) }) })
  });
  assert.equal(result.status, "not-verified");
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.rejected, [{ ref: request.observation_ids[0], reason: "host-qualification-missing" }]);
});

test("timed out qualification cannot qualify Observations", async (t) => {
  const { request, reader } = makeFixture(t);
  let wasAborted = false;
  let observationCalls = 0;
  const result = await reviewMaintenanceFeedback({ ...request, timeout_ms: 20 }, {
    reader: reader({
      qualifyRun: (run, { signal }) => new Promise((resolve) => {
        signal.addEventListener("abort", () => { wasAborted = true; resolve(qualifyRun(run)); }, { once: true });
      }),
      qualifyObservation: (obs) => { observationCalls += 1; return qualifyObservation(obs); }
    })
  });
  assert.equal(wasAborted, true);
  assert.equal(observationCalls, 0);
  assert.equal(result.status, "not-verified");
  assert.deepEqual(result.gaps, ["reader-timeout"]);
  assert.deepEqual(result.qualifications, []);
  assert.deepEqual(result.attempts, []);
  assert.deepEqual(result.groups, []);
});
