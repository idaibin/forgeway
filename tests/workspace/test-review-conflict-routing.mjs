import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStageRegistry, projectNextAction } from "../../skills/forgeway/tooling/workflow-stage.mjs";
import { projectDispatch } from "../../skills/forgeway/tooling/workflow-dispatch.mjs";
import { createDeliveryStore, createPackageManifest } from "../../skills/forgeway/tooling/delivery/index.mjs";

const dir = mkdtempSync(join(tmpdir(),"forgeway-review-projection-"));
const registry = readStageRegistry();
const basis = "sha256:"+"1".repeat(64);
const stageClaim = "stage:review:exit:independent-review-result-recorded";
function run(label, goal = "deliver", deliveryCase = null) {
  const db = createDeliveryStore({filename:join(dir,label+".sqlite"),authorizeObservation:()=>({granted:true,receipt:"fixture:local"}),authorizeReceipt:()=>({granted:true,receipt:"fixture:receipt-authority"})});
  try {
    const p = db.registerPackage(createPackageManifest({repository_id:"fixture:local",files:[],basis:{head_sha:"1".repeat(40)}}));
    const {run_id}=db.createRun({capability_id:"fixture",input_basis_package_id:p.package_id,
      policy:{policy_id:"fixture",version:1,failure_behavior:{missing:"not-verified",negative:"unsatisfied",stale:"stale"},predicates:{review:{applicable:true,mode:"all",missing_state:"not-verified",negative_state:"unsatisfied",stale_state:"stale",requirements:[{id:"review",kind:"review-finding",min_count:1,outcomes:["satisfied"],package_binding:"result",claim_refs:[stageClaim]}]}}}});
    const stage_states = [];
    for(const s of registry.stages){
      if (s.id === "close" || (s.id === "delivery" && !deliveryCase)) break;
      const authorizedTarget = {
        kind: "git-remote", identity: "fixture:origin", ref: "refs/heads/main", commit_sha: "1".repeat(40)
      };
      const stage_execution_id="stage-execution:"+s.id;
      const a=db.createAttempt({run_id,status:"succeeded",result_package_id:p.package_id,action:{stage_id:s.id,stage_execution_id,stage_input_package_id:p.package_id,...(s.id === "delivery" ? {authorized_targets:[authorizedTarget]} : {})}});
      const evidence_refs=[];
      for(const c of s.exit_conditions){
        const claim="stage:"+s.id+":exit:"+c;
        const kind=(s.exit_evidence.overrides?.[c]??s.exit_evidence.default).kinds[0];
        const counts = s.id === "review" && label.startsWith("negative") ? [1]
          : claim === stageClaim && ["mixed-pass-only", "mixed-both"].includes(label) ? [1, 0] : [0];
        for(const count of counts){
          const payload={target_ref:claim,subject_package_id:p.package_id,...({
            "artifact-validation":{artifact_id:p.package_id,validator_id:s.exit_evidence.payload_validator_ids?.[0]??"fixture",valid:true},
            "source-assertion":{assertion_id:claim,resolved:true}, "command-execution":{check_id:claim,command:"fixture",exit_code:0},
            "review-finding":{reviewed_package_id:p.package_id,finding_count:count,blocking_count:count,summary:"fixture"}
          }[kind])};
          const obs=db.recordObservation({run_id,attempt_id:a.attempt_id,result_package_id:p.package_id,kind,claim_refs:[claim],producer:{capability_id:s.exit_evidence.producer_capabilities[0],capability_version:"1",session_id:"fixture:reviewer"},collector:{id:"fixture",version:"1"},permission:{mode:"read-only",granted:true,authorization_ref:"fixture:local"},payload});
          assert.equal(obs.validation.eligible,true);
          if (label === "negative-missing-claim" && claim.endsWith("remaining-risks-and-not-verified-boundaries-recorded")) continue;
          if (label !== "mixed-pass-only" || claim !== stageClaim || count === 0) evidence_refs.push(obs.observation_id);
        }
      }
      if (s.id === "review" && ["failed-review", "old-package", "unrelated-claim", "other-stage", "other-target"].includes(label)) {
        const blockedPackage = label === "old-package"
          ? db.registerPackage(createPackageManifest({ repository_id: "fixture:local", files: [], basis: { head_sha: "2".repeat(40) } }))
          : p;
        const failed = db.createAttempt({
          run_id, status: "failed", result_package_id: blockedPackage.package_id,
          action: { stage_id: label === "other-stage" ? "verification" : s.id, stage_execution_id, stage_input_package_id: blockedPackage.package_id }
        });
        const claim = label === "unrelated-claim" ? "fixture:other-review" : stageClaim;
        const observation = db.recordObservation({
          run_id, attempt_id: failed.attempt_id, result_package_id: blockedPackage.package_id, kind: "review-finding",
          claim_refs: [claim],
          producer: { capability_id: "repository.change.review", capability_version: "1", session_id: "fixture:reviewer" },
          collector: { id: "fixture", version: "1" },
          permission: { mode: "read-only", granted: true, authorization_ref: "fixture:local" },
          payload: {
            target_ref: label === "other-target" ? "fixture:other-target" : claim, subject_package_id: blockedPackage.package_id, reviewed_package_id: blockedPackage.package_id,
            finding_count: 1, blocking_count: 1, summary: "fixture"
          }
        });
        assert.equal(observation.validation.eligible, true);
      }
      let deliveryState = {};
      if (s.id === "delivery") {
        // The producer validates a real, independently authorized receipt. It
        // has no declared SHA; only the workflow attempt knows the expected SHA.
        const {commit_sha, ...receiptTarget} = authorizedTarget;
        const readbackSha = deliveryCase === "wrong-sha" ? "2".repeat(40) : commit_sha;
        const receipt = db.createDeliveryReceipt({
          run_id, attempt_id:a.attempt_id, result_package_id:p.package_id, target:receiptTarget,
          authorization:{granted:true,actor:"fixture:delivery"},
          readback:{status:"confirmed",identity:receiptTarget.identity,ref:receiptTarget.ref,commit_sha:readbackSha}
        });
        assert.equal(receipt.outcome, "satisfied");
        assert.deepEqual(db.listReceipts(run_id), [receipt]);
        deliveryState = {receipt_refs:[receipt.receipt_id],delivery_outcome:"succeeded"};
      }
      stage_states.push({stage_id:s.id,status:"completed",contract_version:s.contract_version,basis_fingerprint:basis,attempt_ref:a.attempt_id,stage_execution_id,run_input_package_id:p.package_id,stage_input_package_id:p.package_id,stage_result_package_id:p.package_id,result_fingerprint:"sha256:"+p.aggregate_sha256,evidence_refs,...deliveryState});
    }
    const state = { schema_version: "forgeway-workflow-state/1", run_id, run_input_package_id: p.package_id, goal, basis: { fingerprint: basis }, stage_states };
    if (label === "previous-review") {
      stage_states.find(record => record.stage_id === "review").contract_version = "1.2.0";
    }
    const view = projectNextAction(registry, state, { deliveryStore: db });
    if (view.status === "blocked") {
      assert.equal(view.selected_stage.stop_state, "review-blocking-finding");
      assert.ok(view.selected_stage.stop_states.includes(view.selected_stage.stop_state));
      const projected = projectDispatch(view, registry, state, db);
      assert.equal(projected.dispatch.status, "not-dispatched");
      assert.equal(projected.authorizes_execution, false);
    }
    if (deliveryCase === "wrong-sha") {
      assert.equal(view.status, "state-invalid");
      assert.match(view.findings.join("\n"), /receipt target was not authorized by the Stage attempt/);
      const projected = projectDispatch(view, registry, state, db);
      assert.equal(projected.dispatch.status, "not-dispatched");
      assert.equal(projected.dispatch.input, null);
      assert.equal(projected.authorizes_execution, false);
    }
    return {label,predicate:db.projectPredicates({run_id}).predicates.review.state,stageView:view.status,stage:view.selected_stage?.stage_id,findings:view.findings,execution:view.authorizes_execution};
  } finally {db.close();}
}
try {
  const review = registry.stages.find(stage => stage.id === "review");
  const procedure = readFileSync(new URL(`../../skills/forgeway/${review.workflow_ref}`, import.meta.url), "utf8")
    .split("## Procedure")[1].split("## Exit contract")[0].replace(/\s+/g, " ");
  assert.match(procedure, /user-facing changes.*low CPU capacity or available memory/);
  assert.match(procedure, /slow or unstable networks.*lost input on timeout or reconnect/);
  assert.match(procedure, /minimum supported device, OS, browser, WebView, or client version.*unsupported APIs or assets/);
  assert.match(procedure, /support matrix and existing budgets.*label simulated conditions.*Not verified.*target or evidence is missing/);
  const stale = run("previous-review");
  assert.equal(stale.stageView, "resume-stale-stage");
  assert.equal(stale.stage, "review");
  assert.equal(stale.execution, false);

  const good = run("positive");
  assert.equal(good.predicate, "satisfied");
  assert.equal(good.stageView, "next-stage");
  assert.equal(good.stage, "delivery");
  assert.equal(good.execution, false);

  const negativeReview = run("negative", "review");
  assert.equal(negativeReview.predicate, "unsatisfied");
  assert.equal(negativeReview.stageView, "goal-complete");
  assert.equal(negativeReview.execution, false);
  const negativeDelivery = run("negative");
  assert.equal(negativeDelivery.predicate, "unsatisfied");
  assert.equal(negativeDelivery.stageView, "blocked");
  assert.equal(negativeDelivery.stage, "delivery");
  assert.equal(negativeDelivery.execution, false);
  assert.equal(run("negative-missing-claim", "review").stageView, "state-invalid");
  for (const label of ["mixed-pass-only", "mixed-both"]) {
    const mixed = run(label);
    assert.equal(mixed.predicate, "unsatisfied");
    assert.equal(mixed.stageView, "blocked", label);
    assert.equal(mixed.stage, "delivery");
    assert.match(mixed.findings[0], /blocking Observation/);
    assert.equal(mixed.execution, false);
    const review = run(label, "review");
    assert.equal(review.stageView, "goal-complete");
    assert.equal(review.execution, false);
  }
  const failed = run("failed-review");
  assert.equal(failed.predicate, "unsatisfied");
  assert.equal(failed.stageView, "blocked");
  assert.equal(failed.execution, false);
  for (const label of ["old-package", "unrelated-claim", "other-stage", "other-target"]) {
    const unrelated = run(label);
    assert.equal(unrelated.predicate, ["other-stage", "other-target"].includes(label) ? "unsatisfied" : "satisfied", label);
    assert.equal(unrelated.stageView, "next-stage", label);
    assert.equal(unrelated.execution, false);
  }
  const correctReceipt = run("matching-delivery-sha", "deliver", "matching-sha");
  assert.equal(correctReceipt.stageView, "next-stage");
  assert.equal(correctReceipt.stage, "close");
  assert.equal(correctReceipt.execution, false);
  run("wrong-delivery-sha", "deliver", "wrong-sha");
  console.log("Review result, Delivery entry and Delivery receipt binding verified");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
