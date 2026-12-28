import assert from "node:assert/strict";
import test from "node:test";
import { registryOwners, validateCapabilityRegistry } from "../../skills/forgeway/tooling/capability-registry.mjs";

function registry() {
  const io = [{ kind: "portable", schema: "urn:test" }];
  return {
    version: 3, contract_version: "capability-registry/3", categories: {},
    schema_refs: { declared_portable: ["urn:test"] },
    packages: [{ name: "source", capability_ids: [] }],
    external_profiles: [{ name: "change-review", capability_ids: ["repository.change.review"] }],
    capabilities: [{
      capability_id: "repository.change.review", capability_version: "1.0.0",
      package: "change-review", description: "Fixed review", accepts: io, produces: io,
      preconditions: [], postconditions: [], failure_codes: [], evidence_requirements: [],
      permission_contract: { maximum_mutation_class: "read-only", maximum_effects: [] },
      adapter_binding: { policy: "runtime-only" }
    }]
  };
}

test("external profiles participate in closure without becoming installed packages", () => {
  const data = registry();
  assert.equal(registryOwners(validateCapabilityRegistry(data)).length, 2);
  assert.equal(data.packages.length, 1);
  data.packages.push(...data.external_profiles);
  delete data.external_profiles;
  assert.equal(registryOwners(validateCapabilityRegistry(data)).length, 2);
});

test("reject missing, duplicate, oversized and malformed external owners", () => {
  for (const profiles of [[], [{ name: "source" }], Array(512).fill({}), null, {}]) {
    assert.throws(() => validateCapabilityRegistry({ ...registry(), external_profiles: profiles }),
      { exitCode: 2 });
  }
});
