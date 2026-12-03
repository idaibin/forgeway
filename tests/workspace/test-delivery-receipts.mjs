import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const packageRequire = createRequire(new URL("../../skills/forgeway/package.json", import.meta.url));
const Ajv2020 = packageRequire("ajv/dist/2020");
const addFormats = packageRequire("ajv-formats");
const schema = addFormats(new Ajv2020({ strict: true })).compile(packageRequire("./contracts/receipt.schema.json"));
import { sha256 } from "../../skills/forgeway/tooling/delivery/utils.mjs";
import { createDeliveryStore } from "../../skills/forgeway/tooling/delivery/store.mjs";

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

function fixture(t, kind = "delivery") {
  const store = createDeliveryStore({ authorizeReceipt: () => ({ granted: true, receipt: "test-readback" }) });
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
    createdAt = `2026-01-${String(day).padStart(2, "0")}T10:00:00Z`, observedAt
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
      authorization: { granted: true, actor: "test" },
      readback
    });
  }
  return {
    record,
    run_id,
    events: () => store.exportEvents(),
    newAttempt: () => store.createAttempt({ run_id, result_package_id: createPackage(second).package_id }),
    state: () => store.projectPredicates({ run_id }).predicates.delivered.state,
    history: () => store.listReceipts(run_id)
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
