import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkWorkspace, initializeWorkspace } from "../../skills/forgeway/tooling/workspace.mjs";

const temp = mkdtempSync(join(tmpdir(), "forgeway-project-guidance-"));
try {
  const target = join(temp, "sample");
  const result = initializeWorkspace({
    target, name: "Sample", project_type: "fullstack",
    stacks: ["frontend=vue", "backend=node"]
  });
  const rulePath = "templates/project-agents-rules.md";
  const rules = readFileSync(new URL(`../../skills/forgeway/${rulePath}`, import.meta.url), "utf8");
  for (const path of ["AGENTS.md", "apps/frontend/AGENTS.md", "apps/backend/AGENTS.md"]) {
    const generated = readFileSync(join(target, path), "utf8");
    assert.ok(generated.includes(result.workspace_id), path);
    assert.equal(generated.split(rules).length, 2, path);
  }
  const manifest = JSON.parse(readFileSync(join(target, ".forgeway/source-package.json"), "utf8"));
  assert.ok(manifest.files.some(file => file.path === rulePath && file.exists));
  const checked = checkWorkspace(target);
  assert.deepEqual(checked.findings, []);
  assert.equal(checked.valid, true);

  const existing = join(temp, "existing");
  mkdirSync(existing);
  writeFileSync(join(existing, "AGENTS.md"), "Project-local convention\r\n");
  assert.throws(() => initializeWorkspace({ target: existing, name: "Existing" }), { code: "WORKSPACE_TARGET_EXISTS" });
  assert.equal(readFileSync(join(existing, "AGENTS.md"), "utf8"), "Project-local convention\r\n");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
