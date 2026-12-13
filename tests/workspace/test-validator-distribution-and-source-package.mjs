import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
