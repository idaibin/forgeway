import assert from "node:assert/strict";
import test from "node:test";
import { createDeliveryStore } from "../../skills/forgeway/tooling/delivery/store.mjs";
import { projectNextAction, readStageRegistry } from "../../skills/forgeway/tooling/workflow-stage.mjs";

const registry = readStageRegistry();
const gitTarget = { kind: "git-remote", identity: "fixture:origin", ref: "refs/heads/main", commit_sha: "1".repeat(40) };
const deployTarget = environment => ({ kind: "deployment-target", identity: "fixture:service", environment });
const receiptKinds = new Set(["delivery-receipt", "deployment-receipt"]);

function workflow(t, { targets = [gitTarget], receiptTargets = targets, status = "confirmed", hostGranted = true } = {}) {
  const store = createDeliveryStore({
    authorizeObservation: () => ({ granted: true, receipt: "fixture:exit" }),
    authorizeReceipt: () => ({ granted: hostGranted, receipt: "fixture:readback" })
  });
  t.after(() => store.close());
  const pkg = store.createPackage({ repository_id: "fixture:boundary", files: [], basis: { head_sha: gitTarget.commit_sha } });
  const kind = targets[0].kind === "git-remote" ? "delivery" : "deployment";
  const { run_id } = store.createRun({
    capability_id: "fixture:workflow", input_basis_package_id: pkg.package_id,
    policy: {
      policy_id: "fixture:receipt", version: 1,
      failure_behavior: { missing: "not-verified", negative: "unsatisfied", stale: "stale" },
      predicates: { delivered: {
        applicable: true, mode: "all", missing_state: "not-verified", negative_state: "unsatisfied", stale_state: "stale",
        requirements: [{ kind: `${kind}-receipt`, package_binding: "result", outcomes: ["satisfied"], min_count: 1 }]
      } }
    }
  });
  const fingerprint = `sha256:${pkg.aggregate_sha256}`;
  const state = {
    schema_version: "forgeway-workflow-state/1", run_id, run_input_package_id: pkg.package_id,
    goal: "deliver", basis: { fingerprint }, stage_states: []
  };
  for (const stage of registry.stages) {
    if (stage.id === "close") break;
    const stage_execution_id = `fixture:execution:${stage.id}`;
    const attempt = store.createAttempt({
      run_id, status: "succeeded", result_package_id: pkg.package_id,
      action: { stage_id: stage.id, stage_execution_id, stage_input_package_id: pkg.package_id,
        ...(stage.id === "delivery" ? { authorized_targets: targets } : {}) }
    });
    const evidence_refs = stage.exit_conditions.map(condition => {
      const claim = `stage:${stage.id}:exit:${condition}`;
      const observationKind = (stage.exit_evidence.overrides?.[condition] ?? stage.exit_evidence.default).kinds[0];
      const typedPayload = {
        "artifact-validation": { artifact_id: pkg.package_id, validator_id: stage.exit_evidence.payload_validator_ids[0], valid: true },
        "source-assertion": { assertion_id: claim, resolved: true },
        "command-execution": { check_id: claim, command: "fixture", exit_code: 0 },
        "review-finding": { reviewed_package_id: pkg.package_id, finding_count: 0, blocking_count: 0, summary: "fixture" }
      }[observationKind];
      assert.ok(typedPayload, `fixture supports ${observationKind}`);
      return store.recordObservation({
        run_id, attempt_id: attempt.attempt_id, result_package_id: pkg.package_id,
        kind: observationKind, claim_refs: [claim],
        producer: { capability_id: stage.exit_evidence.producer_capabilities[0], capability_version: "1", session_id: "fixture:host" },
        collector: { id: "fixture", version: "1" },
        permission: { mode: "read-only", granted: true, authorization_ref: "fixture:exit" },
        payload: { ...typedPayload, target_ref: claim, subject_package_id: pkg.package_id }
      }).observation_id;
    });
    const record = {
      stage_id: stage.id, status: "completed", contract_version: stage.contract_version,
      basis_fingerprint: fingerprint, attempt_ref: attempt.attempt_id, stage_execution_id,
      run_input_package_id: pkg.package_id, stage_input_package_id: pkg.package_id,
      stage_result_package_id: pkg.package_id, result_fingerprint: fingerprint, evidence_refs
    };
    if (stage.id === "delivery") {
      record.receipt_refs = receiptTargets.map(target => store.createReceipt({
        receipt_type: kind, run_id, attempt_id: attempt.attempt_id, result_package_id: pkg.package_id,
        target, authorization: { granted: true, actor: "fixture:host" },
        permission: { mode: kind === "delivery" ? "git-write" : "deploy", granted: true, authorization_ref: "caller:claim" },
        readback: status === "confirmed" ? {
          status, identity: target.identity,
          ...(kind === "delivery" ? { commit_sha: target.commit_sha, ref: target.ref }
            : { environment: target.environment, deployment_id: "fixture:deployment" })
        } : { status }
      }).receipt_id);
      record.delivery_outcome = status === "negative" ? "failed" : "succeeded";
    }
    state.stage_states.push(record);
  }
  const project = (db = store) => projectNextAction(registry, state, { deliveryStore: db });
  const gate = (db = store) => db.projectPredicates({ run_id }).predicates.delivered.state;
  return { store, state, project, gate };
}

function replay(t, events, authorizeImportedObservation) {
  const store = createDeliveryStore({ authorizeImportedObservation });
  t.after(() => store.close());
  store.importEvents(events);
  return store;
}

function assertClosureBlocked(fixture, finding) {
  const view = fixture.project();
  assert.equal(view.status, "state-invalid");
  assert.equal(view.selected_stage, undefined);
  assert.equal(view.authorizes_execution, false);
  assert.match(view.findings.join("\n"), finding);
}

for (const target of [gitTarget, deployTarget("production")]) {
  test(`${target.kind} closure requires a trusted receipt Observation, not raw history`, t => {
    const f = workflow(t, { targets: [target] });
    assert.equal(f.project().status, "next-stage");
    assert.equal(f.project().selected_stage.stage_id, "close");
    assert.equal(f.gate(), "satisfied");
    const events = f.store.exportEvents();
    const rawOnly = events.filter(event => !receiptKinds.has(event.payload.kind));
    const raw = replay(t, rawOnly, observation => !receiptKinds.has(observation.kind));
    assert.deepEqual(raw.listReceipts(f.state.run_id), f.store.listReceipts(f.state.run_id), "raw history remains importable");
    assert.equal(f.gate(raw), "not-verified");
    const view = f.project(raw);
    assert.equal(view.status, "state-invalid");
    assert.match(view.findings.join("\n"), /receipt has no eligible bound Observation/);
    assert.equal(view.authorizes_execution, false);

    const untrusted = createDeliveryStore({ authorizeImportedObservation: observation => !receiptKinds.has(observation.kind) });
    t.after(() => untrusted.close());
    assert.throws(() => untrusted.importEvents(events), { code: "EVENT_IMPORT_OBSERVATION_UNTRUSTED" });
    assert.equal(untrusted.events().length, 0);
    const trusted = replay(t, events, () => true);
    assert.equal(f.gate(trusted), "satisfied");
    assert.equal(f.project(trusted).selected_stage.stage_id, "close");
  });

  test(`${target.kind} host-denied negative receipts remain history without closing the Stage`, t => {
    const f = workflow(t, { targets: [target], status: "negative", hostGranted: false });
    assert.equal(f.store.listReceipts(f.state.run_id).length, 1);
    assert.equal(f.gate(), "not-verified");
    assert.equal(f.project().status, "state-invalid");
    const trusted = workflow(t, { targets: [target], status: "negative" });
    assert.equal(trusted.gate(), "unsatisfied");
    assert.equal(trusted.project().selected_stage.stage_id, "close");
  });
}

for (const status of ["confirmed", "negative"]) {
  test(`deployment ${status} receipts cover each exact authorized environment`, t => {
    const production = deployTarget("production"), staging = deployTarget("staging");
    const wrong = workflow(t, { targets: [production], receiptTargets: [staging], status });
    assertClosureBlocked(wrong, /receipt target was not authorized/);
    const missing = workflow(t, { targets: [staging, production], receiptTargets: [staging], status });
    assertClosureBlocked(missing, /authorized target has no bound receipt/);
    const complete = workflow(t, { targets: [staging, production], status });
    assert.equal(complete.project().selected_stage.stage_id, "close");
  });
}

test("a negative deployment receipt without an environment cannot cover production", t => {
  const f = workflow(t, { targets: [deployTarget("production")], receiptTargets: [{ kind: "deployment-target", identity: "fixture:service" }], status: "negative" });
  assertClosureBlocked(f, /receipt target was not authorized/);
});

test("Git closure requires a receipt for each authorized ref and the exact remote identity", t => {
  const release = { ...gitTarget, ref: "refs/heads/release" };
  const options = { targets: [gitTarget, release] };
  const missing = workflow(t, { ...options, receiptTargets: [gitTarget] });
  assertClosureBlocked(missing, /authorized target has no bound receipt/);
  const wrongRemote = { ...release, identity: "fixture:other-remote" };
  const wrong = workflow(t, { ...options, receiptTargets: [gitTarget, wrongRemote] });
  assertClosureBlocked(wrong, /receipt target was not authorized/);
  assert.equal(workflow(t, options).project().selected_stage.stage_id, "close");
});

test("overlapping authorized targets require distinct receipts", t => {
  const { ref, ...targetWithoutRef } = gitTarget;
  const targets = [targetWithoutRef, gitTarget];
  const missing = workflow(t, { targets, receiptTargets: [gitTarget] });
  const delivery = missing.state.stage_states.find(({ stage_id }) => stage_id === "delivery");
  delivery.receipt_refs.push(delivery.receipt_refs[0]);
  assertClosureBlocked(missing, /authorized target has no bound receipt/);

  const release = { ...gitTarget, ref: "refs/heads/release" };
  for (const receiptTargets of [[gitTarget, release], [release, gitTarget]]) {
    const complete = workflow(t, { targets, receiptTargets });
    assert.equal(complete.project().selected_stage.stage_id, "close");
  }
});
