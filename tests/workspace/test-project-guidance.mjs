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
  assert.match(rules, /🔴 前端研发铁律（红线）/u);
  assert.match(rules, /全项目扫描.*阻断/u);
  assert.match(rules, /自带文本.*统一 Text/u);
  assert.doesNotMatch(rules, /其余保留原生语义/u);
  assert.match(rules, /业务逻辑和代码逻辑.*过度封装.*擅加兜底/u);
  assert.match(rules, /默认样式.*页面不得覆盖.*公开参数.*待用户确认/u);
  assert.match(rules, /同角色同操作.*信息结构、命中、事件载荷、内嵌动作、主题和文字换行/u);
  assert.match(rules, /套统一基础壳不等于统一行为.*真实不同角色.*公开变体/u);
  assert.match(rules, /沿用正式项目.*不得擅加文案.*测试只替换数据.*不增加说明/u);
  assert.match(rules, /前端红线：界面文案最少且必要/u);
  assert.match(rules, /不得重复品牌.*同义副标题/u);
  assert.match(rules, /保留必要业务信息、状态、校验、风险告知、操作确认和可访问名称/u);
  assert.match(rules, /机器检查通过不代替语义审查/u);
  assert.match(rules, /公开变体.*可访问名称.*正反操作.*禁用后恢复/u);
  assert.match(rules, /已绑定业务回调的实际最终结果.*不以正确 emit 代证/u);
  assert.match(rules, /主导航.*默认整区可点.*有查看权限的只读详情仍整区进入.*对目标导航无权限者不假可点/u);
  assert.match(rules, /普通同级按钮组.*同行等分、同高等间距.*工具栏.*风险动作.*不一刀切/u);
  assert.match(rules, /按受影响的应用和运行端分别核对.*零匹配.*缺失断言/u);
  assert.match(rules, /低配.*内存.*弱网.*重连.*最低支持版本/u);
  assert.match(rules, /日常修改.*影响范围.*增量验证.*正式发版前.*全量回归.*有效结果.*复用/u);
  assert.match(rules, /性能预算.*模拟条件.*未验证/u);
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
  assert.match(preview.managed_rules, /-->\r\n\r\n## /);
  assert.match(preview.managed_rules, /\r\n\r\n<!-- forgeway:rules:end -->/);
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
  const candidateUpdate = syncWorkspaceGuidance({ target: oldProject, apply: true, expect: legacy.current_sha256 });
  assert.equal(candidateUpdate.applied, true);
  assert.equal(candidateUpdate.legacy_skill_status, "review-required");
  assert.deepEqual(candidateUpdate.legacy_skill_references, legacy.legacy_skill_references);
  assert.ok(readFileSync(oldAgent, "utf8").startsWith("# Local\r\nUse `product-spec` for PRD.\r\n"));
  assert.match(readFileSync(oldDocs, "utf8"), /repo-review/);
  writeFileSync(oldAgent, "# Local\r\nRead the project PRD.\r\n");
  writeFileSync(oldDocs, "doc owner\nRun project-native visual review.\n");
  writeFileSync(oldInstall, "Use Forgeway directly.\n");
  const resolved = syncWorkspaceGuidance({ target: oldProject });
  assert.equal(resolved.legacy_skill_status, "clear-in-scanned-files");
  assert.equal(syncWorkspaceGuidance({ target: oldProject, apply: true, expect: resolved.current_sha256 }).applied, true);
  assert.equal(readFileSync(unaffected, "utf8"), "Old api-spec evidence stays intact.\n");
  rmSync(oldInstall);
  symlinkSync(unaffected, oldInstall);
  writeFileSync(oldAgent, "Project documentation: docs/ui-spec.md\n");
  const blocked = syncWorkspaceGuidance({ target: oldProject });
  assert.equal(blocked.legacy_skill_status, "scan-incomplete");
  assert.deepEqual(blocked.legacy_skill_uninspected_paths, ["docs/.agents/skills/README.md"]);
  assert.deepEqual(blocked.legacy_skill_references, [{ path: "AGENTS.md", line: 1, skills: ["ui-spec"] }]);
  assert.throws(() => syncWorkspaceGuidance({ target: oldProject, apply: true, expect: blocked.current_sha256 }), {
    code: "WORKSPACE_GUIDANCE_LEGACY_SCAN_INCOMPLETE"
  });
  assert.equal(readFileSync(oldAgent, "utf8"), "Project documentation: docs/ui-spec.md\n");
  assert.deepEqual(readdirSync(oldProject).sort(), ["AGENTS.md", "docs"]);

  rmSync(oldInstall);
  writeFileSync(oldInstall, Buffer.from([0xff]));
  const blockedCli = spawnSync(process.execPath, [
    fileURLToPath(cli), "workspace", "guidance", oldProject, "--apply", "--expect", blocked.current_sha256
  ], { encoding: "utf8", timeout: 10000 });
  assert.ifError(blockedCli.error);
  assert.equal(blockedCli.status, 2, blockedCli.stderr);
  assert.match(blockedCli.stderr, /WORKSPACE_GUIDANCE_LEGACY_SCAN_INCOMPLETE/);
  assert.equal(blockedCli.stdout, "");
  assert.equal(readFileSync(oldAgent, "utf8"), "Project documentation: docs/ui-spec.md\n");

  for (const [index, text] of [
    "UI 以 [界面规范](docs/ui-spec.md) 为准。\n",
    "API 以 docs/api-spec.yaml 为准。\n",
    "不要调用 ui-spec Skill。\n",
    "Do not invoke `repo-review`; run native tests.\n",
    "历史记录：曾用 dev-frontend，现已移除。\n",
    "UI 以 docs/ui-spec.md 为准。\n".repeat(101),
  ].entries()) {
    const root = join(temp, `candidate-${index}`);
    mkdirSync(root);
    writeFileSync(join(root, "AGENTS.md"), text);
    const candidate = syncWorkspaceGuidance({ target: root });
    assert.equal(candidate.legacy_skill_status, "review-required");
    assert.equal(candidate.applied, false);
    const lineCount = text.trimEnd().split("\n").length;
    assert.equal(candidate.legacy_skill_references.length, Math.min(lineCount, 100));
    assert.equal(candidate.legacy_skill_references_truncated, lineCount > 100);
    assert.deepEqual(candidate.legacy_skill_uninspected_paths, []);
    const update = syncWorkspaceGuidance({ target: root, apply: true, expect: candidate.current_sha256 });
    assert.equal(update.applied, true);
    assert.equal(update.legacy_skill_status, "review-required");
    assert.equal(update.authorizes_execution, false);
    assert.ok(readFileSync(join(root, "AGENTS.md"), "utf8").startsWith(text));
    const repeated = syncWorkspaceGuidance({ target: root });
    assert.equal(repeated.changed, false);
    assert.deepEqual(repeated.legacy_skill_references, candidate.legacy_skill_references);
  }

  const link = join(temp, "symlink-guidance");
  mkdirSync(link);
  symlinkSync(file, join(link, "AGENTS.md"));
  assert.throws(() => syncWorkspaceGuidance({ target: link }), { code: "WORKSPACE_PATH_UNSAFE" });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
