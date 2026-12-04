import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, symlinkSync, readdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkWorkspace, initializeWorkspace, syncWorkspaceGuidance } from "../../skills/forgeway/tooling/workspace.mjs";

const temp = mkdtempSync(join(realpathSync(tmpdir()), "forgeway-project-guidance-"));
try {
  const target = join(temp, "sample");
  const result = initializeWorkspace({
    target, name: "Sample", project_type: "fullstack",
    stacks: ["frontend=vue", "backend=node"]
  });
  const rulePath = "templates/project-agents-rules.md";
  const rules = readFileSync(new URL(`../../skills/forgeway/${rulePath}`, import.meta.url), "utf8");
  assert.doesNotMatch(rules, /Forgeway|Skills?|Agents?|Codex|AI|调度|会话|内置浏览器|标签/u);
  for (const path of ["AGENTS.md", "apps/frontend/AGENTS.md", "apps/backend/AGENTS.md"]) {
    const generated = readFileSync(join(target, path), "utf8");
    assert.ok(generated.includes(result.workspace_id), path);
    const projectText = generated.replace(/^<!-- forgeway:rules.*-->$/gmu, "");
    assert.doesNotMatch(projectText, /Forgeway|Skills?|Agents?|Codex|workspace (?:check|resolve)/u, path);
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

  const original = "\uFEFF# 本地规则\r\n只跑项目命令。\r\n";
  const file = join(existing, "AGENTS.md");
  writeFileSync(file, original);
  const preview = syncWorkspaceGuidance({ target: existing });
  assert.equal(preview.changed, true);
  assert.equal(preview.applied, false);
  assert.equal(readFileSync(file, "utf8"), original);
  assert.throws(() => syncWorkspaceGuidance({ target: existing, apply: true }), { code: "WORKSPACE_GUIDANCE_INPUT_INVALID" });
  const cli = new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url);
  const invoke = (...args) => spawnSync(process.execPath, [fileURLToPath(cli), "workspace", "guidance", existing, ...args], { encoding: "utf8" });
  assert.notEqual(invoke("--apply", "--apply", "--expect", preview.current_sha256).status, 0);
  assert.equal(readFileSync(file, "utf8"), original);
  const applied = invoke("--apply", "--expect", preview.current_sha256);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(JSON.parse(applied.stdout).applied, true);
  assert.equal(readFileSync(file, "utf8"), original + "\r\n" + preview.managed_rules);

  const oldRules = "## Old rules\r\n- Existing managed rule\r\n";
  const oldHash = createHash("sha256").update(oldRules.replaceAll("\r\n", "\n")).digest("hex");
  const suffix = "\r\n## 仅本项目\r\n检查命令不动。";
  const oldBlock = `<!-- forgeway:rules sha256=${oldHash} -->\r\n${oldRules}<!-- forgeway:rules:end -->\r\n`;
  writeFileSync(file, original + oldBlock + suffix);
  const upgrade = syncWorkspaceGuidance({ target: existing });
  assert.equal(upgrade.changed, true);
  assert.throws(() => syncWorkspaceGuidance({ target: existing, apply: true, expect: preview.current_sha256 }), { code: "WORKSPACE_GUIDANCE_BASIS_CHANGED" });
  assert.equal(readFileSync(file, "utf8"), original + oldBlock + suffix);
  assert.equal(syncWorkspaceGuidance({ target: existing, apply: true, expect: upgrade.current_sha256 }).applied, true);
  const expected = original + upgrade.managed_rules + suffix;
  assert.equal(readFileSync(file, "utf8"), expected);
  assert.equal(syncWorkspaceGuidance({ target: existing }).changed, false);
  assert.deepEqual(readdirSync(existing), ["AGENTS.md"]);

  for (const invalid of [original + "## 研发规则（仅在相关任务中适用）\r\n- 项目改写的旧规则", original + oldBlock + oldBlock, original + oldBlock.replace("Existing", "Locally changed"), original + "<!-- forgeway:rules"]) {
    writeFileSync(file, invalid);
    assert.throws(() => syncWorkspaceGuidance({ target: existing }), { code: "WORKSPACE_GUIDANCE_CONFLICT" });
    assert.equal(readFileSync(file, "utf8"), invalid);
  }
  const rootGuidance = join(target, "AGENTS.md");
  const childTarget = join(target, "apps/frontend");
  const childGuidance = join(childTarget, "AGENTS.md");
  const rootBefore = readFileSync(rootGuidance, "utf8");
  const oldCopy = text => text.replace(
    /^<!-- forgeway:rules sha256=[a-f0-9]{64} -->\n[\s\S]*?^<!-- forgeway:rules:end -->\n/m,
    oldBlock.replaceAll("\r\n", "\n"),
  );
  const childBefore = oldCopy(readFileSync(childGuidance, "utf8"));
  writeFileSync(rootGuidance, oldCopy(rootBefore));
  writeFileSync(childGuidance, childBefore);
  const rootPreview = syncWorkspaceGuidance({ target });
  const childPreview = syncWorkspaceGuidance({ target: childTarget });
  assert.equal(rootPreview.rules_status, "outdated");
  assert.equal(childPreview.target_root, childTarget);
  assert.equal(childPreview.rules_status, "outdated");
  assert.equal(childPreview.current_rules_sha256, oldHash);
  assert.equal(childPreview.desired_rules_sha256, rootPreview.desired_rules_sha256);
  assert.equal(readFileSync(childGuidance, "utf8"), childBefore);
  assert.equal(syncWorkspaceGuidance({ target, apply: true, expect: rootPreview.current_sha256 }).applied, true);
  assert.equal(readFileSync(childGuidance, "utf8"), childBefore);

  const override = join(childTarget, "AGENTS.override.md");
  writeFileSync(override, "Owner override.\n");
  assert.equal(syncWorkspaceGuidance({ target: childTarget }).override_present, true);
  assert.throws(() => syncWorkspaceGuidance({ target: childTarget, apply: true, expect: childPreview.current_sha256 }), { code: "WORKSPACE_GUIDANCE_OVERRIDE_PRESENT" });
  assert.equal(readFileSync(childGuidance, "utf8"), childBefore);
  assert.equal(readFileSync(override, "utf8"), "Owner override.\n");
  rmSync(override);
  assert.equal(syncWorkspaceGuidance({ target: childTarget, apply: true, expect: childPreview.current_sha256 }).applied, true);
  assert.equal(syncWorkspaceGuidance({ target: childTarget }).rules_status, "current");
  assert.equal(readFileSync(rootGuidance, "utf8"), rootBefore);
  assert.ok(readFileSync(childGuidance, "utf8").includes("Application ID: frontend."));

  const fresh = join(temp, "new-guidance");
  mkdirSync(fresh);
  const missing = syncWorkspaceGuidance({ target: fresh });
  assert.deepEqual(readdirSync(fresh), []);
  assert.equal(missing.rules_status, "missing");
  assert.equal(missing.current_rules_sha256, null);
  assert.equal(syncWorkspaceGuidance({ target: fresh, apply: true, expect: missing.current_sha256 }).applied, true);

  const oldProject = join(temp, "legacy-skill-project");
  mkdirSync(join(oldProject, "docs/.agents/skills"), { recursive: true });
  const oldAgent = join(oldProject, "AGENTS.md");
  const oldDocs = join(oldProject, "docs/.agents/workflow.md");
  const oldInstall = join(oldProject, "docs/.agents/skills/README.md");
  const unaffected = join(oldProject, "docs/history.md");
  writeFileSync(oldAgent, "# Local\r\nUse `product-spec` for PRD.\r\n");
  writeFileSync(oldDocs, "doc owner\nRun dev-frontend / repo-review.\nrepo-review-helper\n");
  writeFileSync(oldInstall, "npx skills add idaibin/skills --skill api-spec\n");
  writeFileSync(unaffected, "Old api-spec evidence stays intact.\n");
  const legacy = syncWorkspaceGuidance({ target: oldProject });
  assert.deepEqual(legacy.legacy_skill_references, [
    { path: "AGENTS.md", line: 2, skills: ["product-spec"] },
    { path: "docs/.agents/workflow.md", line: 2, skills: ["dev-frontend", "repo-review"] },
    { path: "docs/.agents/skills/README.md", line: 1, skills: ["api-spec"] },
  ]);
  assert.equal(legacy.legacy_skill_status, "review-required");
  assert.throws(() => syncWorkspaceGuidance({ target: oldProject, apply: true, expect: legacy.current_sha256 }), { code: "WORKSPACE_GUIDANCE_LEGACY_SKILLS" });
  assert.equal(readFileSync(oldAgent, "utf8"), "# Local\r\nUse `product-spec` for PRD.\r\n");
  assert.match(readFileSync(oldDocs, "utf8"), /repo-review/);
  writeFileSync(oldAgent, "# Local\r\nRead the project PRD.\r\n");
  writeFileSync(oldDocs, "doc owner\nRun project-native visual review.\n");
  writeFileSync(oldInstall, "Use Forgeway directly.\n");
  const resolved = syncWorkspaceGuidance({ target: oldProject });
  assert.equal(resolved.legacy_skill_status, "clear-in-scanned-files");
  assert.equal(syncWorkspaceGuidance({ target: oldProject, apply: true, expect: resolved.current_sha256 }).applied, true);
  assert.equal(readFileSync(unaffected, "utf8"), "Old api-spec evidence stays intact.\n");
  assert.throws(() => {
    rmSync(oldInstall);
    symlinkSync(unaffected, oldInstall);
    const blocked = syncWorkspaceGuidance({ target: oldProject });
    assert.equal(blocked.legacy_skill_status, "scan-incomplete");
    assert.deepEqual(blocked.legacy_skill_uninspected_paths, ["docs/.agents/skills/README.md"]);
    syncWorkspaceGuidance({ target: oldProject, apply: true, expect: blocked.current_sha256 });
  }, { code: "WORKSPACE_GUIDANCE_LEGACY_SCAN_INCOMPLETE" });

  const link = join(temp, "symlink-guidance");
  mkdirSync(link);
  symlinkSync(file, join(link, "AGENTS.md"));
  assert.throws(() => syncWorkspaceGuidance({ target: link }), { code: "WORKSPACE_PATH_UNSAFE" });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
