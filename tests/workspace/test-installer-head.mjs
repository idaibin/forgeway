import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { installSkill } from "../../skills/forgeway/scripts/install-skill.mjs";

const root = await mkdtemp(path.join(await realpath(tmpdir()), "forgeway-installer-head-"));
try {
  const repository = path.join(root, "repo");
  const source = path.join(repository, "skills", "forgeway");
  const installed = path.join(root, "installed");
  await mkdir(source, { recursive: true });
  await mkdir(installed);
  const git = (...args) => execFileSync("git", ["-C", repository, ...args], { stdio: "pipe" });
  const manifest = JSON.stringify({ files: ["SKILL.md"] });
  const original = "old installed skill\n";
  const candidate = "updated skill\n";
  const fixtureFiles = async (dir, skill) => {
    await writeFile(path.join(dir, "package.json"), manifest);
    await writeFile(path.join(dir, "SKILL.md"), skill);
  };
  await fixtureFiles(source, original);
  await fixtureFiles(installed, original);
  git("init", "-q");
  git("add", "--", "skills/forgeway/package.json", "skills/forgeway/SKILL.md");
  git("-c", "user.name=Forgeway fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Record nested skill baseline");
  const installedSkill = path.join(installed, "SKILL.md");
  await writeFile(path.join(source, "SKILL.md"), candidate);
  await assert.rejects(installSkill(source, installed, { check: true }), /Installed file differs: SKILL\.md/);
  const preview = await installSkill(source, installed, { check: true, updateFromHead: true });
  assert.equal(preview.replacements, 1);
  assert.equal(preview.updated, 0);
  assert.deepEqual((await readdir(installed)).sort(), ["SKILL.md", "package.json"]);
  assert.equal(await readFile(installedSkill, "utf8"), original);
  const applied = await installSkill(source, installed, { updateFromHead: true });
  assert.equal(applied.updated, 1);
  assert.equal(await readFile(installedSkill, "utf8"), candidate);
  assert.equal(JSON.parse(await readFile(path.join(installed, ".forgeway-install.json"), "utf8")).schema_version, "forgeway-install/2");
  await writeFile(installedSkill, "local edits\n");
  await assert.rejects(installSkill(source, installed, { check: true, updateFromHead: true }), /Installed file differs: SKILL\.md/);
  assert.equal(await readFile(installedSkill, "utf8"), "local edits\n");
  console.log("verified nested Git HEAD preview, managed update, and local-edit preservation");
} finally {
  await rm(root, { recursive: true, force: true });
}
