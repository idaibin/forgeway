import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));
const invoke = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 15000 });
function fixture(t) {
  const directory = mkdtempSync(path.join(realpathSync(tmpdir()), "forgeway-cli-boundaries-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("capability inspection supports repository profiles alongside packages without granting execution", t => {
  const file = path.join(fixture(t), "skills-index.json");
  const pkg = { name: "fixture", owner: "project", capability_ids: ["fixture.read"] };
  const profile = { name: "change-review", owner: "forgeway", capability_ids: ["repository.change.review"] };
  const io = [{ schema: "urn:test:scope", kind: "portable" }];
  const capability = item => ({
    capability_id: item.capability_ids[0], package: item.name, capability_version: "1.0.0",
    description: "Read one fixture", accepts: io, produces: io, preconditions: [], postconditions: [],
    permission_contract: { maximum_mutation_class: "read-only", maximum_effects: [] },
    failure_codes: [], evidence_requirements: [], adapter_binding: { policy: "runtime-only" }
  });
  const registry = {
    version: 3, contract_version: "capability-registry/3", categories: {},
    schema_refs: { declared_portable: ["urn:test:scope"] },
    packages: [pkg], capabilities: [capability(pkg)]
  };
  const inspect = (input, ...args) => {
    writeFileSync(file, JSON.stringify(input));
    return invoke("capability", "inspect", "--registry", file, ...args);
  };
  const legacy = inspect(registry);
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.deepEqual(JSON.parse(legacy.stdout).capabilities[0].package_contract, pkg);
  const mixed = { ...registry, external_profiles: [profile], capabilities: [capability(pkg), capability(profile)] };
  const result = inspect(mixed);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.static_manifest_authorizes, false);
  assert.deepEqual(report.capabilities.map(row => row.package_contract), [pkg, profile]);
  const directory = inspect(mixed, "--view", "directory", "--capability-id", profile.capability_ids[0]);
  assert.equal(directory.status, 0, directory.stderr);
  const view = JSON.parse(directory.stdout);
  assert.equal(view.authorizes_execution, false);
  assert.equal(view.capabilities[0].readiness, "unknown");
  assert.equal(view.implementations[0].declared_owner, profile.owner);
  const tooMany = [profile, ...Array.from({ length: 511 }, (_, i) => ({ name: `extra-${i}`, capability_ids: [] }))];
  for (const invalid of [null, [pkg], [profile, profile], tooMany]) {
    const rejected = inspect({ ...mixed, external_profiles: invalid });
    assert.equal(rejected.status, 2);
    assert.match(rejected.stderr, /FORGEWAY_REGISTRY_INVALID/);
  }
  const missing = inspect({ ...mixed, external_profiles: [] });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /FORGEWAY_REGISTRY_REF_INVALID/);
});

test("directory output restrictions apply before help without overwriting files", t => {
  const directory = fixture(t);
  const output = path.join(directory, "sentinel.json");
  const missingOutput = path.join(directory, "absent.json");
  writeFileSync(output, "keep this file");
  for (const args of [
    ["--view", "directory", "--help"],
    ["--result-ref", "fixture=run:fixture", "--help"],
    ["--view", "directory"],
  ]) {
    const result = invoke("capability", "inspect", ...args, "--output", output);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /FORGEWAY_CAPABILITY_DIRECTORY_INPUT_INVALID/);
    assert.equal(readFileSync(output, "utf8"), "keep this file");
    assert.equal(result.stdout, "");
  }
  const missing = invoke("capability", "inspect", "--output", missingOutput, "--view", "directory", "--help");
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /FORGEWAY_CAPABILITY_DIRECTORY_INPUT_INVALID/);
  assert.equal(existsSync(missingOutput), false);

  const help = invoke("capability", "inspect", "--view", "directory", "--help");
  assert.equal(help.status, 0, help.stderr);
  assert.ok(JSON.parse(help.stdout).usage.length);
  const ordinary = invoke("capability", "inspect", "--help", "--output", output);
  assert.equal(ordinary.status, 0, ordinary.stderr);
  assert.ok(JSON.parse(readFileSync(output, "utf8")).usage.length);
});
