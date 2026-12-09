import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));
const invoke = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 15000 });
function fixture(t) {
  const directory = mkdtempSync(path.join(tmpdir(), "forgeway-cli-boundaries-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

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
