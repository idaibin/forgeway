import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = await mkdtemp(path.join(tmpdir(), "forgeway-report-encoding-"));
const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/playwright-report.mjs", import.meta.url));
try {
  const filename = path.join(root, "report.json");
  const run = async bytes => {
    await writeFile(filename, bytes);
    const result = spawnSync(process.execPath, [cli, "--report", filename, "--runner-version", "1.62.1", "--require", "访问::REPORT-01"], { encoding: "utf8", timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  };
  const report = {
    config: { version: "1.62.1", projects: [{ name: "访问", id: "portal" }] },
    errors: [],
    stats: { expected: 1, unexpected: 0, flaky: 0, skipped: 0 },
    suites: [{ specs: [{ title: "[REPORT-01] 检查输出", ok: true, tests: [{
      projectName: "访问", projectId: "portal", expectedStatus: "passed", status: "expected",
      results: [{ status: "passed", retry: 0, errors: [] }]
    }] }] }],
    note: "原始摘要与替换字符�"
  };
  const valid = Buffer.from(JSON.stringify(report));
  const accepted = await run(valid);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(JSON.parse(accepted.stdout).report_sha256, createHash("sha256").update(valid).digest("hex"));
  const prefix = Buffer.from(JSON.stringify(report).split("�")[0]);
  const suffix = Buffer.from(JSON.stringify(report).split("�")[1]);
  for (const invalid of [Buffer.concat([prefix, Buffer.from([0xff]), suffix]), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), valid])]) {
    const rejected = await run(invalid);
    assert.equal(rejected.status, 2, rejected.stderr || rejected.stdout);
    assert.equal(rejected.stdout, "");
    const verdict = JSON.parse(rejected.stderr);
    assert.equal(verdict.valid, false);
    assert.equal(verdict.status, "invalid");
    assert.equal(verdict.authorizes_execution, false);
  }
  console.log("verified Playwright report strict UTF-8, existing BOM rejection, and original-byte digest");
} finally {
  await rm(root, { recursive: true, force: true });
}
