import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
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
});
