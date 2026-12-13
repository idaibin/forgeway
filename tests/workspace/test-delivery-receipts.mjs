import {
  createDesignCompletenessAuthorizer, designCompletenessGatePredicate,
  DESIGN_COMPLETENESS_CAPABILITY, DESIGN_COMPLETENESS_CLAIM_REF,
  DESIGN_COMPLETENESS_CONSUMER_VERSION, DESIGN_COMPLETENESS_POLICY_VERSION,
  DESIGN_MD_CLI_VERSION, DESIGN_MD_SPEC_COMMIT
} from "../../skills/forgeway/tooling/delivery/design-completeness.mjs";
import { protocolContractGatePredicates, PROTOCOL_CONTRACT_CLAIMS } from "../../skills/forgeway/tooling/delivery/protocol-contracts.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const packageRequire = createRequire(new URL("../../skills/forgeway/package.json", import.meta.url));
const Ajv2020 = packageRequire("ajv/dist/2020");
const addFormats = packageRequire("ajv-formats");
const schema = addFormats(new Ajv2020({ strict: true })).compile(packageRequire("./contracts/receipt.schema.json"));
import { sha256 } from "../../skills/forgeway/tooling/delivery/utils.mjs";
import { createDeliveryStore } from "../../skills/forgeway/tooling/delivery/store.mjs";
import { createCodexPostToolUseIntakeAuthorizer, recordCodexPostToolUse } from "../../skills/forgeway/tooling/delivery/codex-post-tool-use.mjs";

const commit = "a".repeat(40);
const second = "b".repeat(40);
const policy = {
  policy_id: "test-receipts", version: 1,
  failure_behavior: { missing: "not-verified", negative: "unsatisfied", stale: "stale" },
  predicates: {
    delivered: {
      applicable: true, mode: "all",
      missing_state: "not-verified", negative_state: "unsatisfied", stale_state: "stale",
      requirements: [{
        kind: "delivery-receipt", package_binding: "result",
        outcomes: ["satisfied"], min_count: 1
      }]
    }
  }
};

function fixture(t, kind = "delivery", hostGranted = true) {
  const store = createDeliveryStore({ authorizeReceipt: () => ({ granted: hostGranted, receipt: "test-readback" }) });
  t.after(() => store.close());
  const createPackage = sha => store.createPackage({
    repository_id: "example", basis: { head_sha: sha }, files: []
  });
  const basis = createPackage(commit);
  const receiptPolicy = structuredClone(policy);
  receiptPolicy.predicates.delivered.requirements[0].kind = `${kind}-receipt`;
  const { run_id } = store.createRun({ capability_id: "test.delivery", input_basis_package_id: basis.package_id, policy: receiptPolicy });
  const attempt = store.createAttempt({ run_id, result_package_id: basis.package_id });
  function record({
    target = "example-a", ref = "refs/heads/main", status, day, attempt: selected = attempt,
    createdAt = `2026-01-${String(day).padStart(2, "0")}T10:00:00Z`, observedAt,
    callerGranted = true, permission
  }) {
    const result_package_id = selected.result_package_id;
    const deployment = kind === "deployment";
    const operation = deployment ? { environment: ref } : { ref };
    const readback = status === "confirmed" ? {
      status, identity: target, ...operation, result_package_id,
      ...(deployment ? { deployment_id: "test-deployment" } : { commit_sha: commit })
    } : { status };
    if (observedAt !== undefined) readback.observed_at = observedAt;
    return store.createReceipt({
      receipt_type: kind,
      run_id, attempt_id: selected.attempt_id, result_package_id, created_at: createdAt,
      target: { kind: deployment ? "deployment-target" : "git-remote", identity: target, ...operation },
      authorization: { granted: callerGranted, actor: "test" },
      permission,
      readback
    });
  }
  return {
    store,
    record,
    run_id,
    events: () => store.exportEvents(),
    newAttempt: () => store.createAttempt({ run_id, result_package_id: createPackage(second).package_id }),
    state: () => store.projectPredicates({ run_id }).predicates.delivered.state,
    history: () => store.listReceipts(run_id),
    observations: () => store.listObservations(run_id)
  };
}

function importWithLegacyReadback(t, fixture, receipt, observedAt) {
  const events = structuredClone(fixture.events());
  const receiptEvent = events.find(event => event.entity_id === receipt.receipt_id);
  receiptEvent.payload.readback.observed_at = observedAt;
  receiptEvent.payload_sha256 = sha256(receiptEvent.payload);
  const observation = events.find(event => event.payload.payload?.receipt_id === receipt.receipt_id);
  observation.payload.payload.readback.observed_at = observedAt;
  observation.payload.validation.payload_sha256 = sha256(observation.payload.payload);
  observation.payload_sha256 = sha256(observation.payload);
  const imported = createDeliveryStore({ authorizeImportedObservation: () => true });
  t.after(() => imported.close());
  imported.importEvents(events);
  return imported;
}

for (const kind of ["delivery", "deployment"]) {
  test(`${kind} receipt eligibility comes from the host, not caller authorization or permission`, t => {
    for (const hostGranted of [false, true]) {
      for (const callerGranted of [false, true]) {
        for (const permissionGranted of [undefined, false, true]) {
          const f = fixture(t, kind, hostGranted);
          const permission = permissionGranted === undefined ? undefined : {
            mode: kind === "delivery" ? "git-write" : "deploy",
            granted: permissionGranted, authorization_ref: "caller:untrusted"
          };
          const receipt = f.record({ status: "negative", day: 1, callerGranted, permission });
          assert.equal(f.history()[0].receipt_id, receipt.receipt_id, "negative history is retained");
          const [observation] = f.observations();
          assert.equal(observation.validation.eligible, hostGranted);
          assert.equal(observation.validation.authorization_receipt, "test-readback");
          if (permission === undefined) assert.equal(observation.permission.granted, hostGranted);
          assert.equal(f.state(), hostGranted ? "unsatisfied" : "not-verified");
        }
      }
    }
  });

  test(`${kind} cannot mint receipt Observations with a caller-supplied authority`, t => {
    const f = fixture(t, kind, false);
    f.record({ status: "negative", day: 1 });
    const { validation, ...input } = f.observations()[0];
    assert.equal(validation.eligible, false);
    const forged = { granted: true, receipt: "caller:forged" };
    for (const authority of [undefined, Symbol("receipt-observation-authority"), new Proxy({}, { get: () => forged })]) {
      assert.throws(() => f.store.recordObservation({ ...input, observation_id: "obs:forged" }, authority, forged), { code: "OBSERVATION_RECEIPT_REQUIRED" });
    }
    assert.equal(f.observations().length, 1);
    assert.equal(f.state(), "not-verified");
  });

  test(`${kind} rejects host-denied confirmations even with explicit caller permission`, t => {
    const f = fixture(t, kind, false);
    assert.throws(() => f.record({
      status: "confirmed", day: 1,
      permission: { mode: "deploy", granted: true, authorization_ref: "caller:untrusted" }
    }), { code: "RECEIPT_HOST_AUTHORIZATION_REQUIRED" });
    assert.equal(f.history().length, 0);
    assert.equal(f.observations().length, 0);
    assert.equal(f.state(), "not-verified");
  });

  test(`${kind} rejects invalid receipt timestamps atomically`, t => {
    const f = fixture(t, kind);
    for (const timestamp of ["unknown", "2026-02-30T10:00:00Z", "2026-01-01", "2026-01-01T10:00:00", null]) {
      assert.throws(() => f.record({ status: "negative", day: 1, createdAt: timestamp }), { code: "RECEIPT_CREATED_AT_INVALID" });
      assert.throws(() => f.record({ status: "negative", day: 1, observedAt: timestamp }), { code: "RECEIPT_READBACK_OBSERVED_AT_INVALID" });
    }
    assert.equal(f.history().length, 0);
    assert.ok(!f.events().some(event => event.entity_type === "receipt" || event.entity_type === "observation"));
  });

  test(`${kind} compares offsets and sub-millisecond readbacks without losing precision`, t => {
    const f = fixture(t, kind);
    f.record({ status: "negative", day: 1, observedAt: "2026-01-01T18:00:00.0001+08:00" });
    f.record({ status: "confirmed", day: 2, observedAt: "2026-01-01T10:00:00.000100Z" });
    assert.equal(f.state(), "unsatisfied");
    f.record({ status: "confirmed", day: 3, observedAt: "2026-01-01T10:00:00.0002Z" });
    assert.equal(f.state(), "satisfied");
  });

  test(`${kind} retains an incomparable historical failure in all receipt orders`, t => {
    for (const order of ["012", "021", "102", "120", "201", "210"]) {
      const f = fixture(t, kind);
      let legacy;
      for (const index of order) {
        if (index === "1") legacy = f.record({ status: "negative", day: 2 });
        else f.record(index === "0" ? { status: "negative", day: 1 } : { status: "confirmed", day: 3 });
      }
      const imported = importWithLegacyReadback(t, f, legacy, "unknown");
      assert.equal(imported.projectPredicates({ run_id: f.run_id }).predicates.delivered.state, "unsatisfied", order);
      assert.equal(imported.listReceipts(f.run_id).find(record => record.receipt_id === legacy.receipt_id).readback.observed_at, "unknown");
    }
  });

  test(`${kind} never uses an incomparable historical confirmation as timed evidence`, t => {
    const f = fixture(t, kind);
    const legacy = f.record({ status: "confirmed", day: 1 });
    const imported = importWithLegacyReadback(t, f, legacy, "unknown");
    assert.equal(imported.projectPredicates({ run_id: f.run_id }).predicates.delivered.state, "not-verified");
  });

  test(`${kind} keeps unresolved negative readbacks through an unknown result`, t => {
    const f = fixture(t, kind);
    f.record({ status: "negative", day: 1 });
    f.record({ status: "not-verified", day: 3 });
    f.record({ target: "example-b", status: "confirmed", day: 4 });
    assert.equal(f.state(), "unsatisfied");
    f.record({ status: "confirmed", day: 5 });
    assert.equal(f.state(), "satisfied");
  });

  test(`${kind} distinguishes late-recorded failures from current unknown readbacks`, t => {
    const f = fixture(t, kind);
    f.record({ status: "not-verified", day: 3 });
    f.record({ status: "negative", day: 1 });
    assert.equal(f.state(), "unsatisfied");
    f.record({ status: "confirmed", day: 2 });
    assert.equal(f.state(), "not-verified");
    f.record({ status: "confirmed", day: 4 });
    assert.equal(f.state(), "satisfied");
    f.record({ status: "not-verified", day: 5 });
    assert.equal(f.state(), "not-verified");
  });
}

test("independent destinations and refs keep their own failed readbacks", t => {
  const f = fixture(t);
  f.record({ status: "negative", day: 1 });
  f.record({ target: "example-b", status: "confirmed", day: 2 });
  assert.equal(f.state(), "unsatisfied");
  f.record({ ref: "refs/heads/other", status: "confirmed", day: 3 });
  assert.equal(f.state(), "unsatisfied");
});

test("old success cannot override a later failure, and subsequent readback can recover", t => {
  const f = fixture(t);
  f.record({ status: "confirmed", day: 1 });
  assert.equal(f.state(), "satisfied");
  f.record({ status: "negative", day: 2 });
  assert.equal(f.state(), "unsatisfied");
  f.record({ status: "confirmed", day: 1 });
  assert.equal(f.state(), "unsatisfied");
  f.record({ status: "confirmed", day: 3 });
  assert.equal(f.state(), "satisfied");
  assert.ok(f.history().some(receipt => receipt.readback.status === "negative"));
});

test("an earlier package's successful readback does not satisfy the current package", t => {
  const f = fixture(t);
  f.record({ status: "confirmed", day: 1 });
  const attempt = f.newAttempt();
  assert.equal(f.state(), "stale");
  f.record({ status: "negative", day: 2, attempt });
  assert.equal(f.state(), "unsatisfied");
});

for (const kind of ["delivery", "deployment"]) {
  test(`${kind} operation survives schema validation and event replay`, t => {
    const f = fixture(t, kind);
    const original = f.record({ status: "negative", day: 1 });
    const other = f.record({ status: "confirmed", day: 2, ref: "alternate" });
    assert.equal(schema(original), true, JSON.stringify(schema.errors));
    assert.equal(schema(other), true, JSON.stringify(schema.errors));
    assert.equal(f.state(), "unsatisfied");
    const imported = createDeliveryStore({ authorizeImportedObservation: () => true });
    t.after(() => imported.close());
    imported.importEvents(f.events());
    assert.deepEqual(imported.listReceipts(f.run_id), f.history());
    assert.equal(imported.projectPredicates({ run_id: f.run_id }).predicates.delivered.state, "unsatisfied");

    const rewritten = structuredClone(f.events());
    const event = rewritten.find(entry => entry.payload.payload?.receipt_id === original.receipt_id);
    event.payload.payload.target[kind === "delivery" ? "ref" : "environment"] = "different";
    event.payload.validation.payload_sha256 = sha256(event.payload.payload);
    event.payload_sha256 = sha256(event.payload);
    const rejected = createDeliveryStore({ authorizeImportedObservation: () => true });
    t.after(() => rejected.close());
    assert.throws(() => rejected.importEvents(rewritten), { code: "EVENT_IMPORT_RECEIPT_MISMATCH" });
  });
}

const hookTarget = { kind: "git-remote", identity: "fixture:origin", ref: "refs/heads/main", commit_sha: "1".repeat(40) };

for (const rotating of [false, true]) {
  test(`PostToolUse persists and replays host-authorized receipts, rotating=${rotating}`, t => {
    const directory = mkdtempSync(join(tmpdir(), "forgeway-post-tool-use-"));
    const filename = join(directory, "delivery.sqlite");
    const now = () => Date.parse("2026-01-01T10:00:00.000Z");
    let granted = true, authorizations = 0;
    const options = {
      filename, now, authorizeObservation: createCodexPostToolUseIntakeAuthorizer(),
      authorizeReceipt: () => ({ granted, receipt: rotating ? `host:readback:${++authorizations}` : "host:verified-readback" })
    };
    let store = createDeliveryStore(options);
    t.after(() => {
      store.close();
      rmSync(directory, { recursive: true, force: true });
    });
    const pkg = store.createPackage({ repository_id: "fixture:hook", files: [] });
    const { run_id } = store.createRun({
      capability_id: "fixture:hook", input_basis_package_id: pkg.package_id, input_refs: [{ kind: "task", id: "task:hook" }],
      policy: { policy_id: "fixture:hook", version: 1, predicates: {}, failure_behavior: { missing: "not-verified", negative: "unsatisfied", stale: "stale" } }
    });
    const attempt = store.createAttempt({ run_id, status: "succeeded", result_package_id: pkg.package_id,
      action: { stage_id: "delivery", stage_execution_id: "fixture:hook-execution", stage_input_package_id: pkg.package_id, authorized_targets: [hookTarget] } });
    const { ref, ...target } = hookTarget;
    const binding = {
      task_ref: "task:hook", run_id, attempt_id: attempt.attempt_id, stage_execution_id: "fixture:hook-execution", repository_id: pkg.repository_id,
      input_package_id: pkg.package_id, input_aggregate_sha256: pkg.aggregate_sha256, result_package_id: pkg.package_id, result_aggregate_sha256: pkg.aggregate_sha256,
      scope: [], producer: { capability_id: "repository.git.deliver", capability_version: "1", actor: "fixture:host", session_id: "fixture:session" },
      target, expected_ref: ref, authorization_ref: "host:operation"
    };
    const event = { cwd: "/synthetic", hook_event_name: "PostToolUse", model: "fixture", permission_mode: "default", session_id: "fixture:session",
      tool_input: {}, tool_name: "fixture-tool", tool_response: {}, tool_use_id: "fixture:tool", transcript_path: null, turn_id: "fixture:turn" };
    let reads = 0;
    const invoke = () => recordCodexPostToolUse({ store, event, now,
      resolveOperation: () => ({ binding, current: { authorized: true, cancelled: false, failed: false, current_attempt_id: attempt.attempt_id, task_ref: binding.task_ref, authorization_ref: binding.authorization_ref } }),
      readTarget: () => { reads++; return { status: "confirmed", identity: target.identity, commit_sha: target.commit_sha, ref,
        result_package_id: pkg.package_id, observed_at: new Date(now()).toISOString() }; }
    });
    const first = invoke();
    assert.equal(first.status, "receipt-recorded");
    assert.equal(first.authorizes_execution, false);
    const receiptObservation = store.getObservation(first.receipt_observation_id);
    assert.equal(receiptObservation.validation.eligible, true);
    assert.equal(receiptObservation.validation.authorization_receipt, rotating ? "host:readback:1" : "host:verified-readback");
    assert.equal(store.getObservation(first.intake_observation_id).validation.eligible, false);
    const history = store.exportEvents();
    const expectedReplay = { ...first, status: "receipt-existing" };
    assert.deepEqual(invoke(), expectedReplay);
    store.close();
    store = createDeliveryStore(options);
    assert.deepEqual(invoke(), expectedReplay);
    assert.deepEqual(store.getObservation(first.receipt_observation_id), receiptObservation);
    assert.equal(reads, 1);
    assert.deepEqual(store.exportEvents(), history);
    granted = false;
    assert.throws(invoke, { code: "CODEX_HOOK_CURRENT_REJECTED" });
    assert.deepEqual(store.exportEvents(), history);
    granted = true;
    const getObservation = store.getObservation.bind(store);
    store.getObservation = id => {
      const observation = getObservation(id);
      return id === first.receipt_observation_id ? { ...observation, validation: { ...observation.validation, authorization_receipt: "" } } : observation;
    };
    assert.throws(invoke, { code: "CODEX_HOOK_RECEIPT_CONFLICT" });
  });
}

test("DESIGN authorization and the independent contract gate retain their own scope", t => {
  const paths = {
    design_path: "DESIGN.md", source_artifact_path: "design-source.txt",
    completeness_result_path: "completeness.json", approval_record_path: "approval.json"
  };
  const design = Buffer.from("Synthetic accepted design");
  const source = Buffer.from("Synthetic design source");
  const design_sha256 = sha256(design);
  const approval = Buffer.from(JSON.stringify({
    status: "approved", design_sha256, approved_by_id: "reviewer",
    proposer_id: "author", implementer_id: "implementer"
  }));
  const completeness = Buffer.from(JSON.stringify({
    design_path: paths.design_path, design_sha256,
    official_format: {
      status: "valid", result: { errors: 0 }, spec_commit: DESIGN_MD_SPEC_COMMIT, cli_version: DESIGN_MD_CLI_VERSION
    },
    shared_authority_completeness: {
      policy_version: DESIGN_COMPLETENESS_POLICY_VERSION, stage: "adopted",
      status: "awaiting-trusted-approval-verification", errors: [],
      token_groups: ["colors", "typography", "spacing", "rounded", "components"],
      shared_components: "present", source_artifact: paths.source_artifact_path,
      source_sha256: sha256(source), source_ref: "accepted-source", source_status: "approved",
      approval_record: paths.approval_record_path, approval_record_sha256: sha256(approval),
      approval_design_sha256: design_sha256, approved_by: "reviewer", proposer: "author", implementer: "implementer"
    }
  }));
  const artifacts = new Map([
    [paths.design_path, design], [paths.source_artifact_path, source],
    [paths.completeness_result_path, completeness], [paths.approval_record_path, approval]
  ]);
  const bound = PROTOCOL_CONTRACT_CLAIMS.sourceConformance;
  const store = createDeliveryStore({
    authorizeObservation: createDesignCompletenessAuthorizer({
      readArtifact: file => artifacts.get(file),
      authorizeApproval: input => ({
        ...input, granted: true, receipt: "design-review",
        approved_by_principal_id: "reviewer", proposer_principal_id: "author", implementer_principal_id: "implementer"
      }),
      fallbackAuthorizer: observation => ({
        granted: observation.producer.capability_id === "test.protocol" && observation.claim_refs[0] === bound,
        receipt: "protocol-review"
      })
    })
  });
  t.after(() => store.close());
  const basis = store.createPackage({
    repository_id: "example", files: [...artifacts].map(([path, contents]) => ({
      path, status: "tracked", mode: "100644", bytes: contents.length, sha256: sha256(contents)
    }))
  });
  const { run_id } = store.createRun({
    input_basis_package_id: basis.package_id, capability_id: "test.gates",
    policy: {
      ...policy, policy_id: "test-independent-gates",
      predicates: {
        design: designCompletenessGatePredicate(),
        protocol: protocolContractGatePredicates({ authorityStrategy: "contract-first", phase: "implementation" })["protocol-source-conformance"]
      }
    }
  });
  const { attempt_id } = store.createAttempt({ run_id, result_package_id: basis.package_id });
  const base = {
    run_id, attempt_id, result_package_id: basis.package_id, kind: "artifact-validation",
    collector: { id: "test", version: "1" }, permission: { mode: "read-only", granted: true, authorization_ref: "test" }
  };
  const designEvidence = {
    ...base, producer: DESIGN_COMPLETENESS_CAPABILITY, claim_refs: [DESIGN_COMPLETENESS_CLAIM_REF],
    artifact_hash: sha256(completeness),
    payload: {
      valid: true, validator_id: DESIGN_COMPLETENESS_POLICY_VERSION,
      consumer_version: DESIGN_COMPLETENESS_CONSUMER_VERSION, artifact_hash: sha256(completeness), binding: paths
    }
  };
  const state = name => store.projectPredicates({ run_id }).predicates[name].state;
  assert.equal(store.recordObservation({
    ...designEvidence, claim_refs: [DESIGN_COMPLETENESS_CLAIM_REF, "gate:unrelated"]
  }).validation.eligible, false);
  assert.equal(store.recordObservation({
    ...designEvidence, payload: { ...designEvidence.payload, binding: { ...paths, approval_record_path: "missing.json" } }
  }).validation.eligible, false);
  assert.equal(state("design"), "not-verified");
  assert.equal(store.recordObservation(designEvidence).validation.eligible, true);
  assert.equal(state("design"), "satisfied");
  assert.equal(state("protocol"), "not-verified");
  assert.equal(store.recordObservation({
    ...base, producer: { capability_id: "test.protocol", capability_version: "1" }, claim_refs: [bound],
    payload: { valid: true, validator_id: "test-protocol", artifact_hash: sha256(source) }
  }).validation.eligible, true);
  assert.equal(state("protocol"), "satisfied");
});
