import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readlink, realpath, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { distributionFiles } from "../../skills/forgeway/scripts/install-skill.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const skill = path.join(repository, "skills/forgeway");
const validator = "tooling/validate.mjs";
const packageLock = "skills/forgeway/package-lock.json";
const run = (args, cwd) => spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
const sourcePackage = (root, readOnly, include = []) => run([
  path.join(skill, "tooling/forgeway.mjs"), "delivery", "package", "--root", ".",
  ...(readOnly ? ["--read-only"] : []), ...include.flatMap(file => ["--include", file])
], root);

async function temporary(t) {
  const dir = await mkdtemp(path.join(await realpath(tmpdir()), "forgeway-maintenance-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function jsonResult(result, expectedExit) {
  assert.ifError(result.error);
  assert.equal(result.status, expectedExit, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

test("full Skill distribution retains all browser, client and device operation assets", async () => {
  // Independent of the directory on disk: enumerating it would miss deleted files.
  const references = (profile, names) => names.map(name => `${profile}/references/${name}.md`);
  const required = [
    "LICENSE", "NOTICE.md", "README.md",
    "browser/README.md", "browser/assets/frontend-visual-evidence.schema.json",
    ...references("browser", [
      "axure-product-evidence", "browser-operation-protocol", "devtools-debugging", "eval-cases",
      "frontend-visual-evidence", "visual-runtime", "visual-handoff", "visual-capture", "lanhu-ui-evidence", "local-browser-workspaces", "network-mock",
      "platform-operations", "tab-lifecycle", "usage", "viewport-policy"
    ]),
    "browser/scripts/preflight-local-browser-workspace.py", "browser/scripts/resolve-local-browser-route.py",
    "browser/scripts/validate-frontend-visual-evidence.py",
    "client/README.md",
    ...references("client", [
      "app-server-example", "background-operations", "eval-cases", "session-protocols", "usage", "zcode-cli-example"
    ]),
    "device/README.md", "device/scripts/android-debug.mjs",
    ...references("device", [
      "android-debug-runner", "eval-cases", "hybrid-mobile-debugging", "hybrid-surfaces",
      "phone-debugging", "physical-devices", "simulator-operations", "usage"
    ])
  ];
  const files = new Set(await distributionFiles(skill));
  assert.deepEqual(required.filter(name => !files.has(`tooling/operations/${name}`)), []);
});

test("full Skill distribution retains the audit, review, delivery and shared repository files", async () => {
  // Keep this list independent of the source tree so an omitted profile fails before installation.
  const references = (profile, names) => names.map(name => `${profile}/references/${name}.md`);
  const required = [
    "NOTICE.md", "README.md", "audit/README.md", "delivery/README.md", "review/README.md",
    ...references("audit", [
      "frontend-accessibility-and-performance", "frontend-anti-patterns", "frontend-architecture-and-ownership",
      "frontend-build-tooling", "frontend-component-system", "frontend-design-md-compliance", "frontend-desktop-tauri",
      "frontend-framework-profiles", "frontend-layout-governance", "frontend-profile", "frontend-protocol-contracts",
      "frontend-review-checklist", "frontend-state-data-and-forms", "frontend-styling-and-layout", "frontend-styling-systems",
      "java-checklist", "java-engineering", "java-profile", "java-protocol-contracts", "rule-priority",
      "rust-agent-runtime-profile", "rust-anti-patterns", "rust-architecture-and-modules", "rust-async-and-concurrency",
      "rust-errors-and-api-design", "rust-memory", "rust-ownership-and-resources", "rust-performance", "rust-profile",
      "rust-project-baseline-and-lifecycle", "rust-reference-corpus", "rust-review-checklist", "rust-sqlite",
      "rust-testing-and-quality", "rust-unsafe-and-security", "rust-web-and-desktop-boundaries",
      "specification-authorities", "visual-direction-and-anti-slop"
    ]),
    ...references("delivery", [
      "checklist", "delivery-report", "execution-durability", "history-normalization",
      "resolving-merge-conflicts", "skills-release", "usage"
    ]),
    ...references("review", [
      "checklist", "documentation-authority-review", "frontend-performance-review", "frontend-ui-regression",
      "interaction-motion-review", "protocol-contracts", "review-integration", "standards-and-spec",
      "ui-components-and-tokens", "usage", "worktree-checklist", "worktree-examples"
    ]),
    "review/scripts/replay-ui-regression.py", "shared/code-quality.md", "shared/codebase-design.md",
    "shared/frontend-css-governance.md", "shared/openapi-contract-governance.md", "shared/project-grounding.md"
  ];
  const files = new Set(await distributionFiles(skill));
  assert.deepEqual(required.filter(name => !files.has(`tooling/repository/${name}`)), []);
  for (const [entry, links] of [
    ["SKILL.md", ["tooling/operations/README.md", "tooling/repository/README.md"]],
    ["workflows/09-review.md", ["../tooling/repository/review/README.md", "../tooling/repository/audit/README.md"]],
    ["workflows/10-delivery.md", ["../tooling/repository/delivery/README.md"]]
  ]) {
    const text = await readFile(path.join(skill, entry), "utf8");
    for (const link of links) assert.ok(text.includes(`](${link})`), `${entry} must link to ${link}`);
  }
});

test("both frontend profiles and all their resources ship inside Forgeway", async () => {
  const files = new Set(await distributionFiles(skill));
  for (const file of [
    "README.md", "implementation/README.md", "specification/README.md",
    "specification/scripts/validate-design-md-completeness.py", "specification/assets/DESIGN.md",
    "implementation/assets/frontend-visual-evidence.example.json"
  ]) assert.ok(files.has("tooling/frontend/" + file), file);
  for (const [entry, profile] of [["04-ui-specification", "specification"], ["07-implementation", "implementation"]]) {
    const text = await readFile(path.join(skill, "workflows/" + entry + ".md"), "utf8");
    assert.ok(text.includes("](../tooling/frontend/" + profile + "/README.md)"));
  }
});

test("shipped guidance uses current repository roles and existing maintenance test paths", async () => {
  const stale = [];
  for (const name of await distributionFiles(skill)) {
    if (!name.endsWith(".md")) continue;
    const text = await readFile(path.join(skill, name), "utf8");
    if (name.startsWith("tooling/repository/")) {
      const retired = /\bdev-(?:\*|rust\b|frontend\b|java\b)|\brepo-map\b|matching implementation skill|frontend-reference-corpus\.md|`code-quality\.md`/gu;
      for (const [token] of text.matchAll(retired)) stale.push([name, token]);
    }
    // These paths are relative to the maintenance checkout, outside the installed Skill.
    for (const [file] of text.matchAll(/\b(?:tests\/workspace|fixtures)\/[\w./*-]+\.mjs\b/gu)) {
      if (!existsSync(path.join(repository, file))) stale.push([name, file]);
    }
  }
  assert.deepEqual(stale, []);
});

test("bundled validation works from source and a distribution-only Skill copy", async (t) => {
  const root = await temporary(t);
  const sourceResult = jsonResult(run([path.join(skill, validator), "--all"], repository), 0);
  assert.equal(sourceResult.ok, true);
  assert.ok(sourceResult.validated_cases > 7, "run negative cases as well as shipped templates");

  const files = await distributionFiles(skill);
  assert.ok(files.includes(validator));
  assert.ok(files.includes("package-lock.json"));
  assert.ok(files.includes("templates/verification-report.html"), "ship the reusable HTML reading entry with the Skill");
  assert.ok(!files.some((name) => name.startsWith("node_modules/")));
  for (const file of files) {
    const target = path.join(root, file);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(skill, file), target);
  }
  // Reuse only installed dependencies, not the source tree or a repository checkout.
  await symlink(path.join(skill, "node_modules"), path.join(root, "node_modules"), "junction");
  assert.deepEqual(jsonResult(run([path.join(root, validator), "--all"], root), 0), sourceResult);

  const target = await temporary(t);
  const external = path.join(target, "project.yaml");
  await copyFile(path.join(root, "templates/project.yaml"), external);
  assert.equal(jsonResult(run([path.join(root, validator), "--artifact", "project", "project.yaml"], target), 0).ok, true);
  await writeFile(external, "schema_version: unsupported\n");
  assert.equal(jsonResult(run([path.join(root, validator), "--artifact", "project", "project.yaml"], target), 1).ok, false);

  await writeFile(path.join(root, "broken-link.md"), "[missing](unshipped.md)\n");
  const failure = jsonResult(run([path.join(root, validator), "--all"], root), 1);
  assert.deepEqual(failure.errors, [{ label: "broken-link.md", link: "unshipped.md", issue: "missing target" }]);
});

test("read-only source package excludes installed dependencies but includes lockfile and new source", async (t) => {
  const root = await temporary(t);
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
  const dependency = "skills/forgeway/node_modules/dependency/index.js";
  const rootDependency = "node_modules/dependency/index.js";
  const addedSource = "skills/forgeway/tooling/new-source.mjs";
  for (const file of [packageLock, dependency, rootDependency, addedSource]) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
  }
  await copyFile(path.join(repository, ".gitignore"), path.join(root, ".gitignore"));
  await copyFile(path.join(repository, packageLock), path.join(root, packageLock));
  git("init", "-q");
  git("add", "--", ".gitignore", packageLock);
  git("-c", "user.name=Forgeway fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Record packaging input");
  for (const file of [dependency, rootDependency, addedSource]) {
    await writeFile(path.join(root, file), "export const sample = true;\n");
  }
  const worktreeState = git("status", "--porcelain=v1", "-uall");
  const manifest = jsonResult(run([path.join(skill, "tooling/forgeway.mjs"), "delivery", "package", "--root", ".", "--read-only"], root), 0);
  const records = new Map(manifest.files.map((file) => [file.path, file]));
  assert.equal(records.get(packageLock)?.status, "tracked");
  assert.equal(records.get(addedSource)?.status, "untracked");
  assert.ok(![...records.keys()].some((name) => name.split("/").includes("node_modules")));
  assert.equal(git("status", "--porcelain=v1", "-uall"), worktreeState);
  assert.equal(await readFile(path.join(root, dependency), "utf8"), "export const sample = true;\n");

  const included = jsonResult(sourcePackage(root, true, [dependency]), 0);
  assert.ok(included.files.some(file => file.path === dependency));
  assert.ok(!included.files.some(file => file.path === rootDependency));
  git("add", "-f", "--", rootDependency);
  git("-c", "user.name=Forgeway fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Track an intentional dependency source");
  const tracked = jsonResult(sourcePackage(root, true), 0);
  assert.equal(tracked.files.find(file => file.path === rootDependency)?.status, "tracked");
  assert.ok(!tracked.files.some(file => file.path === dependency));
});

for (const readOnly of [false, true]) {
  test(`non-Git package excludes dependency trees before limits (read_only=${readOnly})`, async t => {
    const root = await temporary(t);
    const sourceFiles = ["package-lock.json", packageLock, "apps/web/package-lock.json", "skills/forgeway/tooling/new-source.mjs"];
    const dependency = "skills/forgeway/node_modules/dependency/index.js";
    const payload = "apps/web/node_modules/dependency/payload.bin";
    for (const file of [...sourceFiles, dependency, payload, "node_modules/dependency/index.js"]) {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await writeFile(path.join(root, file), "synthetic package input\n");
    }
    // Excluded dependencies must not consume the read-only byte budget.
    await truncate(path.join(root, payload), 32 * 1024 * 1024 + 1);
    const manifest = jsonResult(sourcePackage(root, readOnly), 0);
    assert.deepEqual(manifest.files.map(file => file.path).sort(), sourceFiles.sort());
    assert.equal(manifest.basis.head_sha, null);
    const included = jsonResult(sourcePackage(root, readOnly, [dependency]), 0);
    assert.deepEqual(included.files.map(file => file.path).sort(), [...sourceFiles, dependency].sort());
    assert.equal(await readFile(path.join(root, dependency), "utf8"), "synthetic package input\n");
  });

  test(`non-Git package retains ordinary files named node_modules (read_only=${readOnly})`, async t => {
    const root = await temporary(t);
    await mkdir(path.join(root, "source"));
    for (const file of ["node_modules", "source/node_modules", "package-lock.json"]) {
      await writeFile(path.join(root, file), "ordinary source\n");
    }
    const manifest = jsonResult(sourcePackage(root, readOnly), 0);
    assert.deepEqual(manifest.files.map(file => file.path).sort(), ["node_modules", "package-lock.json", "source/node_modules"]);
  });

  test(`non-Git package requires exact includes for dependency links (read_only=${readOnly})`, async t => {
    const root = await temporary(t), target = await temporary(t);
    const links = ["node_modules", "apps/web/node_modules"];
    await writeFile(path.join(target, "dependency.js"), "outside dependency\n");
    await writeFile(path.join(root, "package-lock.json"), "{}\n");
    for (const file of links) {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await symlink(target, path.join(root, file), "junction");
    }
    const manifest = jsonResult(sourcePackage(root, readOnly), 0);
    assert.deepEqual(manifest.files.map(file => file.path), ["package-lock.json"]);
    const included = jsonResult(sourcePackage(root, readOnly, links), 0);
    for (const file of links) {
      const record = included.files.find(entry => entry.path === file);
      assert.equal(record?.mode, "120000");
      assert.equal(record.sha256, createHash("sha256").update(await readlink(path.join(root, file))).digest("hex"));
    }
    const escaped = sourcePackage(root, readOnly, ["apps/web/node_modules/dependency.js"]);
    assert.equal(escaped.status, 2, escaped.stderr);
    assert.equal(JSON.parse(escaped.stderr).error.code, "PACKAGE_PATH_ESCAPE");
  });
}
