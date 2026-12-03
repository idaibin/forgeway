import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { createDeliveryStore, createPackageManifest } from "../../skills/forgeway/tooling/delivery/index.mjs";
import { projectNextAction, readStageRegistry } from "../../skills/forgeway/tooling/workflow-stage.mjs";

const registry = readStageRegistry();
const state = {
  schema_version: "forgeway-workflow-state/1",
  run_id: "fixture:run",
  run_input_package_id: "fixture:package",
  goal: "deliver",
  basis: { fingerprint: "sha256:" + "0".repeat(64) },
  stage_states: []
};
const admission = {
  contract_version: "1.0.0",
  kind: "simple-bug",
  verification_status: "host-verified",
  host_verification_ref: "fixture:observation",
  task_ref: "fixture:task",
  failing_check_ref: "fixture:check",
  expected_behavior_ref: "fixture:expected",
  basis_package_id: state.run_input_package_id,
  entry_stage: "implementation",
  unchanged_authorities: ["product", "interface", "data", "ui", "architecture"]
};
assert.equal(projectNextAction(registry, state).status, "next-stage");

const store = {
  getObservation: () => undefined,
  getRun: () => assert.fail("malformed stage lists must not enter graph closure")
};
for (const [patch, expectedFinding] of [
  [{ stage_states: {} }, /stage_states must be an array/],
  [{ stage_states: "not a list" }, /stage_states must be an array/],
  [{ stage_states: [{ stage_id: "implementation", status: "completed", evidence_refs: {} }] }, /completed record requires evidence_refs/],
  [{ stage_states: [null], brownfield_admission: admission }, /each stage state must be an object/],
  [{ stage_states: [null], brownfield_admission: { ...admission, entry_stage: "verification" } }, /each stage state must be an object/]
]) {
  for (const deliveryStore of [undefined, store]) {
    const result = projectNextAction(registry, { ...state, ...patch }, { deliveryStore });
    assert.equal(result.status, "state-invalid");
    assert.equal(result.authorizes_execution, false);
    assert.match(result.findings.join("\n"), expectedFinding);
  }
}

const db = createDeliveryStore({ filename: ":memory:" });
try {
  const pkg = db.registerPackage(createPackageManifest({
    repository_id: "fixture:local",
    files: [],
    basis: { head_sha: "1".repeat(40) }
  }));
  const { run_id } = db.createRun({
    capability_id: "fixture",
    input_basis_package_id: pkg.package_id,
    policy: {
      policy_id: "fixture", version: 1,
      failure_behavior: { missing: "not-verified", negative: "unsatisfied", stale: "stale" },
      predicates: {}
    }
  });
  const project = (authorized_targets, receipt_refs) => {
    const stage = registry.stages.find(({ id }) => id === "delivery");
    const stage_execution_id = "fixture:delivery:" + JSON.stringify(authorized_targets);
    const attempt = db.createAttempt({
      run_id, status: "succeeded", result_package_id: pkg.package_id,
      action: { stage_id: "delivery", stage_execution_id, stage_input_package_id: pkg.package_id, authorized_targets }
    });
    return projectNextAction(registry, {
      ...state, run_id, run_input_package_id: pkg.package_id,
      stage_states: [{
        stage_id: "delivery", status: "completed", contract_version: stage.contract_version,
        basis_fingerprint: state.basis.fingerprint, attempt_ref: attempt.attempt_id,
        stage_execution_id, run_input_package_id: pkg.package_id, stage_input_package_id: pkg.package_id,
        stage_result_package_id: pkg.package_id, result_fingerprint: "sha256:" + pkg.aggregate_sha256,
        evidence_refs: ["fixture:observation"], receipt_refs, delivery_outcome: "succeeded"
      }]
    }, { deliveryStore: db });
  };
  const target = { kind: "git-remote", identity: "fixture:origin" };
  for (const [targets, refs, expected] of [
    [[target], {}, /completed delivery requires receipt_refs/],
    [[target], "fixture:receipt", /completed delivery requires receipt_refs/],
    [[target], [null], /completed delivery requires receipt_refs/],
    [[target], [], /completed delivery requires receipt_refs/],
    [{}, ["fixture:receipt"], /delivery attempt requires explicit authorized_targets/],
    [[target], ["fixture:receipt"], /receipt does not exist: fixture:receipt/]
  ]) {
    const result = project(targets, refs);
    assert.equal(result.status, "state-invalid");
    assert.equal(result.authorizes_execution, false);
    assert.match(result.findings.join("\n"), expected);
  }
} finally {
  db.close();
}


// A stale workflow snapshot must not turn a cancelled attempt into new work after
// reopening the persistent Delivery Graph. An active attempt remains identifiable.
const snapshotDir = mkdtempSync(join(tmpdir(), "forgeway-dispatch-resume-"));
try {
  const filename = join(snapshotDir, "delivery.sqlite");
  const workflowPath = join(snapshotDir, "workflow-state.json");
  const stage = registry.stages[0];
  const persistent = createDeliveryStore({ filename });
  let fixture;
  let attempts;
  try {
    const pkg = persistent.registerPackage(createPackageManifest({
      repository_id: "fixture:dispatch-resume",
      files: [],
      basis: { head_sha: "a".repeat(40) }
    }));
    const { run_id } = persistent.createRun({
      capability_id: "fixture",
      input_basis_package_id: pkg.package_id,
      policy: {
        policy_id: "fixture", version: 1,
        failure_behavior: { missing: "not-verified", negative: "unsatisfied", stale: "stale" },
        predicates: {}
      }
    });
    fixture = { ...state, run_id, run_input_package_id: pkg.package_id };
    attempts = Object.fromEntries(["started", "cancelled"].map((status) => [
      status,
      persistent.createAttempt({
        run_id, status,
        action: {
          stage_id: stage.id,
          stage_execution_id: `fixture:dispatch:${status}`,
          stage_input_package_id: pkg.package_id
        }
      })
    ]));
  } finally {
    persistent.close();
  }
  const journalSetup = new DatabaseSync(filename);
  try {
    assert.equal(journalSetup.prepare("PRAGMA journal_mode = DELETE").get().journal_mode, "delete");
  } finally {
    journalSetup.close();
  }
  const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/workflow-stage.mjs", import.meta.url));
  const originalDb = readFileSync(filename);
  for (const [status, outcome, dispatch] of [
    ["started", "resume-running-stage", "resume-existing-attempt"],
    ["cancelled", "state-invalid", "not-dispatched"]
  ]) {
    const input = JSON.stringify({ ...fixture, stage_states: [{
      stage_id: stage.id, applicability: "applicable", status: "running",
      attempt_ref: attempts[status].attempt_id
    }] });
    writeFileSync(workflowPath, input);
    const beforeFiles = readdirSync(snapshotDir).sort();
    for (let run = 0; run < 2; run += 1) {
      const output = spawnSync(process.execPath, [
        cli, "next", "--view", "dispatch", "--copy-snapshot",
        "--state", workflowPath, "--delivery-db", filename, "--compact"
      ], { encoding: "utf8", timeout: 10000 });
      assert.ifError(output.error);
      assert.equal(output.status, 3, output.stderr);
      const result = JSON.parse(output.stdout);
      assert.equal(result.status, outcome);
      assert.equal(result.dispatch.status, dispatch);
      assert.equal(result.authorizes_execution, false);
      assert.equal(result.dispatch.authorizes_execution, false);
      if (status === "started") assert.equal(result.dispatch.attempt_ref, attempts.started.attempt_id);
      else assert.match(result.findings.join("\n"), /running attempt is terminal/);
      assert.deepEqual(readFileSync(filename), originalDb);
      assert.equal(readFileSync(workflowPath, "utf8"), input);
      assert.deepEqual(readdirSync(snapshotDir).sort(), beforeFiles);
    }
  }
} finally {
  rmSync(snapshotDir, { recursive: true, force: true });
}
