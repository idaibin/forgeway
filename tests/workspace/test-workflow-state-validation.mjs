import assert from "node:assert/strict";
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
